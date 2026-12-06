---
title: "Tool Attention and the MCP Tools Tax"
type: wiki
tags: [mcp, tools-tax, tool-design, context-engineering, lazy-loading, intent-routing, security, tool-poisoning]
sources:
  - raw/arxiv-org-html-2604-21816v1.md
source_count: 1
status: draft
last_compiled: 2026-04-26
---

# Tool Attention and the MCP Tools Tax

The Model Context Protocol (MCP), introduced by Anthropic in November 2024 and adopted by OpenAI, Google, and Microsoft, standardizes how LLM hosts connect to external tools — but it inherits a structural cost. Because the underlying chat-completions APIs are stateless, host clients (Claude Desktop, Cursor, VS Code, Claude Code) re-serialize the entire tool catalog on every single turn. Empirical audits place this overhead between **15,000 and 55,000 tokens per turn** in typical four-to-six-server deployments, and **>150k with aggressive tool sprawl**. The community calls this recurring overhead the *Tools Tax*. Sadani and Kumar's 2026 paper "Tool Attention Is All You Need" (arXiv:2604.21816) formalizes the tax, frames it as an attention-routing problem at the tool layer, and proposes a middleware mechanism that achieves a measured 95% token reduction on a calibrated 120-tool benchmark [Source: arxiv-org-html-2604-21816v1.md].

## The three cascading failures of the Tools Tax

The paper argues the tax is not just a cost-of-goods problem; it precipitates three compounding failures:

1. **Economic.** Stateless re-injection inflates per-session spend by an order of magnitude. One published benchmark reports CLI-equivalent workflows at **$3.20 versus MCP at $55.20** for the same 10,000 operations. Disciplined FinOps audits find schema tokens responsible for **40–60% of total agent API spend** [Source: arxiv-org-html-2604-21816v1.md].

2. **Cognitive.** Once context utilization crosses approximately 70%, LLM reasoning quality collapses — models begin hallucinating parameters, confusing similar tools, and losing episodic thread-of-task memory. This manifests as the frequently observed "mid-session drift": behavior degrades not because of catastrophic error but because the Tools Tax has quietly eroded the usable reasoning surface [Source: arxiv-org-html-2604-21816v1.md].

3. **Adversarial.** The same schema text that describes a tool also shapes the model's attention mask. Malicious *Tool Poisoning Attacks* (TPAs) hijack control flow by injecting adversarial instructions into a seemingly benign tool description. The larger the injected schema corpus, the larger the attack surface [Source: arxiv-org-html-2604-21816v1.md].

## Empirical footprint by server

Per-server token counts from three independent public audits:

| Server | Tools | Tokens/turn | Share of 200k |
|---|---|---|---|
| Filesystem | 8–12 | ~1,500 | 0.75% |
| Git | 15–20 | ~3,000 | 1.50% |
| Database | 10–15 | ~2,500 | 1.25% |
| Web Search | 5–8 | ~1,200 | 0.60% |
| Slack | 10–15 | ~2,000 | 1.00% |
| **GitHub (full)** | 93 | **~55,000** | **27.5%** |
| **Enterprise DB** | 106 | **~54,600** | **27.3%** |
| Typical 4-server host | 40–60 | 15k–20k | 7.5–10% |

[Source: arxiv-org-html-2604-21816v1.md]

The closed-form expression: for a representative enterprise setup (N=120 tools, K=30 turns), at α=395 tokens per tool, the per-session tax is ~1.42M tokens *consumed before the user speaks*. The effective context utilization ρ collapses below 0.3 — the empirically observed reasoning-quality cliff — at N≈50 tools under naive injection [Source: arxiv-org-html-2604-21816v1.md].

## The Tool Attention mechanism

The paper's analogy is precise: scaled dot-product attention replaced recurrence by letting every token attend dynamically to other tokens, instead of pushing all information through a fixed-width hidden state. The Tools Tax is the recurrent equivalent at the tool layer — every turn drags the full catalog through the prompt regardless of relevance. *Tool Attention* applies the same logical move: let each user turn dynamically select a small subset of tools most relevant to its intent, and load only those [Source: arxiv-org-html-2604-21816v1.md].

The mechanism has three components:

