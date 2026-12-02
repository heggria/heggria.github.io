---
title: "Agent 卡住了，先别急着重启"
title_en: "When an agent stalls, don't restart it first"
date: 2026-10-09T00:00:00.000+08:00
description: "部署时工具结果丢了，Agent 就会一直干等。重启没用，得先弄清它在等哪一次调用。"
description_en: "If a deploy drops a tool result, the session keeps waiting. Check which call is pending before retrying or risking duplicate side effects."
lang: zh
tags: [agent, 工具调用, 工程]
---

10 月 8 日 Every 发了一篇[文章](https://every.to/source-code/why-we-handed-our-agent-s-infrastructure-to-anthropic)，作者 Paridhi Agarwal 讲了他们踩过的一个坑，挺典型的。

他们的 Agent 跑在 Anthropic 托管的会话里，自定义工具要回到自家服务器上执行。部署更新的时候，服务器偶尔会在把工具结果送回去之前就退出。会话那边还活着，就一直等这个结果。发新消息没用，中断也没用，最后是给每个没回的请求补上响应，才恢复过来。

遇到这种情况，一般第一反应是重启一下。但它等的那条结果已经丢了，重启之后还是接着等。

## 它在等什么

自定义工具的流程是：会话发起调用，你的服务去执行，再把结果送回会话。执行完、还没送回去的这一段，是会断的。

[Claude Managed Agents 的文档](https://platform.claude.com/docs/en/managed-agents/events-and-streaming#answer-tool-calls-that-pause-the-session)写得很清楚：会话暂停时会列出卡住它的事件 ID，这些事件全处理完才会继续。中断请求返回成功，也只是进了队列，工具还在跑的话，要等更久才生效。

所以中断发成功了，不代表 Agent 停了。要排查，得找到具体是哪一次调用，看结果该谁回、回了没有。

## 麻烦的是，事情可能已经做完了

比如这个工具是发消息的。消息已经发出去了，服务在回传结果前挂了。会话这边看到的就是：没有结果。

这时候把调用再跑一遍，对方就会收到两条。发消息还好，换成建工单、下订单，就真出事了。

所以恢复之前，先把情况分成三种：

- 确定还没执行：直接执行
- 确定已经执行了：把结果找回来，补给会话
- 不确定：先去下游查记录，查不清楚就交给人

第三种最容易被忽略，因为系统里它多半只显示成一个「失败」。当成失败重试一下，看着恢复得很快，多出来的那条消息最后得用户自己收拾。

## 我会怎么做

下面是我自己的想法，Every 的文章里没说他们是这么做的。

- 收到调用时，先把会话 ID、调用 ID 和状态记下来。
- 操作做完，先存结果，再回传。回传失败就重发存好的结果，别把操作重新做一遍。
- 下游支持幂等键的话，同一次操作重试时用同一个键。
- 部署前先停止接新任务，让正在跑的调用跑完。超时没跑完的要留下记录，别跟着旧进程一起没了。

这样也不是百分之百稳。下游已经成功、本地还没来得及记下来的那一瞬间，服务照样可能挂。这种只能去下游查，或者靠幂等兜着。

下次 Agent 卡住，我会先查它在等哪一次调用的结果，再决定是补结果、重跑，还是找人确认。
