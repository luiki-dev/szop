#!/usr/bin/env python3
"""Token usage report for Szop's Claude Code sessions, as Markdown on stdout.

Ported from the frozen analysis in docs/audits/2026-10-26-token-usage/
(usage.py, phases.py, sub.py); the definitions are in the "Measuring" section of
docs/superpowers/specs/2026-10-26-working-with-claude-design.md. Standard library only.

    python3 scripts/token-usage.py [--phase PH-NN | --branch NAME]
        [--since DATE] [--until DATE] [--by-phase]
        [--projects DIR] [--usage-log FILE]

--projects defaults to Claude Code's folder for the git repository the script runs in:
~/.claude/projects/ plus the repository's root with every non-alphanumeric character
replaced by "-".

Cost units are Opus input-token equivalents: every token at its model's list price (PRICES),
divided by the price of an Opus input token.
"""
import argparse
import collections
import csv
import glob
import json
import os
import re
import statistics
import subprocess
import sys
from datetime import datetime

# The audit's numbers (docs/audits/2026-10-26-token-usage.md#baseline), computed again from its
# transcripts on 2026-12-15 with the weights below. They are constants on purpose: a later change
# to how this script counts must not move the baseline; only a change of PRICES does. Shares are
# fractions, contexts are tokens, phase_cost is in cost units.
BASELINE = {
    'phase_cost': 6705474,
    'median_ctx': 201577,
    'share_above_200k': 0.5956,
    'peak_ctx': 396105,
    'sessions_per_phase': 2.0,
    'idle_rebuild_share': 0.1078,
    'opus_implementer_share': 0.4706,
}

# List prices in dollars per million tokens, as of 2026-12-15: input, cache read, output. A cache
# write costs 1.25x the input for five minutes and 2x for an hour. Every version of a family counts
# at the price of its current model, so that a price cut does not look like a saving. A change here
# needs BASELINE and the rows of evaluations.csv computed again.
PRICES = {
    'fable': (8, 0.20, 40),
    'opus': (4, 0.20, 20),
    'sonnet': (2, 0.10, 10),
    'haiku': (0.10, 0.01, 0.50),
}
HAIKU_LONG = (0.50, 0.05, 2.50)  # a prompt above 100k tokens
UNIT = PRICES['opus'][0]
IDLE_SECONDS = 3600
IDLE_MIN_WRITE = 30000


USAGE_KEYS = ('input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens')


def context(u):
    return u['input_tokens'] + u['cache_creation_input_tokens'] + u['cache_read_input_tokens']


def prices(u, model):
    """The call's prices in units: input, cache read, output; None for an unknown model."""
    family = next((f for f in PRICES if f in model), None)
    if not family:
        return None
    row = HAIKU_LONG if family == 'haiku' and context(u) > 100e3 else PRICES[family]
    return [p / UNIT for p in row]


def write_cost(u, model):
    hour = (u.get('cache_creation') or {}).get('ephemeral_1h_input_tokens', 0)
    return prices(u, model)[0] * (1.25 * (u['cache_creation_input_tokens'] - hour) + 2 * hour)


def call_cost(u, model):
    inp, read, out = prices(u, model)
    return (inp * u['input_tokens'] + write_cost(u, model)
            + read * u['cache_read_input_tokens'] + out * u['output_tokens'])


def phase_of(branch):
    m = re.search(r'ph-(\d+[a-z]?)', branch)
    return 'PH-' + m.group(1).upper() if m else None


def fail(message, code):
    print(f'error: {message}', file=sys.stderr)
    sys.exit(code)


def default_projects():
    """Claude Code's transcript folder for the git repository in the working directory."""
    git = subprocess.run(['git', 'rev-parse', '--show-toplevel'], capture_output=True, text=True)
    if git.returncode != 0:
        fail('not in a git repository; name the transcripts folder with --projects DIR', 2)
    return os.path.join('~/.claude/projects', re.sub(r'[^A-Za-z0-9]', '-', git.stdout.strip()))


