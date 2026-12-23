// Purpose: agent hook that refuses commands which are the owner's to run or
// which skip a guard: forced pushes, some `gh` commands, the admin AWS profile.
// Logic: splits the shell command into segments, skips keywords, wrappers and
// assignments, and checks each `git push`, `git config` and `gh` command; the
// AWS profile is searched in the whole text. It also refuses a push alias set
// with `git -c` and `env -S`, which it cannot read. Exit code 2 blocks the
// command.
// Exports: `parseSegments` (the shell splitter, also used by graphify-guard.ts)
// and `findViolation` (the check itself, for its tests).

// PreToolUse hook of Claude Code, Codex and Antigravity.
//
// Refused: a `git push` that forces, deletes, pushes tags or skips the pre-push
// hook (--no-verify, core.hooksPath, HUSKY=0); `gh pr merge` and `review`,
// `gh workflow run`, `gh run rerun` and the `gh api` paths behind them; the
// administrator's AWS profile; `git config` that changes core.hooksPath.
//
// It also sees through backslash escapes and $'...' quoting, wrappers (env,
// command, time, nohup, xargs, timeout, nice, stdbuf, builtin), subshells,
// $(...) and braces, shell keywords (if, then, do, !) and
// `git -c alias.x=...push...`. It does not see into scripts, the string of
// `eval` or `sh -c`, backticks, `gh` aliases, aliases from the git configuration
// or `curl`, nor input sent to a command that already runs. Still a seatbelt,
// not a boundary (ADR 0065).
//
// It backs the deny rules in .claude/settings.json where a pattern cannot reach,
// and stands in for them in tools that do not read them. GitHub's rulesets are
// the real boundary. ADR 0015 (docs/decisions/0015-git-push-guard-hook.md).
//
// Input: the tool call as JSON on stdin, with `tool_input.command` (Claude Code,
// Codex) or `toolCall.args.CommandLine` (Antigravity). A refusal is exit 2 with
// the reason on stderr, for Antigravity exit 0 with a "deny" decision on stdout.
// Input without a command exits 2. In Claude Code any other end, such as a crash
// or no `node`, blocks too: `onFailure` in settings.json (ADR 0096).
//
// It imports only node: modules, so it runs before `pnpm install`, and Node runs
// it directly by stripping the types (ADR 0016).

import { readFileSync } from "node:fs";

interface HookInput {
  tool_input?: { command?: unknown };
  toolCall?: { args?: { CommandLine?: unknown } };
}

// git's own options that take their value as the next word (`git -C dir push`).
const GIT_OPTIONS_WITH_VALUE = new Set([
  "-C",
  "-c",
  "--git-dir",
  "--work-tree",
  "--namespace",
  "--config-env",
]);

// gh's flags that take their value as the next word.
const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

// The gh commands that are the owner's.
const GH_OWNER_COMMANDS = new Set([
  "pr merge",
  "pr review",
  "workflow run",
  "run rerun",
]);

// What the `gh api` deny rules in .claude/settings.json name.
const GH_API_OWNER_PATHS =
  /pending_deployments|dispatches|rerun|rulesets|environments|merge|reviews|(^|\/)graphql$/;

