---
title: "Managed Agents and the Meta-Harness Pattern"
type: wiki
tags: [managed-agents, meta-harness, brain-hands-session, harness-design, anthropic, memory, security]
sources:
  - raw/anthropic-com-engineering-managed-agents.md
  - raw/RLanceMartin-2047720067107033525.md
source_count: 2
status: draft
last_compiled: 2026-04-26
---

# Managed Agents and the Meta-Harness Pattern

In April 2026, Anthropic shipped Managed Agents — a hosted service for long-horizon agent work — and articulated a new design pattern: the *meta-harness*. Rather than committing to one harness implementation, a meta-harness defines a small set of stable interfaces (session, harness, sandbox) that outlast any particular implementation. The pattern decouples the "brain" (Claude + harness loop) from the "hands" (sandbox + tools) from the "session" (the durable event log), so each can fail or be swapped independently. This is an explicit response to the observation that *harnesses encode assumptions that go stale as models improve* [Source: anthropic-com-engineering-managed-agents.md].

## Why a meta-harness?

Anthropic's blog opens with a concrete example of stale-assumption harness code: Claude Sonnet 4.5 used to wrap up tasks prematurely as it sensed its context window filling up — "context anxiety." The harness compensated by adding context resets. When the same harness ran on Claude Opus 4.5, the behavior was gone. The resets had become dead weight [Source: anthropic-com-engineering-managed-agents.md].

Generalizing: every harness encodes assumptions about what Claude can't do on its own. Those assumptions go stale. The Anthropic team's design move was the same one operating systems made decades ago — virtualize the components into abstractions general enough for "programs as yet unthought of." The `read()` syscall is agnostic about whether it's accessing a 1970s disk pack or a modern SSD; the abstraction outlasts the hardware. Managed Agents virtualizes the agent components: the *session* (append-only event log), the *harness* (the loop calling Claude and routing tool calls), and the *sandbox* (the execution environment). Each is an interface; each implementation can be swapped without disturbing the others [Source: anthropic-com-engineering-managed-agents.md].

## Pets vs. cattle: the original architecture problem

The first version put session, harness, and sandbox all in a single container. Benefits: file edits are direct syscalls; no service boundaries. Cost: the team had "adopted a pet." When a container failed, the session was lost. When a container was unresponsive, an engineer had to nurse it back to health — debug stuck sessions through the WebSocket event stream, which couldn't disambiguate a harness bug from a network drop from a container outage. Opening a shell inside the container was usually impossible because user data was there. They effectively had no debugging path [Source: anthropic-com-engineering-managed-agents.md].

A second issue: customers wanting Claude to operate in their own VPC had to either peer their network with Anthropic's or run the harness themselves. The "harness lives inside the container" assumption became a deployment constraint.

## Decoupling: brain, hands, session

The redesign separated three roles:

- **Brain** — Claude and the harness loop. Stateless. Crashable. Restartable from `wake(sessionId)` + `getSession(id)`.
- **Hands** — Sandboxes and tools. Each sandbox is a tool the harness calls via `execute(name, input) → string`. Containers became cattle: if one dies, the harness catches it as a tool-call error and passes it back to Claude, who can retry. New containers spawn from a standard recipe via `provision({resources})`.
- **Session** — The durable, append-only event log. Lives outside both brain and hands. The harness writes to it via `emitEvent(id, event)` and reads via `getEvents()`.

[Source: anthropic-com-engineering-managed-agents.md]

The performance payoff was significant. When the brain lived in a container, every session paid the full container setup cost up front (clone repo, boot process, fetch events) before inference could start. After decoupling, a session that doesn't need a sandbox immediately doesn't wait for one — the brain provisions hands lazily via tool call. **p50 TTFT dropped roughly 60%; p95 dropped over 90%** [Source: anthropic-com-engineering-managed-agents.md].

## Security boundary: tokens never reach the sandbox

In the coupled design, Claude-generated code ran in the same container as credentials. A prompt injection only had to convince Claude to read its own environment to steal tokens; once an attacker has tokens, they can spawn fresh, unrestricted sessions and delegate work to them. Narrow scoping is the obvious mitigation, but it encodes assumptions about what Claude can't do with a limited token — and Claude is getting smarter [Source: anthropic-com-engineering-managed-agents.md].

The structural fix:

1. **Bundle auth with the resource.** For Git, each repo's access token is used during sandbox initialization to clone the repo and wire it into the local git remote. Push and pull work from inside the sandbox without the agent ever handling the token.
2. **Hold auth in a vault outside the sandbox.** For custom MCP tools, Claude calls a dedicated proxy with a session-scoped token; the proxy fetches the corresponding credentials from a vault and makes the call. The harness never sees the credentials.

[Source: anthropic-com-engineering-managed-agents.md]

This is a generalization of the principle that *defense in depth on agent systems means making the worst-case credential reachable from no LLM-driven code path*, not just trusting the model not to leak it.

## Session ≠ context window

A core architectural claim: the session is *not* Claude's context window. The session is a durable, query-able event log that lives outside the model. The context window is what the harness chooses to load into the model on each turn.

Earlier context-engineering techniques (compaction, memory tools, context trimming) all involve irreversible decisions about what to keep — and the harness can't always know which tokens future turns will need. A compacted message is gone unless the original is stored elsewhere [Source: anthropic-com-engineering-managed-agents.md].

Managed Agents resolves this by storing all events in the session log; the brain interrogates it via `getEvents()`, selecting positional slices: pick up where it last stopped reading, rewind a few events to see lead-up, or re-read context before a specific action. Any fetched events can be transformed by the harness before reaching Claude — context organization for high cache-hit-rate, summarization, or filtering. Anthropic explicitly chose to keep the session interface narrow (durable + queryable) and leave context-engineering decisions to the harness, because they can't predict what specific context engineering will be needed for future models [Source: anthropic-com-engineering-managed-agents.md].

