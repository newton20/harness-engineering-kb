---
title: "Autogenesis: A Protocol for Self-Evolving Agents"
type: wiki
tags: [self-evolution, agent-protocol, autogenesis, rspl, sepl, version-lineage, lifecycle, mcp, a2a]
sources:
  - raw/arxiv-org-pdf-2604-15034.md
source_count: 1
status: draft
last_compiled: 2026-04-26
---

# Autogenesis: A Protocol for Self-Evolving Agents

Most self-evolving agent systems are ad hoc. A skill is rewritten, a prompt is tweaked, a memory file is updated — and the changes are buried in glue code that no other system can audit, replay, or roll back. Existing connectivity protocols (MCP, A2A) standardize *invocation*; they don't define *state mutation*. The Autogenesis Protocol (AGP), introduced by Zhang et al. in arXiv:2604.15034 (April 2026), is a two-layer protocol that decouples *what evolves* from *how evolution occurs*. The Resource Substrate Protocol Layer (RSPL) defines the evolvable substrate — prompts, agents, tools, environments, memory — as protocol-registered resources with explicit state, lifecycle, and version lineage. The Self-Evolution Protocol Layer (SEPL) defines a closed-loop operator interface — Reflect, Select, Improve, Evaluate, Commit — that governs how updates are proposed, assessed, and committed [Source: arxiv-org-pdf-2604-15034.md].

## Why a protocol, not a library

The paper's framing draws a deliberate analogy to MCP. Just as MCP standardized N×M tool integrations into N+M, AGP aims to standardize the substrate on which optimization algorithms (TextGrad, Reinforce++, GRPO) operate. Without it, agent self-modification is fragmented: developers rely on brittle glue code, and agent components are tightly coupled to the host loop. With it, the same optimizer can act on prompts, agents, tools, environments, or memory — all addressed through a uniform interface [Source: arxiv-org-pdf-2604-15034.md].

The three problems a self-evolution protocol must address:

1. **Decoupling.** Resources (prompts, tools, memory) must be abstracted from the agent's core logic — *passive, independently managed entities* rather than tightly coupled code blocks.
2. **Safety and auditability.** Strict version control and rollback mechanisms ensure every evolutionary step is traceable and reversible.
3. **Formalism.** A standardized operator set (reflect, propose, verify) governs evolution as a rigorous control loop instead of heuristic text mutation.

[Source: arxiv-org-pdf-2604-15034.md]

## Layer 1: Resource Substrate Protocol Layer (RSPL)

RSPL defines the evolvable substrate as five entity types — a minimal-but-expressive substrate covering modern agent stacks:

- **Prompt** — instructions
- **Agent** — decision policies
- **Tool** — actuation interfaces (native scripts, MCP tools, agent skills)
- **Environment** — task/world dynamics
- **Memory** — persistent state with agent outputs

Each resource entity is represented as a tuple `(name, description, function, trainable_marker, metadata)` with:

- `name` — unique identifier
- `description` — short human-readable summary
- `function` — input-to-output mapping
- `trainable_marker ∈ {0, 1}` — indicates whether the resource is evolvable
- `metadata` — auxiliary properties

[Source: arxiv-org-pdf-2604-15034.md]

**Crucially, resources in RSPL are passive.** They encapsulate no optimization logic and cannot self-modify; all observations and state transitions occur only through controlled, interface-mediated operations invoked by SEPL. This is a deliberate inversion of the usual "agent owns its tools" pattern: in AGP, the agent and its tools are *peer resources* under SEPL's control [Source: arxiv-org-pdf-2604-15034.md].

The infrastructure exposes:

- **Server interface and context manager** — registration, lifecycle control, version lineage, state access
- **Version manager** — tracks every commit on every resource (e.g., V1.0.0 → V1.0.1 → V1.0.3 lineages)
- **Model manager** — handles LLM bindings
- **Dynamic manager** — orchestrates instantiation
- **Tracer module** — records every operation for audit

[Source: arxiv-org-pdf-2604-15034.md]

This treats prompts and tools as *first-class versioned objects* the way Git treats files — every change has a hash, a parent, and a path back to any prior state.

## Layer 2: Self-Evolution Protocol Layer (SEPL)

SEPL defines the evolution loop as five atomic operators:

1. **Generate** — Initialize candidate answer
2. **Reflect** — Generate proposals for improvement based on observed performance
3. **Improve** — Apply variable improvements
4. **Evaluate** — Score the modified resource
5. **Commit** — If accepted, commit with version increment; else discard

[Source: arxiv-org-pdf-2604-15034.md]

The contract: every accepted evolution step is documented (lineage), reversible (rollback), and isolated (the resource is mutated through an interface, not by mutating in place). This means an optimizer like TextGrad or GRPO can drive the loop without knowing whether it's improving a prompt, a tool's description, or an agent's policy — RSPL hides the resource type behind a uniform interface.

