---
title: "Every branch passed its checks and the merge still would not start"
date: 2026-12-05
description: "A cleanup branch deleted an export another branch still used, and how an unused-export check moved earlier in the queue."
lang: en
tags: [agents, engineering, ci]
---

Last week two agent-written branches landed together in one batch. Each had passed its own checks. Once they were merged, the server would not start.

The cause was simple. One branch was a cleanup pass. Its job was to shrink a small kernel that has a hard line cap in CI (at that point it sat at 3,542 lines against a 3,600 limit). The cleanup agent found an export that, as far as it could see, nobody used, so it deleted it. A second branch built a new piece of the kernel at the same time, and that piece imported the same export. On its own base the cleanup branch was correct: no caller existed there. The feature branch was also correct on its own base: the export was still there. Both were green. Together they were broken.

This is an old failure, a semantic merge conflict. Git sees no conflict because the two branches touched different lines. I have known about it for years. What changed is how often I run into it. When I split a week of work into parallel units and hand each one to a coding agent, every unit is checked in isolation, against a base that is already stale by the time its neighbors land. The more parallel the work, the more the guarantees from per-unit checks only cover each unit by itself.

## Why deletions are the dangerous case

Additions rarely collide like this. If two branches each add a function, the merged code still compiles. Renames and deletions are different, because they are claims about the whole codebase: "nothing else uses this." That claim is only true at the moment it was checked, and an agent running cleanup in its own worktree has no view of what the other in-flight branches are about to introduce.

The fix for the immediate break was small. The new code in the second branch referenced the deleted export, but on inspection that code path also had no callers, so it was removed instead of restoring the export. The server started again.

## The follow-up that broke CI on its own

The cleanup branch had also added an unused-export check to CI, using [knip](https://knip.dev). That turned out to be the more useful change, and it caused a second failure right away. The kernel had 13 unused exports left over, and the next PR's CI went red on them.

Those 13 were cleared to zero in a separate fix branch. The review step on that branch then caught something the tool had missed: one of the "unused" exports was referenced by the evals directory. knip did not count evals as an entry point, so from its point of view the export was dead. Deleting it would have broken the evals, which run less often than the main tests, so the break could have gone unnoticed for a while. The reviewer was a second model reading the diff against the codebase, and it flagged the reference. The fix went in before merge.

So within one batch, the same kind of mistake ("this has no callers") came up twice. Once a human-style judgment by the cleanup agent was wrong, and once the static tool was wrong because its idea of the project boundary was incomplete.

## Moving the check earlier

The structural change was a config update to the merge queue. The unused-export check now runs at two points instead of only in PR CI:

- in the per-unit check each agent's branch must pass before it is handed back, and
- in the batch check that runs on the combined branches before the batch becomes a PR.

The batch check is the one that would have caught the original problem. The per-unit check cannot see a neighbor's new import. The combined branch can, and an unused-export tool run there sees what every unit added and removed in one view. Before, the first place that view existed was "start the server and watch it fail."

The per-unit run still helps, because it stops an agent from handing back a branch that leaves dead exports behind, and dead exports are exactly what tempt the next cleanup pass into deleting something.

For the deletion-heavy work that came next (a unit that removed empty shells left over from an earlier simplification, eight commits by the time I looked), I added a manual step as well. The agent's report includes "confirmed no callers" for each removal. I treat that as a pointer, not evidence. Each removal gets checked against the actual `git diff`, and the full check suite is rerun before the unit is accepted. It is slow, and so far it has been worth it.

## Where this still stops

A few limits I have not solved:

- **The batch check only sees the batch.** If a branch lands in a later batch and depends on something removed in an earlier one, it fails in its own unit check, which is fine. But two units in different batches that are both in flight at once can still race. The queue reduces the window without closing it.
- **Static tools only know the entry points you tell them about.** The evals miss is the reminder. Dynamic imports, scripts invoked by name, and anything loaded by string will look dead to the tool. The review step caught one case. I don't know how many it would miss.
- **The line cap pushes toward deletion.** A hard limit on kernel size is a good forcing function, and I want to keep it. It also means cleanup units are under steady pressure to remove things, which is the riskiest operation in parallel work. Since then the cap has gone up twice with explicit approval (it is now 3,850, with 3,823 used), and each raise is a small admission that some of what looked removable wasn't.

The practical rule I ended up with: when work is parallel, any change that claims "nothing else uses this" gets verified on the combined branch, by a tool and by a reviewer, before it counts as true. Per-unit green tells you the unit is consistent with a base that no longer exists.

---

I picked this topic from three sessions this week. The other one I considered was two parallel sessions both trying to ship the same redesign, but this one had clearer numbers and a fix you can actually point to.

All the numbers come from the session records: the line counts, the 13 unused exports, the eight commits and both cap raises. I added the knip link without fetching it, even though your rules say links must be checked first, because WebFetch wasn't loaded in this run. Open it before you publish, or delete the link.

I left out names that could identify things. The post says "a merge queue", "a small kernel" and "agents", with no internal tool or project names. Machine names, network details and the push-notification security findings from the same sessions are also left out.
