# Working in this Docker Sandbox

- **Mockups** are HTML files published as private artifacts (Szop's ADR 0087), not the visual companion. **The visual companion** (superpowers' brainstorming server), only when the owner asks for it: start it with `--host 0.0.0.0 --url-host localhost`. `BRAINSTORM_PORT` is fixed at 61935 and that port is published to the host, so the owner opens the URL in a Windows browser. A browser cannot be opened from here: give the owner the URL.
- **The network** goes through a proxy that answers a blocked request with `403`: call `curl` with `--fail`. A host that is not allowed waits for the owner's approval in `sbx`; say which host and why.
- **Credentials** are placeholders (`GH_TOKEN`, the Claude login); the proxy puts the real values in. Never print them or ask for real ones. `gh` and `git push` act as the machine account.
- **AWS:** only the profile `claude-readonly`. Its login is the owner's: `aws sso login --use-device-code --profile claude-readonly`.
- **Isolation checks:** `check-sandbox` runs them and names any that fail.
- **Environment variables** that must last go in `/etc/sandbox-persistent.sh`, which every Bash call sources. Never put shell completions there: every command would then return nothing. A tool missing from the `PATH`: try `bash -l -c "<command>"`.
- **Git:** push and open PRs from here, never ask the owner to push from the host. The project's checkout exists only in this sandbox, so unpushed commits are lost with it.
- **A server the owner opens in a browser** listens on `0.0.0.0`, not `127.0.0.1`, on a published port. The host's own services (`host.docker.internal`) are blocked on purpose.

## Docker's full guidance

`~/.claude/sbx-guidance.md` holds it. Where it differs from the notes above or the project's rules, those win. Read one section by its heading (in single quotes: a heading may hold backticks), never the whole file:

```bash
awk -v h='When a request is blocked' '/^##+ /{p=0} /^##+ /&&substr($0,index($0," ")+1)==h{p=1} p' ~/.claude/sbx-guidance.md
```

| When | Heading |
|---|---|
| A request gets `403`, before telling the owner what to allow | `When a request is blocked` |
| Requests time out or are very slow, with no `403` | `Troubleshooting connectivity issues` |
| A port must be published to the host | `Publishing ports to the host` |
| A container's own address is not reachable | `Docker network access` |
| `git push` cannot log in | ``If `git push` fails with authentication errors`` |
| Anything else about the sandbox itself | `grep -nE '^##+ ' ~/.claude/sbx-guidance.md` lists the rest |
