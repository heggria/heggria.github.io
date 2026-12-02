---
title: "58% first-pass rejections, 83% real bugs: cross-vendor blind code review in practice"
date: 2026-12-02T08:30:00+08:00
description: "Why I strip the author's explanation before sending an agent's diff to a model from a different vendor, and what 257 real reviews showed."
lang: en
tags: [agents, code-review, engineering]
---

When coding agents write most of the code in a repository, the bottleneck moves quickly. Generating a plausible patch takes minutes. Knowing whether that patch actually holds up takes much longer.

Since November 16, I have tracked every cross-vendor review on my personal repositories. Across 257 reviews, 57.6% of changes were rejected on the first pass by a reviewer model from a different vendor. Out of 214 findings raised during those reviews, 82.7% turned out to be real issues that got fixed before merge. After changes cleared review, 89.1% of full batch checks (49 of 55) passed on the first try, landing 83 tasks with an average of 19 minutes of agent time per task.

Those numbers surprised me when I first pulled them together. Every single one of those patches had already passed type checks, unit tests, and a local build before review even started. Yet nearly three out of five still had a problem worth blocking on the first look.

## Why self-review misses real bugs

If you ask the same model that wrote a patch to review its own work inside the same conversation, it almost always approves. Even if you open a fresh session with the same model family and paste in the author's summary, the summary does most of the persuading for it.

A good PR description tells a clean story: why the workaround was needed, why a check was relaxed, why an edge case "cannot happen in practice." Models are trained to be helpful and coherent, so a coherent explanation pulls the reviewer toward agreement. The review turns into verifying that the story matches the diff, instead of checking whether the diff is actually safe.

Splitting the author and the reviewer across different model vendors helps, because two model families rarely share the exact same blind spots. Stripping the author's narrative helps even more.

![Stripping author context before cross-vendor review catches real bugs before merge](/images/diagrams/cross-vendor-blind-review.svg)

## What crosses the blind review boundary

As shown in the diagram above, each task runs inside its own git worktree so parallel agents do not step on each other. Automated checks run first inside that local author context. If typecheck, tests, or build fail, the reviewer never even wakes up.

Once local checks are green, I strip the chat history and the author's rationale completely. Only three inputs cross the boundary to the reviewer model:

1. The raw git diff.
2. The task contract and any affected public schema or interface.
3. A fixed seven-rule review rubric.

The reviewer does not hear why the author thought a shortcut was fine. If a line in the diff looks suspicious, the code itself has to justify it.

## The seven rules the critic checks against

Generic prompts like "review this PR carefully" produce vague style suggestions and miss structural bugs. I keep the rubric short (seven hard rules) and concrete enough that findings point to specific lines:

- **Subtract before patching.** If the same file or directory has accumulated three or more `fix:` commits in the last 14 days, stop layering local patches on top of symptoms. Find the root cause or delete redundant state.
- **No silent swallowing or weakened tests.** Deleting assertions, loosening validation, or adding empty `catch` blocks to turn CI green is an automatic rejection.
- **Explicit blast radius.** Changes touching auth, billing, migrations, routing, or shared contracts must state backward compatibility and failure modes explicitly.
- **Real host verification.** UI interactions, build outputs, cross-process protocols, and deployment configs cannot rely on unit tests alone. If something was not tested in its real host environment, say so plainly.
- **CLI parity.** Operational controls available in a web UI need an equivalent CLI command rather than a manual click-through step.
- **Context-stripped cross-vendor review.** High-risk diffs go to an independent model from another vendor with zero author narrative.
- **Zero surprise daemons.** Do not introduce background services or heavy dependencies to solve stateless problems.

When the reviewer blocks a change, its findings go back to the author agent in the original worktree. The author fixes the real issues, reruns automated checks, and sends the updated raw diff across the boundary again. Only after the reviewer approves does the run get a receipt tied to the commit and join the next batch merge to `main`.

## What the numbers do not hide

Cross-vendor blind review catches a lot, and it also has real failure modes worth stating plainly.

First, roughly 17% of findings were false positives, over-cautious nits, or misunderstandings caused by missing broader context. Stripping narrative raises precision against bad shortcuts, at the cost of occasional extra triage when a seemingly odd line actually exists for a subtle upstream reason. The fix there is usually adding a two-line code comment next to the invariant so both humans and future reviewers can see it in the diff itself.

Second, giving a reviewer shell access to run reproduction commands inside a live checkout can bite back. Early on, a reviewer tried to run a quick reproduction script inside a real worktree and accidentally mutated local config files, and another test hit a live server listening on a local port. Reproduction checks belong in temporary directories with isolated ports, never against shared state.

Third, blind review still cannot see everything outside the repository. File-overlap checks miss symbol or lock dependencies across parallel branches, and static diff reading cannot replace exercising a real browser, filesystem, or network boundary. That is why the fourth rule in the rubric exists: when something was not exercised in the real host environment, the review has to mark it unverified instead of pretending unit tests proved it.

## Where the human fits

With isolated worktrees, automated checks, and blind cross-vendor review handling the first pass, I spend very little time reading broken boilerplate. I get pulled in when scope is ambiguous, when a rule trade-off needs a judgment call, or when a change touches a sensitive boundary.

Code generation keeps getting cheaper. Keeping `main` trustworthy comes down to making sure the model that wrote the patch is never the only one certifying it.