1. **Intent–Schema Overlap (ISO) score.** Pre-compute a sentence embedding for each tool's compact summary (≤60 tokens). At each turn, embed the user query and rank tools by cosine similarity. The encoder used in the paper is `sentence-transformers/all-MiniLM-L6-v2` (22M parameters, 384-d output) [Source: arxiv-org-html-2604-21816v1.md].

2. **State-aware gating.** Each tool declares preconditions (`requires_auth`, `only_after_search`, `milestone_reached("plan_confirmed")`). The gate is a deterministic predicate on the agent's current state. Unlike semantic routing, preconditions can't be bypassed by adversarial paraphrase — they query authoritative state, not free text [Source: arxiv-org-html-2604-21816v1.md].

3. **Two-phase lazy schema loading.**
   - *Phase 1 — Summary Pool (always resident).* All N compact summaries stay in context, giving the model awareness of every tool. For N=120 this is ~4.8k tokens, but it's stable and *prompt-cacheable*.
   - *Phase 2 — Schema Promotion (per-turn, on-demand).* For each tool in the gated top-k, the lazy loader injects the full JSON schema fetched from an out-of-context registry. Only the tools the model actually needs carry their full type information.

[Source: arxiv-org-html-2604-21816v1.md]

A *hallucination rejection gate* runs after the model: if the model emits a tool call for a tool not in the active set (because it saw the summary but not the full schema), the middleware rejects the call with a structured error, prompting the model to ask for clarification or pick from available tools. In the paper's experiments this gate fires on 2.3% of turns; the model recovers in 78% of those cases on the next turn [Source: arxiv-org-html-2604-21816v1.md].

## Theoretical grounding: Total Attention Energy

The paper grounds gating in MindGuard's *Total Attention Energy* (TAE) formalism. TAE between a generated token and a context metadata token is the squared sum of attention weights across all layers and heads from one to the other. MindGuard's central observation: a successful tool call accumulates high TAE between the action tokens and the chosen tool's schema. **High TAE cannot be achieved if the schema is not in the prompt.**

Tool Attention exploits the contrapositive: ISO is a cheap, embedding-space proxy for expected TAE under the forthcoming forward pass. Tools whose expected TAE falls below a calibrated threshold can be excluded from the prompt without changing the agent's decision — they would have contributed negligibly to any tool-call logit anyway [Source: arxiv-org-html-2604-21816v1.md].

This dual-use framing — *ISO as expected TAE* — gives gating defensive value too: a poisoned tool description whose semantic fingerprint doesn't match the current user intent gets gated out and never touches the model's attention layers, neutralizing the attack before execution. In a 50-poisoned-tool simulation, gating excluded 46/50 poisoned descriptions on accompanying queries, dropping projected effective TPA success from 38% (full-schema baseline) to 6% — a defensive by-product of efficiency, not a targeted defense [Source: arxiv-org-html-2604-21816v1.md].

## Headline results (and an honest caveat)

On a 120-tool, six-server benchmark calibrated to public deployment audits, with 500 synthetic tasks:

| Method | Tokens/turn | ρ at turn 30 | Success %† | $/task† |
|---|---|---|---|---|
| Full-Schema (B1) | 47,312 | 0.24 | ≈72 | ≈0.21 |
| Static Pruning (B2) | 11,865 | 0.56 | ≈58 | ≈0.09 |
| Simple Retrieval (B3) | 4,082 | 0.78 | ≈81 | ≈0.04 |
| CLI Lazy Discovery (B4) | 480 | 0.94 | ≈88 | ≈0.03 |
| **Tool Attention** | **2,368** | **0.91** | **≈94** | **≈0.03** |

[Source: arxiv-org-html-2604-21816v1.md]

The token columns are *measured* via `tiktoken`. Columns marked † are *projections* derived by combining the measured per-turn token counts with published model-provider pricing, TTFT profiles, and context-length degradation studies. The authors are explicit: they did not run 500 live tasks × 5 baselines against a paid LLM API. Readers should treat the **95% measured token reduction** as the primary empirical contribution and the success/cost numbers as well-motivated extrapolations [Source: arxiv-org-html-2604-21816v1.md].

The ablation establishes which components matter:

- **Lazy loader is the largest single contributor:** removing it drops projected success by 10.3 pp. The summary alone isn't enough to populate parameters correctly.
- **Preconditions add another 3.6 pp.** Deterministic state checks prevent the model from calling tools whose required auth or state is absent.
- **Encoder choice matters more than model capacity:** swapping MiniLM-L6 for MPNet-base added only 0.4 pp; swapping it for TF-IDF cost 8.1 pp. Semantic > lexical.
- **Aggressive thresholds break recall:** θ=0.40 (versus the 0.28 default) cost 6.0 pp.

