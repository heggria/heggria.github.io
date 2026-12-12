---
title: "A flaky sandbox test and the guess that didn't hold"
date: 2026-12-12
description: "A sandbox test failed now and then. The first theory was wrong, and the real cause was two separate process races."
lang: en
tags: [testing, agents, debugging]
---

One sandbox test in a side project failed every so often. If you reran the whole suite, it passed. A coding agent first noticed it while doing other work, logged it as an out-of-scope follow-up, and moved on. A few hours later I came back to it.

The test covers a small runner. It starts a short shell probe in a sandbox, waits for it to exit, and reads the exit code. Exit code 125 has a defined meaning here. A script that calls `exit 125` is giving a real answer, and the runner has to report it as that answer. When the test failed, the runner had taken a normal `exit 125` and reported `probe_failed`.

## The first theory

I had a theory before anyone looked at the code. A change merged earlier that day added a watchdog that stops commands running too long, and in those tests a stopped command also exits with 125. So I assumed two things were sharing one code. A script saying "125" on purpose and a watchdog killing a process would look the same, and the runner would sometimes guess wrong.

It sounded right, and it matched the timing. I wrote it into the task brief as a suspicion and handed the job to a stronger model tier than usual, because root-causing intermittent failures is the kind of work where a cheaper agent tends to stop at the first plausible story.

The brief had one rule I care more about than the theory: fix the root cause, and don't hide it by loosening the assertion, adding a retry, or extending a timeout. Any of those three would make the test go green. None of them would tell me whether the runner was wrong in production.

## What the agent actually found

It started by testing my theory, and the theory didn't hold up. The agent ran every exit code from 0 to 255 through the real sandbox, and each one was handled according to the contract. Nothing mixed up 125. If the brief had said "fix the exit code collision" without asking for a reproduction first, I think I would have gotten a plausible patch for a bug that didn't exist.

What it found were two separate races. Each one could turn a normal `exit 125` into `probe_failed`.

The first was in process setup. Under concurrent load, macOS would now and then report that creating the process group had failed when it hadn't. The runner believed the report and treated the probe as broken. The agent reproduced it under load: the old code failed once in 2,200 runs. With the fix, the same load ran 2,200 times without a failure. One in 2,200 is about the right rate for a test that "sometimes fails on a busy machine and passes on rerun."

The second was about input. The runner pipes input to the probe on stdin. If the probe exits quickly enough, the pipe closes before the server finishes writing, and the write error surfaced as a probe failure even though the probe had exited cleanly with its intended code. This one was rare in natural runs, so the agent forced the timing. With that condition set up deliberately, the old code failed 40 out of 160 runs, and the fixed code passed every time. The fix was a change in order. The runner now writes the input to a temporary file before starting the probe, so it never races a probe that has already exited.

Neither fix adds a retry or a longer wait. Each one removes a case where the runner reported something false.

## Where retries are fine

The same day, in a different part of the project, I approved retries in an eval harness. The rule there was narrow. If a model's reply got cut off by a runtime error, the sample could be retried up to twice. If the bot simply gave a wrong answer, there was no retry.

That doesn't contradict the rule above. In the eval, a truncated reply is a failure of the system around the thing being measured, and retrying it makes the measurement more accurate. In the runner, the "flaky" part was the thing being measured. A retry there would have hidden a real wrong answer that production code gives under load. Before allowing a retry, I now ask which side of that line the failure is on.

## A second small bug from the same list

One of the other follow-ups fixed in the same batch had a similar shape: a wrong assumption sitting in more places than expected. A 200-character limit on summaries was really counting UTF-16 code units, so one emoji counted as two. The task was to fix the limit in one command. The agent found the same old rule in the contract the web frontend and server share, which meant 200 emoji would still be rejected when the kernel wrote them. In the end three places changed: the manual command, the kernel write, and the web read-back. A test now checks that 200 emoji are written and read back intact and 201 are rejected.

That change only loosens the limit, so every summary already stored stays valid and replays the same way. The one known gap is short: a browser tab still open from before the upgrade could fail to parse a summary longer than the old limit, and refreshing fixes it.

## What I'm still unsure about

The process group fix is backed by 2,200 clean runs under load on one machine. That makes it believable, but it isn't proof, especially for a race that showed up only once per few thousand runs. The stdin race was confirmed by forcing the timing, which shows the failure is real and the fix covers that case, but doesn't show it was the only way to get there. Both bugs were also found on macOS, and I haven't checked whether the process group behavior shows up anywhere else.

The part I'd repeat is the order of work. Reproduce first, write my own theory into the brief as a theory, and rule out retries and longer timeouts before the agent starts. My guess was wrong, and the brief was set up so that being wrong didn't cost anything.