def load_calls(root):
    """Every assistant call under root, deduplicated across files (first record kept, files in path order)."""
    rows, seen = [], set()
    # Sorted, so the first record kept does not depend on the order of files on disk.
    for path in sorted(glob.glob(os.path.join(root, '**/*.jsonl'), recursive=True)):
        is_sub = '/subagents/' in path
        desc = ''
        if is_sub:
            meta = path[:-len('.jsonl')] + '.meta.json'
            if os.path.exists(meta):
                with open(meta) as fh:
                    text = fh.read()
                # The backup can hold an empty copy.
                desc = json.loads(text).get('description', '') if text.strip() else ''
        session = path.split('/')[-3] if is_sub else os.path.basename(path)[:-len('.jsonl')]
        try:
            fh = open(path)
        except FileNotFoundError:
            continue  # a dangling link, or a transcript removed while this runs
        with fh:
            for n, line in enumerate(fh, 1):
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                if d.get('type') != 'assistant':
                    continue
                msg = d.get('message') or {}
                model = msg.get('model', '')
                if model == '<synthetic>':
                    continue
                for field, value in (('timestamp', d.get('timestamp')),
                                     ('message.model', model),
                                     ('message.usage', msg.get('usage'))):
                    if not value:
                        fail(f'{path}:{n}: missing {field}', 2)
                for k in USAGE_KEYS:
                    if k not in msg['usage']:
                        fail(f'{path}:{n}: missing message.usage.{k}', 2)
                if not prices(msg['usage'], model):
                    fail(f'{path}:{n}: no price for the model {model}; add it to PRICES', 2)
                key = d.get('requestId') or msg.get('id')
                if key in seen:
                    continue
                seen.add(key)
                u = msg['usage']
                rows.append(dict(
                    session=session, sub=is_sub, file=path, desc=desc, model=model,
                    branch=d.get('gitBranch') or '', ts=d['timestamp'], u=u,
                    cost=call_cost(u, model),
                    ctx=context(u)))
    return rows


def by_session(rows):
    """Main-session calls per session, in time order."""
    out = collections.defaultdict(list)
    for r in sorted((r for r in rows if not r['sub']), key=lambda r: r['ts']):
        out[r['session']].append(r)
    return out


def session_branch_counts(sessions, project):
    """Per main session, the most frequent value of project(branch), or None."""
    out = {}
    for s, calls in sessions.items():
        c = collections.Counter(project(r['branch']) for r in calls if project(r['branch']))
        out[s] = c.most_common(1)[0][0] if c else None
    return out


def select_sessions(sessions, phase, branch):
    if branch and not phase_of(branch):
        top = session_branch_counts(sessions, lambda b: b or None)
        return {s for s, b in top.items() if b == branch}
    wanted = phase or phase_of(branch)
    return {s for s, p in session_branch_counts(sessions, phase_of).items() if p == wanted}


def phase_rows(rows, sessphase):
    """Rows per phase, by the audit's rule: the session's phase, else the call's own branch."""
    out = collections.defaultdict(list)
    for r in rows:
        p = sessphase.get(r['session']) or phase_of(r['branch'])
        if p:
            out[p].append(r)
    return out


def idle_rebuild_cost(sessions):
    total = 0.0
    for calls in sessions.values():
        for a, b in zip(calls, calls[1:]):
            gap = (datetime.fromisoformat(b['ts'].replace('Z', '+00:00'))
                   - datetime.fromisoformat(a['ts'].replace('Z', '+00:00'))).total_seconds()
            write = b['u'].get('cache_creation_input_tokens', 0)
            if gap > IDLE_SECONDS and write > IDLE_MIN_WRITE:
                total += write_cost(b['u'], b['model'])
    return total


def opus_implementer_share(rows):
    cost = collections.Counter()
    for r in rows:
        if r['sub'] and r['desc'].startswith('Implement'):
            for fam in ('opus', 'sonnet'):
                if fam in r['model']:
                    cost[fam] += r['cost']
    both = cost['opus'] + cost['sonnet']
    return cost['opus'] / both if both else None


def weekly_limit(path, sessions):
    """(sum of increases, sessions covered, skipped rows), or None when the file is missing."""
    if not os.path.exists(path):
        return None
    per_session, skipped = collections.defaultdict(list), 0
    with open(path, newline='') as fh:
        for i, row in enumerate(csv.reader(fh)):
            if i == 0 and row and row[0] == 'timestamp':
                continue
            if len(row) not in (7, 8):  # the eighth, the 5-hour reset time, came later
                skipped += 1
                continue
            try:
                pct = float(row[5])
            except ValueError:
                skipped += 1
                continue
            if row[1] in sessions:
                per_session[row[1]].append((row[0], pct))
    total = 0.0
    for points in per_session.values():
        points.sort()
        for (_, prev), (_, cur) in zip(points, points[1:]):
            total += cur - prev if cur >= prev else cur
    return total, len(per_session), skipped


def tokens(n):
    return f'{round(n / 1000)}k'


def units(n):
    return f'{n / 1e6:.1f}M'


def share(x):
    return f'{100 * x:.1f}%' if x < 0.1 else f'{100 * x:.0f}%'


def show(value, fmt):
    return '—' if value is None else fmt(value)