// Searched in the raw text, as the deny rules do.
const ADMIN_PROFILE = /(--profile(\s+|=)|AWS_PROFILE=)["']?szop/;

// Words that start a command without being one: skipped at the start of a segment.
const KEYWORDS = new Set([
  "if",
  "then",
  "do",
  "else",
  "elif",
  "while",
  "until",
  "!",
  "{",
  "}",
]);

// Wrappers that run the rest of the line as a command, with the options that
// take their value as the next word.
const WRAPPERS: Record<string, Set<string>> = {
  env: new Set(["-u", "--unset", "-C", "--chdir"]),
  xargs: new Set([
    "-I",
    "-n",
    "-L",
    "-P",
    "-d",
    "-E",
    "-s",
    "-a",
    "--arg-file",
  ]),
  command: new Set(),
  time: new Set(),
  nohup: new Set(),
  timeout: new Set(["-s", "--signal", "-k", "--kill-after"]),
  nice: new Set(["-n", "--adjustment"]),
  stdbuf: new Set(["-i", "-o", "-e", "--input", "--output", "--error"]),
  builtin: new Set(),
};

// Splits a shell command into segments (at ; & | ( ) and newlines) of words,
// honouring quotes and backslash escapes (including $'...'). Subshells and
// expansions are not interpreted. Comments are left out, the file of a
// redirection stands at its segment's end, and the text of a heredoc, or of a
// $(...) inside double quotes, is split as a command of its own: a shell may be
// what reads the first, and runs the second.
export function parseSegments(command: string): string[][] {
  return split(Array.from(command), 0, false).segments;
}

// Splits from `start` to the end or, for a substitution, to the `)` that closes
// it, and returns where it stopped.
function split(
  chars: string[],
  start: number,
  substitution: boolean,
): { segments: string[][]; end: number } {
  const segments: string[][] = [];
  let depth = 0; // of the parentheses opened inside a substitution
  let words: string[] = [];
  let word: string | null = null;
  let quote: string | null = null; // ', ", or $ for $'...'
  let inBackticks = false;
  let redirected = false; // the next word is a redirection's file
  let files: string[] = [];
  let heredocs: { end: string; tabs: boolean }[] = []; // opened on this line
  const endWord = () => {
    if (word === null) return;
    (redirected ? files : words).push(word);
    word = null;
    redirected = false;
  };
  const endSegment = () => {
    endWord();
    segments.push([...words, ...files]);
    words = [];
    files = [];
    redirected = false;
  };
  for (let i = start; i < chars.length; i++) {
    const char = chars[i] as string;
    const next = chars[i + 1] ?? "";
    if (quote === "'") {
      if (char === "'") quote = null;
      else word = (word ?? "") + char;
    } else if (quote === "$") {
      if (char === "'") quote = null;
      else if (char === "\\") word = (word ?? "") + (chars[++i] ?? "");
      else word = (word ?? "") + char;
    } else if (quote === '"') {
      if (char === '"') quote = null;
      else if (char === "\\" && next === "\n")
        i++; // line continuation
      else if (char === "\\" && '"\\$`'.includes(next) && next) {
        word = (word ?? "") + next;
        i++;
      } else if (char === "$" && next === "(") {
        // Its text also stays in the word, as the other expansions do.
        const inner = split(chars, i + 2, true);
        segments.push(...inner.segments);
        word = (word ?? "") + chars.slice(i, inner.end + 1).join("");
        i = inner.end;
      } else word = (word ?? "") + char;
    } else if (char === "\\" && next === "\n") {
      i++; // line continuation: bash removes both characters
    } else if (char === "\\") {
      word = (word ?? "") + (chars[++i] ?? "");
    } else if (char === "$" && next === "'") {
      // shortcut: $'…' decodes only single-character escapes (not \xHH or \NNN) and $"…" is not handled; upgrade if a real bypass shows up.
      quote = "$";
      word ??= "";
      i++;
    } else if (char === '"' || char === "'") {
      quote = char;
      word ??= "";
    } else if (char === "#" && word === null) {
      while (
        i + 1 < chars.length &&
        chars[i + 1] !== "\n" &&
        !(inBackticks && chars[i + 1] === "`")
      )
        i++;
    } else if ("<>".includes(char) || (char === "&" && next === ">")) {
      // The number of a file descriptor belongs to the redirection.
      if (/^\d+$/.test(word ?? "")) word = null;
      endWord();
      const heredoc =
        /^<<(-?)[ \t]*((?:'[^']*'|"[^"]*"|\\.|[^\s;&|()<>'"\\])+)/.exec(
          chars.slice(i).join(""),
        );
      if (heredoc) {
        const [all, dash, end = ""] = heredoc;
        heredocs.push({
          end: end.replace(/\$(?=['"])|['"\\]/g, ""),
          tabs: dash === "-",
        });
        i += Array.from(all).length - 1;
      } else {
        while (/[<>&|]/.test(chars[i + 1] ?? "")) i++;
        redirected = true;
      }
    } else if (char === "\n" && heredocs.length > 0) {
      endSegment();
      const lines = chars
        .slice(i + 1)
        .join("")
        .split("\n");
      let read = 0;
      for (const { end, tabs } of heredocs) {
        const from = read;
        while (
          read < lines.length &&
          (tabs ? lines[read]?.replace(/^\t+/, "") : lines[read]) !== end
        )
          read++;
        segments.push(...parseSegments(lines.slice(from, read).join("\n")));
        read++; // the line that ends it
      }
      heredocs = [];
      i += Array.from(lines.slice(0, read).join("\n")).length + 1;
    } else if (";&|()\n".includes(char)) {
      endSegment();
      if (char === "(") depth++;
      if (char === ")" && --depth < 0 && substitution)
        return { segments, end: i };
    } else if (/\s/.test(char)) {
      endWord();
    } else {
      if (char === "`") inBackticks = !inBackticks;
      word = (word ?? "") + char;
    }
  }
  endSegment();
  return { segments, end: chars.length };
}

const isAssignment = (word: string | undefined) =>
  /^[A-Za-z_][A-Za-z0-9_]*=/.test(word ?? "");

// Returns where the segment's command starts, after keywords, wrappers and
// assignments, and whether HUSKY=0 is among them; or a reason to refuse.
function commandStart(
  words: string[],
): { start: number; huskyOff: boolean } | string {
  let i = 0;
  for (;;) {
    const word = words[i] ?? "";
    const name = word.split("/").pop() ?? "";
    // Only its own names: every object also has a "constructor".
    const wrapper = Object.hasOwn(WRAPPERS, name) ? WRAPPERS[name] : undefined;
    if (isAssignment(word) || KEYWORDS.has(word)) {
      i++;
    } else if (wrapper) {
      i++;
      while (words[i]?.startsWith("-") || isAssignment(words[i])) {
        // env -S splits a string into a command and its arguments: not followed.
        if (
          name === "env" &&
          /^(-[^-]*S|--split-string)/.test(words[i] ?? "")
        ) {
          return "env -S runs a command the hook cannot read and can bypass the push checks";
        }
        i += wrapper.has(words[i] as string) ? 2 : 1;
      }
      if (name === "timeout") i++; // its duration
    } else break;
  }
  return { start: i, huskyOff: words.slice(0, i).includes("HUSKY=0") };
}

// Whether the words after `git config` change core.hooksPath, not only read it.
function changesHooksPath(words: string[]): boolean {
  const key = words.findIndex((word) => /^core\.hookspath$/i.test(word));
  if (key < 0 || words.some((word) => /^(--)?get(-all)?$/.test(word)))
    return false;
  return (
    key < words.length - 1 ||
    words.some((word) => /^(--)?unset(-all)?$/.test(word))
  );
}

// Checks the words after `git`: a push, an alias that would push, and a change
// of core.hooksPath in the configuration.
function checkGit(words: string[], huskyOff: boolean): string | null {
  let i = 0;
  let hooksPathSet = false;
  for (let option = words[i]; option?.startsWith("-"); option = words[i]) {
    const config =
      option === "-c" || option === "--config-env"
        ? (words[i + 1] ?? "")
        : option.replace(/^(-c|--config-env=)/, "");
    if (option.startsWith("-c") && /^alias\..*=.*push/.test(config)) {
      return `a git alias that pushes (${config}) can bypass the push checks`;
    }
    // git reads the key in any letter case.
    if (/^core\.hookspath(=|$)/i.test(config)) hooksPathSet = true;
    i += GIT_OPTIONS_WITH_VALUE.has(option) ? 2 : 1;
  }
  if (words[i] === "config" && changesHooksPath(words.slice(i + 1))) {
    return "changing core.hooksPath turns the git hooks off in every worktree";
  }
  if (words[i] !== "push") return null;
  if (hooksPathSet) return "core.hooksPath on a push skips the pre-push hook";
  if (huskyOff) return "HUSKY=0 on a push skips the pre-push hook";
  return checkPushArguments(words.slice(i + 1));
}

// Checks the words after `gh`.
function checkGh(words: string[]): string | null {
  const positions: number[] = []; // of the words that are not flags
  for (let i = 0; i < words.length; i++) {
    const word = words[i] as string;
    if (GH_OPTIONS_WITH_VALUE.has(word)) i++;
    else if (!word.startsWith("-")) positions.push(i);
  }
  const [first, second] = positions.map((i) => words[i]);
  if (first === "api") {
    const later = words.slice((positions[0] as number) + 1);
    const path = later.find((word) => GH_API_OWNER_PATHS.test(word));
    return path ? `gh api on "${path}" is the owner's to run` : null;
  }
  const command = `${first ?? ""} ${second ?? ""}`;
  return GH_OWNER_COMMANDS.has(command)
    ? `gh ${command} is the owner's to run`
    : null;
}

// The refused long options of `git push`, beside --force and its variants.
const PUSH_OPTIONS: [option: string, what: string][] = [
  ["--no-verify", "skips the pre-push hook"],
  ["--mirror", "can force-push and delete remote branches"],
  ["--delete", "deletes a remote branch"],
  ["--prune", "deletes remote branches"],
  ["--tags", "pushes tags"],
  ["--follow-tags", "pushes tags"],
];

function checkPushArguments(args: string[]): string | null {
  let optionsEnded = false;
  let skipNext = false;
  for (const arg of args) {
    if (skipNext) {
      skipNext = false;
    } else if (optionsEnded || !arg.startsWith("-")) {
      if (arg.startsWith("+")) return `a "${arg}" refspec force-pushes`;
      if (arg.startsWith(":"))
        return `a "${arg}" refspec deletes a remote branch`;
    } else if (arg === "--") {
      optionsEnded = true;
    } else if (arg.startsWith("--")) {
      const name = arg.split("=")[0] ?? arg;
      if (name.startsWith("--force")) return `${name} force-pushes`;
      // git also takes a shortened form, down to the shortest that fits only one
      // option; a shorter one it refuses itself.
      const refused = PUSH_OPTIONS.find(([option]) => option.startsWith(name));
      if (refused) return refused.join(" ");
    } else {
      // A group of short flags, such as -uf. -o takes a value: the rest of the
      // group, or the next word.
      const flags = arg.slice(1);
      for (let j = 0; j < flags.length; j++) {
        const flag = flags.charAt(j);
        if (flag === "f") return `${arg} force-pushes`;
        if (flag === "d") return `${arg} deletes a remote branch`;
        if (flag === "o") {
          skipNext = j === flags.length - 1;
          break;
        }
      }
    }
  }
  return null;
}

// Returns why the command is refused, or null if it is allowed.
export function findViolation(command: string): string | null {
  if (ADMIN_PROFILE.test(command)) {
    return "the administrator's AWS profile is the owner's (only claude-readonly)";
  }
  let huskyExported = false;
  for (const words of parseSegments(command)) {
    const found = commandStart(words);
    if (typeof found === "string") return found;
    const name = words[found.start]?.split("/").pop();
    const rest = words.slice(found.start + 1);
    if (name === "export" && rest.includes("HUSKY=0")) huskyExported = true;
    const violation =
      name === "git"
        ? checkGit(rest, huskyExported || found.huskyOff)
        : name === "gh"
          ? checkGh(rest)
          : null;
    if (violation) return violation;
  }
  return null;
}

// import.meta.main works here from Node 24.3 on (engines in package.json); before
// it the check never runs and the hook ends with 0.
if (import.meta.main) {
  let input: HookInput | null = null;
  try {
    input = JSON.parse(readFileSync(0, "utf8")) as HookInput | null;
  } catch {
    // not JSON: refused below
  }
  const claudeCommand = input?.tool_input?.command;
  const antigravity = typeof claudeCommand !== "string";
  const command = antigravity
    ? input?.toolCall?.args?.CommandLine
    : claudeCommand;
  if (typeof command !== "string") {
    console.error(
      "Blocked by .claude/hooks/guard-git-push.ts: no command in the input.",
    );
    process.exit(2);
  }
  const violation = findViolation(command);
  const reason =
    violation &&
    `Blocked by .claude/hooks/guard-git-push.ts: ${violation} (ADR 0012, decision 19; ADR 0015). ` +
      "Ask the owner to run it if it is really needed.";
  if (antigravity) {
    console.log(JSON.stringify(reason ? { decision: "deny", reason } : {}));
  } else if (reason) {
    console.error(reason);
    process.exit(2);
  }
}
