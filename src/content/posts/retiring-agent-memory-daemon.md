---
title: "Why I retired my own agent memory daemon after 9 days"
date: 2026-12-02T08:20:00+08:00
description: "I built a resident MCP server with hooks and background harvesting to share memory across coding agents. Nine days later, I shut it down and went back to plain git files."
lang: en
tags: [agents, memory, simplicity]
---

When you switch between Claude Code, Codex, and multiple machines, built-in memory falls apart fast. Each tool keeps its own local files or SQLite database, and one-time imports go stale within a week.

On November 19, I built a shared memory service to fix that. Nine days later, on November 28, I stopped the daemon, uninstalled the hooks, and moved all 38 active notes back to plain Markdown files synced with ordinary git.

## What the daemon did

On paper, the architecture looked clean. The source of truth was still a git repository of Markdown notes, so I avoided vector databases and graph stores from the start. On top of those files, I ran a small always-on MCP server on a home machine:

- Local coding agents talked to it over stdio. Other machines talked to it over HTTP with per-device API keys.
- `SessionStart` hooks injected global, repo-level, and machine-level note summaries at the start of every session.
- `UserPromptSubmit` hooks ran a retrieval pass on every user message to inject relevant notes automatically.
- A background harvester kicked off during `SessionStart` to read idle session logs and propose new notes or updates.

I also avoided putting a manual approval inbox in front of writes. One day into using it, I noticed a simple habit about myself: if a tool puts risky proposals into a review queue waiting for me to check later, I never open the queue. Anything sent to a pending inbox is effectively dropped. So writes either committed immediately (with an easy undo command) or failed fast on the spot when a check caught secrets, instruction-like text, missing local paths, or unusual write volume.

## Why nine days was enough to shut it down

The system worked, which made it harder to admit it was the wrong shape. After a week of daily use, three small frictions kept adding up.

First, automatic injection was noisy. Retrieving notes on every prompt occasionally pulled stale or loosely related context into a session, burning tokens and nudging agents toward assumptions that did not apply to the current task.

Second, a resident server creates real operational surface for a tiny problem. Keeping an HTTP endpoint healthy meant managing a background process, per-device API keys, a tunnel, hook scripts across two different agent clients, and a search index that had to stay in sync with disk. Every time a hook hung or a daemon restarted, it slowed down normal coding sessions.

Third, background harvesting added invisible model calls that were harder to audit. When a note showed up in memory, I had to check whether a human asked for it, a coding session verified it, or a background pass inferred it from an old transcript.

![Retiring the resident memory daemon traded auto-injection for zero upkeep](/images/diagrams/memory-daemon-vs-git-files.svg)

## What replaced it

As shown in the comparison above, the replacement removed the resident server, the HTTP layer, the session hooks, and the background harvester in one sweep. All 38 active notes were migrated into a single private git repository of plain Markdown files, split cleanly into global notes and per-repository subdirectories.

Each note keeps a small YAML frontmatter block with three fields that matter in practice:

```yaml
---
name: deploy-notes
description: One-line summary for fast search
verified: 2026-11-28
expires: 2027-02-28
hosts: laptop
---
```

- `verified` records the last date a human or agent actually confirmed the fact on a real machine.
- `expires` forces time-sensitive notes to show up as stale instead of silently masquerading as current truth.
- `hosts` scopes machine-specific facts (paths, local tools, environment quirks) so a note true on one computer never confuses an agent running on another.

Syncing across machines is just `git pull` and `git push`. Auditing what changed is `git log -p`. Reverting a bad write is `git revert`. Write validation kept the exact same fail-fast rule from before: save immediately or reject on the spot with a clear reason, with no pending review inbox.

## The honest trade-off

Deleting the daemon was a real trade-off. Without hooks, there is no automatic injection when a session starts and no passive harvesting from old transcripts. Agents have to follow a single instruction in their workspace rules: search shared notes on demand before guessing, and update an existing file in place when a verified fact changes.

Sometimes an agent forgets to check a note unless prompted. Even with that cost, the net result has been better every week since the switch. There is zero background upkeep, zero secret-bearing HTTP service to guard, and every single fact in memory is a plain file I can open in an editor, verify in ten seconds, and sync with git.

When a problem has a few dozen notes and two or three machines, a daemon is usually solving a scale you do not have while charging maintenance you pay every day.