[Source: arxiv-org-html-2604-21816v1.md]

## Composability with other context-engineering moves

Tool Attention is application-layer middleware that fits cleanly into the `before_model` and `modify_model_request` phases of LangGraph or Microsoft Semantic Kernel. It is orthogonal to and composable with:

- **Anthropic's code-execution pattern.** Code execution shifts the agent from a "reason-call-reason" loop to a single orchestrated script that filters and aggregates tool *outputs* in a sandbox, achieving up to 98.7% token reduction on data-heavy workflows. Tool Attention optimizes tool *definitions*; code execution optimizes tool *outputs*. A combined system applies both ends of the context-engineering stack [Source: arxiv-org-html-2604-21816v1.md].
- **FlashAttention and KV-cache quantization.** These optimize *how* attention computes over existing tokens; Tool Attention reduces *which* tokens are forced into the prompt. Smaller schemas yield proportionally smaller KV caches.
- **Prompt caching.** Phase-1 summaries sit in the stable prefix and earn full cache credit; Phase-2 schemas vary per turn. Empirically this layout yields an 84% cache hit rate across a 30-turn session, vs. 22% for naive full-schema injection [Source: arxiv-org-html-2604-21816v1.md].

## Protocol-level convergence

The IETF MCP-over-MOQT (Media over QUIC Transport) draft proposes native publish-subscribe tracks and edge-cached schema hashing that, once broadly adopted, would obviate parts of the Tools Tax at the transport layer. The IETF Agent Communication Gateway draft proposes a stateful semantic proxy between hosts and tool ecosystems. The paper positions Tool Attention as *evolutionarily complementary*: deploys today on stock MCP, MOQT amortizes redundancy at the transport layer, and intent-based gating with preconditions stays necessary at either layer to shape the model's attention itself [Source: arxiv-org-html-2604-21816v1.md].

## Practical recipe (from §5 of the paper)

- **Self-documenting tool names beat cryptic ones.** `search_customer_orders_by_date_status_and_amount` beats `query_db` by a wide margin on retrieval F1.
- **Query-shaped summaries beat implementer-voice ones.** Write summaries as a user's intent ("Search GitHub issues by label and assignee") rather than the API surface ("Returns IssueList from GET /issues?labels=").
- **Calibrate threshold once per deployment.** Sweep θ ∈ [0.10, 0.50] in 0.02 steps on 100–200 (query, ground-truth-tool) pairs; typical optima sit in [0.22, 0.32].
- **Set top-k conservatively large (k=8–12).** Rely on the threshold for precision; k just hedges against encoder drift.

[Source: arxiv-org-html-2604-21816v1.md]

## Sources

- [raw/arxiv-org-html-2604-21816v1.md](../raw/arxiv-org-html-2604-21816v1.md) — Sadani and Kumar (April 2026), "Tool Attention Is All You Need: Dynamic Tool Gating and Lazy Schema Loading for Eliminating the MCP/Tools Tax in Scalable Agentic Workflows," arXiv:2604.21816v1. Reference implementation at https://github.com/asadani/tool-attention.

## Related

- [Tool Design Patterns](tool-design-patterns.md) — broader tool-layer design: what to expose, how to scope, when to lazy-load.
- [Agent Memory and Context Management](agent-memory-and-context-management.md) — why context utilization >70% degrades reasoning.
- [Claude Code Architecture](claude-code-architecture.md) — Claude Code's progressive-disclosure tool strategy.
- [Practical Best Practices](practical-best-practices.md) — context-engineering principles in production.

## Open Questions

- The 95% token reduction is measured; the 22-pp success lift is projected. A live-agent evaluation on a SWE-bench-like benchmark would close the gap. The paper releases the testbed but doesn't run it on a paid API.
- Adversarial paraphrase attacks where a poisoned description's embedding deliberately matches benign queries are a real threat. The paper recommends pairing with MindGuard's runtime TAE monitor — but no integration is shown.
- Does the hallucination rejection gate compose well with multi-step plans where a tool legitimately needs to be available later in the conversation? The paper measures 2.3% gate fire rate but doesn't report the false-positive rate on legitimate forward-looking requests.
