---
title: "Why regex lint wasn't enough for an AI-drafted blog"
date: 2026-12-02T08:10:00+08:00
description: "My first automated essay draft passed every regex secret and path check with zero errors, and still had to be blocked. What that taught me about three-layer publishing gates and zero-queue review."
lang: en
tags: [agents, security, writing]
---

Recently I wired up a small pipeline to help turn my real engineering work into blog drafts. Once a week, an agent scans my personal coding sessions from the past seven days, picks one concrete problem I actually solved, and writes a short technical post.

Because those session logs live on machines where I also run personal infrastructure and work projects, publishing from them carries an obvious leak risk. Before letting the pipeline produce a single draft, I wrote a strict deterministic linter in front of it.

## What regex lint caught, and what walked right past it

The deterministic linter checks everything a static rule can catch reliably:

- API key prefixes, private key headers, and sensitive credential variable names.
- IPv4 addresses, local home directory paths, and local network hostnames.
- Private subdomains, internal company terms, ticket IDs, and unreleased project names.
- Image EXIF metadata and banned marketing clichés.

If any rule trips, the pipeline gives the drafting pass one chance to fix the exact violation. If the second pass still fails, it aborts hard and posts a failure notice.

On the very first real trial draft, the linter came back completely green. Zero errors, zero warnings. Not a single IP address, secret prefix, local path, or banned word appeared anywhere in the text.

Then I read the draft. Even though every literal identifier had been stripped out, the prose cleanly explained an operational detail about how my own setup handled permissions and credentials. Nothing in the text matched a regex pattern, because it was written in plain, abstract English and Chinese sentences. Yet anyone reading it would have learned internal security details about a live personal setup that had no business being on a public website.

Regex checks syntax. It cannot judge whether a paragraph reveals an operational weakness or describes how your credentials are organized.

![Regex lint stops literal leaks; semantic rules and human sign-off catch the rest](/images/diagrams/three-layer-publish-gate.svg)

## Moving to a three-layer publishing gate

That first trial made the missing boundary obvious. Automated checks are necessary, and they are only the first layer. The pipeline now runs through three distinct gates before anything original reaches a public repository:

1. **Layer 1: Deterministic regex and metadata lint.** A single shared CLI checks every draft and attached image before a review card is even created. Passing runs emit a SHA-256 lock receipt bound to the exact file bytes. If the file changes after linting, the publish step refuses to run until lint passes again.
2. **Layer 2: Explicit semantic boundary rules.** Every time human review catches a conceptual leak, I turn that category into an explicit prohibition in the drafting instructions. The prompt now forbids describing unpatched infrastructure weaknesses, private network topology, and credential storage layouts, even in abstract terms with all names removed.
3. **Layer 3: Single-card human sign-off.** Original essays and social posts never auto-publish. Passing drafts push one interactive message card where I can read the full text, click approve, reply with edits, or skip.

The only part of the site allowed to auto-publish is a separate daily AI news digest, which lives in its own section, carries a clear note that it was collected and drafted by AI, links to primary external sources, and only goes live the next morning if every lint check passed with zero errors. Original engineering essays and public social posts always wait for an explicit human yes.

## Avoiding the review-backlog trap

There is an obvious tension between "every original post needs human approval" and another rule I live by: never build a pending review backlog.

Earlier, when I experimented with an approval inbox for agent memory writes, I learned I simply do not go back and clear queued items. A review folder with twenty waiting drafts turns into a graveyard within two weeks, and the system silently stops being useful.

To keep human sign-off without building a backlog, the pipeline follows two constraints:

- **One card at a time, delivered where I already look.** No web dashboard to log into, no weekly queue-clearing chore.
- **Lazy 48-hour expiry.** Lock receipts and staged drafts carry a 48-hour lifetime cleaned up lazily on the next CLI invocation, with zero extra cron jobs or background daemons. If I do not approve a draft within two days, it drops quietly instead of piling up.

## Three practical lessons

First, filter the inputs before the writer ever sees them. The weekly session miner now runs behind a fail-closed personal-repository allowlist and company-repository denylist, so work logs never enter the drafting prompt in the first place. Blocking sensitive context upstream is always safer than asking a downstream filter to scrub it back out.

Second, turn every human-caught leak into a permanent Layer 2 rule. Fixing one paragraph saves one post; writing down the semantic boundary keeps future drafts from repeating the same mistake.

Third, keep the linter shared across every publishing surface. Running the exact same ruleset on blog drafts, profile updates, and short social threads means a newly patched blind spot protects all of them at once.
