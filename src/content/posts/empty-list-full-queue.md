---
title: "The queue gauge said zero while jobs waited four minutes"
date: 2026-12-26
description: "A BullMQ wait gauge read the wrong list for prioritized jobs, and fixing it took two passes and left a documented blind spot."
lang: en
tags: [observability, queues, engineering]
---

Two metrics described the same queue and disagreed badly. Over 24 hours, a histogram of job wait times put the P95 for the `media-ingest` queue at about 250 seconds, across roughly 1,091 claimed jobs. Over the same period, the maximum of the "oldest waiting job" gauge was 0.

A zero on that gauge is easy to believe, because it is also what a healthy, empty queue reports. The histogram had been added a few days earlier and arrived at its number by a different route. It records each job's wait once, when a worker first claims it. The gauge asks Redis what is still sitting in the queue.

The cause was in where the gauge looked. It read the head of BullMQ's `wait` list, but in BullMQ 5 a job with a priority above 0 goes into a separate state called `prioritized`. [The BullMQ docs](https://docs.bullmq.io/guide/jobs/prioritized) describe that state and have a separate getter for it. Every `media-ingest` job was enqueued with a priority of at least 1, and `render-export` jobs used 1, 5 or 10. For those two queues, the gauge was reading a list their jobs never entered.

The job count metric had the same gap. It tracked waiting, active, delayed and failed jobs, so a prioritized backlog was missing there too.

## Sampling the front of the line

The first fix added `prioritized` as its own state in the job count metric. It could have been folded into `waiting`, but keeping it separate meant the existing series kept its meaning.

For the age gauge, the PR took the oldest job in `wait`, looked at the first 16 jobs in `prioritized`, and reported whichever was older. Reading the entire prioritized set on every scrape was considered and rejected. With a large backlog, that would load every job each time and could hit the two-second collection timeout.

The 16-job sample was cheap, and it had a flaw that the PR description spelled out. BullMQ sorts the prioritized set by priority first, then first-in, first-out within each priority. The first 16 entries are therefore the most urgent jobs. If more than 16 urgent jobs are queued, an old low-priority job sits behind them and never gets sampled.

That is an awkward place for a blind spot, since low-priority jobs are the ones most likely to be stuck behind other work. Still, the gauge had gone from always reporting zero for these queues to reporting a lower bound. The PR merged with the limitation written down and a follow-up planned.

## Looking at every priority

The follow-up merged a few hours later. The plan had been to read the oldest job at each priority level, one lookup per level. That sounds complete if the first job in a level is always the oldest one.

It isn't always. BullMQ's sort score combines the priority with a counter, and creation time isn't part of it. When a delayed job becomes runnable, or a failed job returns after backoff, it can join the back of its priority level despite having been created long before the jobs ahead of it. In a check against a real local Redis, a delayed job created 100 seconds earlier landed behind one created 10 seconds earlier. Reading only the front would have reported 10 seconds.

So the merged version samples both ends. A read-only Redis script jumps from one occupied priority level to the next and returns up to 16 job IDs from the front and 16 from the back of each. The collector removes duplicates and fetches only the timestamps.

The cost depends on how many priority levels are in use, regardless of how many jobs are queued. For P occupied levels, it takes P + 1 script calls and at most 32P timestamp reads. With 10,000 jobs spread across three priorities on a local Redis, 100 sequential collections had a median of 1.72 ms and a maximum of 7.19 ms.

## Where it still stops

A level with up to 32 jobs is fully covered. In a larger one, an old retry can sit in the middle, outside both samples, and the gauge will under-report. BullMQ has no index by creation time for this set, so an exact answer would mean scanning every job or maintaining another index through every queue transition. The PR accepted the lower bound.

The reads also aren't an atomic snapshot, so jobs can move while the collector is working. The PR lists what wasn't tested: production, Redis Cluster, network latency beyond a local setup, and workers actively churning through jobs during collection.

There is also a difference in what the two metrics call waiting. The histogram subtracts a job's requested delay, so its clock starts when the job becomes runnable. The gauge uses creation time. In the test above, the delayed job counted as 100 seconds old as soon as it was promoted, even though much of that time may have been intentional delay. For queues that use delays or backoff, a high gauge value can mean an old job without meaning a slow queue.

The two metrics also miss different things. The histogram only sees jobs that a worker has claimed, so a job that is stuck and never picked up won't appear in it. The gauge can see that job, provided it falls within the sample. That is a good reason to keep both on the same dashboard, and to investigate when one shows minutes of waiting and the other shows none.

The practical check I would take from this is a small one. For any queue gauge, enqueue a job with the same options production uses, leave it unclaimed for a second, and confirm that the number moves. The first fix included a check like that: a backlog made up only of prioritized jobs, held for 1.1 seconds, produced a reading of 1.102 seconds. A test using a plain job with no priority would have passed against the broken version.