def report(rows, sessions, all_phases, args):
    """The Markdown report for rows, whose main calls are grouped in sessions."""
    main = [r for r in rows if not r['sub']]
    total = sum(r['cost'] for r in rows)
    main_cost = sum(r['cost'] for r in main)
    subs = {r['file'] for r in rows if r['sub']}
    dates = sorted(r['ts'][:10] for r in rows)

    if args.phase or args.branch:
        phase_cost = total
        per_phase = len(sessions)
    else:
        costs = [sum(r['cost'] for r in v) for v in all_phases.values()]
        phase_cost = statistics.median(costs) if costs else None
        counts = [len({r['session'] for r in v if not r['sub']}) for v in all_phases.values()]
        per_phase = statistics.median(counts) if counts else None
    above = sum(r['cost'] for r in main if r['ctx'] >= 200e3)
    limit = weekly_limit(args.usage_log, set(sessions))

    notes = []
    if limit is None:
        weekly = '—'
        notes.append(f'The usage log {args.usage_log} was not found, so the weekly limit is not measured.')
    else:
        weekly = f'{limit[0]:.0f}%'
        if limit[1] < len(sessions):
            notes.append(f'The usage log covers {limit[1]} of {len(sessions)} main sessions.')
        if limit[2]:
            notes.append(f'{limit[2]} usage log row(s) skipped as malformed.')

    b = BASELINE
    table = [
        ('Phase cost in units', show(phase_cost, units), show(b['phase_cost'], units), '≥25% lower'),
        ('Median context per main-session call',
         show(main and statistics.median(r['ctx'] for r in main), tokens),
         show(b['median_ctx'], tokens), 'below 120k'),
        ('Share of main-session cost above 200k',
         show(above / main_cost if main_cost else None, share),
         show(b['share_above_200k'], share), 'below 20%'),
        ('Peak context', show(max((r['ctx'] for r in main), default=None), tokens),
         show(b['peak_ctx'], tokens), 'below 200k (auto-compact)'),
        ('Main sessions per phase', show(per_phase, lambda x: f'{x:.1f}'),
         show(b['sessions_per_phase'], lambda x: f'{x:.1f}'), '3 or more'),
        ('Cache rebuilds after idle, share of cost',
         show(idle_rebuild_cost(sessions) / total if total else None, share),
         show(b['idle_rebuild_share'], share), 'lower'),
        ("Opus share of implementer subagents' cost",
         show(opus_implementer_share(rows), share),
         show(b['opus_implementer_share'], share), 'near 0'),
        ('Weekly limit used during the phase', weekly, '—', 'from the CSV, informational'),
    ]
    out = [f'Sessions: {len(sessions)} main, {len(subs)} subagent transcripts · '
           f'calls from {dates[0]} to {dates[-1]}', '',
           '| Indicator | This selection | Baseline | Target |', '|---|---|---|---|']
    out += [f'| {" | ".join(row)} |' for row in table]
    if notes:
        out += ['', 'Notes:'] + [f'- {n}' for n in notes]
    return '\n'.join(out)


def by_phase_table(rows, phases):
    out = ['| Phase | Cost units | Main sessions | Peak context | First call | Last call |',
           '|---|---|---|---|---|---|']
    for p, prows in sorted(phases.items(), key=lambda x: -sum(r['cost'] for r in x[1])):
        main = [r for r in prows if not r['sub']]
        dates = sorted(r['ts'][:10] for r in prows)
        out.append(f'| {p} | {units(sum(r["cost"] for r in prows))} | '
                   f'{len({r["session"] for r in main})} | '
                   f'{show(max((r["ctx"] for r in main), default=None), tokens)} | '
                   f'{dates[0]} | {dates[-1]} |')
    return '\n'.join(out)


def main():
    ap = argparse.ArgumentParser(description='Token usage report for Szop sessions.')
    sel = ap.add_mutually_exclusive_group()
    sel.add_argument('--phase', metavar='PH-NN', type=str.upper)
    sel.add_argument('--branch', metavar='NAME')
    # A date, or a UTC timestamp (2026-10-26T21:43:37) to cut within a day; compared as prefixes.
    ap.add_argument('--since', metavar='DATE')
    ap.add_argument('--until', metavar='DATE')
    ap.add_argument('--by-phase', action='store_true')
    ap.add_argument('--projects', metavar='DIR')
    ap.add_argument('--usage-log', default='~/.claude/usage-log.csv')
    args = ap.parse_args()
    args.projects = os.path.expanduser(args.projects or default_projects())
    args.usage_log = os.path.expanduser(args.usage_log)
    since, until = (v.rstrip('Z') if v else v for v in (args.since, args.until))

    rows = [r for r in load_calls(args.projects)
            if (not since or r['ts'][:len(since)] >= since)
            and (not until or r['ts'][:len(until)] <= until)]
    if not rows:
        fail('no calls found in the period', 1)
    sessions = by_session(rows)
    sessphase = session_branch_counts(sessions, phase_of)
    phases = phase_rows(rows, sessphase)

    if args.by_phase:
        print(by_phase_table(rows, phases))
        return

    if args.phase or args.branch:
        chosen = select_sessions(sessions, args.phase, args.branch)
        if not chosen:
            fail(f'no sessions found for {args.phase or args.branch}', 1)
        rows = [r for r in rows if r['session'] in chosen]
        sessions = {s: v for s, v in sessions.items() if s in chosen}
    print(report(rows, sessions, phases, args))


if __name__ == '__main__':
    main()