## AUTOGENESIS-AGENT and AUTOGENESIS-SYSTEM

Built on AGP, the authors present two systems:

- **AUTOGENESIS-AGENT** — A reasoning-and-acting tool-calling agent. Instead of hard-coded components, it dynamically instantiates, retrieves, and refines resources through the protocol interfaces during execution.
- **AUTOGENESIS-SYSTEM (AGS)** — A self-evolving multi-agent system that uses the same protocol substrate.

[Source: arxiv-org-pdf-2604-15034.md]

The reference architecture from the paper diagrams a multi-agent flow: a Planning Agent decomposes user objectives into sub-tasks; a Browser Use Agent decides actions and records results; a Reporter Agent adds content and exports reports. The Planning Tool (a versioned RSPL resource) supports `create`, `delete`, `update`, `mark-step-completed` operations. SEPL runs the multi-agent optimization cycle around these resources [Source: arxiv-org-pdf-2604-15034.md].

## Evaluation

AGS was evaluated on four challenging benchmarks:

- **GPQA** (Rein et al., 2024) — graduate-level science QA
- **AIME** — competition mathematics
- **GAIA** (Mialon et al., 2023) — general AI assistants benchmark requiring tool use
- **LeetCode** — competitive programming

The paper reports consistent improvements over strong baselines, supporting the effectiveness of (a) standardized resource management and (b) closed-loop self-evolution as separable contributions [Source: arxiv-org-pdf-2604-15034.md].

## Connection to existing protocols

AGP is positioned as **complementary** to MCP and A2A, not a replacement:

- **MCP** standardizes how a model invokes a tool — *connectivity*. AGP standardizes how a tool's definition itself can be versioned and mutated — *state evolution*.
- **A2A** standardizes how agents communicate — *message passing*. AGP standardizes what agents are made of and how they change — *substrate*.

[Source: arxiv-org-pdf-2604-15034.md]

The paper notes that connectivity protocols leave the internal state of agents and resources opaque. They specify how agents and tools interact, but don't define mechanisms for managing resource lifecycles, tracking version lineage, or constraining state mutations over time. AGP fills that gap [Source: arxiv-org-pdf-2604-15034.md].

## The bigger claim

The paper closes by arguing this represents a shift "from manual prompt engineering to automated protocol engineering." If standardized resource representations exist, optimization algorithms can be applied uniformly across diverse agent components. A prompt optimizer, a tool-description optimizer, and a memory-update optimizer become instances of the same family — distinguished only by which RSPL resource they target.

This is the strongest formal version of the position that **agents should be built like organizations with versioned roles, not like programs with hard-coded state**. Compare with Garry Tan's resolver pattern (a routing table for skills, audited by `check-resolvable`), where the underlying intuition is the same — every capability is a first-class addressable resource — but the formalism is markdown rather than a typed protocol.

## Sources

- [raw/arxiv-org-pdf-2604-15034.md](../raw/arxiv-org-pdf-2604-15034.md) — Wentao Zhang et al. (April 2026), "Autogenesis: A Self-Evolving Agent Protocol," arXiv:2604.15034v2. Code at https://github.com/DVampire/Autogenesis.

## Related

- [Self-Evolving Agents and Skillify](self-evolving-agents.md) — Garry Tan's skillify pattern; formal complement to AGP's RSPL/SEPL split.
- [Autoresearch and Self-Improvement](autoresearch-and-self-improvement.md) — autonomous improvement loops for agent skills.
- [Agentic Design Patterns](agentic-design-patterns.md) — broader catalog of agent design patterns.
- [Tool Design Patterns](tool-design-patterns.md) — tools as first-class versioned resources.
- [Managed Agents and the Meta-Harness Pattern](managed-agents-meta-harness.md) — Anthropic's session/harness/sandbox decoupling parallels RSPL's resource-typing move.

## Open Questions

- AGP requires every component to be RSPL-typed and version-managed. The paper doesn't quantify the *engineering overhead* of converting an existing harness (Claude Code, OpenClaw, Devin) into AGP-compliant resources. Real-world adoption hinges on this cost.
- The five-operator SEPL loop (Generate, Reflect, Improve, Evaluate, Commit) parallels Garry Tan's 10-step skillify checklist (write skill, write deterministic code, unit tests, integration tests, LLM evals, resolver trigger, resolver eval, check-resolvable, smoke test, brain filing rules). Are these formally equivalent, or does skillify add gates AGP doesn't?
- Version lineage and rollback are easy claims to make and hard to design well. Two open questions: (a) what's the rollback semantics when a downstream resource depends on a rolled-back upstream resource? (b) how does AGP handle non-monotonic improvements (a change improves task A while regressing task B)?