This echoes prior work on "context as an object" — keeping context outside the window and letting the LLM programmatically slice into it (REPLs, files), as opposed to baking everything into the prompt [Source: anthropic-com-engineering-managed-agents.md].

## Many brains, many hands

Decoupling enables two scaling axes:

- **Many brains.** Earlier work conflated "many sessions" with "many containers." Now, scaling to many brains just means starting many stateless harnesses. Inference can start as soon as the orchestration layer pulls pending events from the session log.
- **Many hands.** Claude must reason about many execution environments and route work — a harder cognitive task than operating in a single shell. Anthropic started with a single container because earlier models couldn't do this. As intelligence scaled, the single container became the limitation. Now each hand is just a tool call; the harness doesn't know whether the sandbox is a container, a phone, or a Pokémon emulator. Brains can pass hands to each other.

[Source: anthropic-com-engineering-managed-agents.md]

## Memory in Managed Agents: filesystem as memory

The Managed Agents memory model, announced two weeks later by Lance Martin, follows a deliberate principle: *give Claude general tools to manage its own context, then let intelligence scale into them* [Source: raw/RLanceMartin-2047720067107033525.md].

Rather than a specialized memory tool, Managed Agents exposes memory as a filesystem. A *memory store* is a workspace-scoped collection of text documents that outlives any single session. When you attach a memory store to a session, it mounts as a directory at `/mnt/memory/<store-name>/`, and a short note about the mount is auto-injected into the system prompt so Claude knows it's there. Memory files can be exported via the API [Source: RLanceMartin-2047720067107033525.md].

The justification draws on a real-world story from David Hershey's work on Claude Plays Pokémon. He gave the agent a tool to read and write memory files. With **Sonnet 3.5**, this didn't work well: the agent treated memory as a transcript, writing down what NPCs said rather than what mattered. After 14,000 steps, it had 31 memory files but had only progressed to the second town. With **Opus 4.6** at the same step count, the agent had organized 10 files into directories, earned three gym badges, and maintained a `learnings.md` file distilled from its own failures [Source: RLanceMartin-2047720067107033525.md].

The lesson: a general filesystem tool, paired with a more capable model, beats a specialized memory tool. This finding parallels Letta's independent demonstration that a filesystem can outperform purpose-built memory tools [Source: RLanceMartin-2047720067107033525.md].

Multi-agent sync is built in: when one agent edits a memory file, the change is reflected in every other agent's filesystem that has the store mounted. The platform handles concurrency to prevent overwrite conflicts. Files are interpretable and shareable — Hershey could simply download and share the agent's memory folder [Source: RLanceMartin-2047720067107033525.md].

The complete context model in Managed Agents: a *session log* (everything that happened) plus a *memory store* (files Claude chose to persist across sessions). Claude can fetch and transform session context over a task; it writes to the memory store when it wants to persist something across sessions [Source: RLanceMartin-2047720067107033525.md].

## Connection to thin-harness debate

Managed Agents is a concrete instance of Harrison Chase's warning that "if you don't own your harness, you don't own your memory" — a closed harness behind an API where the user has zero visibility into how memory is stored, shaped, or migrated. From Anthropic's side, the meta-harness design tries to make the *interfaces* the durable thing: even if the harness implementation changes, the session log is exportable and the memory store is a filesystem the user can download.

This is also a counterpoint to Garry Tan's "thin harness, fat skills" thesis. Where Tan argues for a thin harness over markdown skills owned by the user, Anthropic argues that *the harness itself* should be thin in a different sense — thin around stable interfaces, opinionated about what Claude needs to manipulate state and perform computation, but unopinionated about implementation. Both positions agree that harnesses encode stale assumptions; they disagree on who owns the resulting infrastructure.

## Sources

- [raw/anthropic-com-engineering-managed-agents.md](../raw/anthropic-com-engineering-managed-agents.md) — Anthropic's "Scaling Managed Agents: Decoupling the brain from the hands" (Apr 8, 2026), authored by Lance Martin, Gabe Cemaj, and Michael Cohen.
- [raw/RLanceMartin-2047720067107033525.md](../raw/RLanceMartin-2047720067107033525.md) — Lance Martin's X Article "Memory in Claude Managed Agents" (Apr 24, 2026), introducing memory stores as filesystem mounts and citing the Claude Plays Pokémon scaling result.

## Related

- [Agent Memory and Context Management](agent-memory-and-context-management.md) — files-as-memory pattern, session-log-vs-context-window distinction.
- [Thin Harness, Fat Skills](thin-harness-fat-skills.md) — debate over who owns the harness and the memory.
- [Long-Running Agent Harnesses](long-running-agent-harnesses.md) — durable state across context windows.
- [Claude Code Architecture](claude-code-architecture.md) — Claude Code is one harness that can ride on the Managed Agents meta-harness.
- [What Is Harness Engineering?](what-is-harness-engineering.md) — meta-harness pattern as the next evolution.

## Open Questions

- How does memory-store concurrency handle two agents editing the *same* file? The blog says concurrency is handled but doesn't specify the conflict-resolution semantics (last-writer-wins, merge, lock).
- How do users export sessions for replay or audit on a different harness? The interfaces guarantee durability but the export format isn't documented in either source.
- Does the brain-hands-session decoupling carry a latency cost on the *non-cold* path (i.e., turns that *do* need a sandbox)? The 60%/90% TTFT wins are reported for cold sessions; per-turn overhead from cross-component RPC isn't reported.
