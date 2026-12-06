---
title: "Agent Memory Benchmarks and Compression — ICLR 2026"
type: wiki
tags: [memory, benchmarks, kv-cache, compression, mem1, beam, lightmem, turboquant, memoryagentbench, iclr-2026]
sources:
  - raw/mem0ai-2047700288321331551.md
source_count: 1
status: draft
last_compiled: 2026-04-26
---

# Agent Memory Benchmarks and Compression — ICLR 2026

By April 2026, the field had largely converged on the view that million-token context windows are not a substitute for memory. ICLR 2026 (Rio de Janeiro) hosted a dedicated *MemAgents* workshop and surfaced five papers on memory for long-running agents. Mem0 summarized the state of the field as **three separable problems**: cheaper storage of what you already have (compression); better benchmarks for what you actually lose at scale; and learned compression of memory during reasoning. The headline finding across the benchmarks: every frontier model tested degrades as incremental multi-turn interactions accumulate [Source: mem0ai-2047700288321331551.md].

## TurboQuant — 5x KV cache compression at zero quality loss

**Paper:** Zandieh, Daliri, Hadian, Mirrokni (Google Research + Google DeepMind + NYU). "TurboQuant: Online Vector Quantization with Near-optimal Distortion Rate." arXiv:2504.19874.

**Result:** A single random rotation followed by per-coordinate scalar quantization gets near the information-theoretic lower bound for both MSE and inner-product distortion. No tuning, no per-dataset calibration, works online. At 3.5 bits per channel, TurboQuant hits absolute quality neutrality on KV cache compression. At 2.5 bits, degradation is marginal. On needle-in-haystack with Llama-3.1-8B at 4× compression, recall stays at 0.997 — identical to the full-precision baseline [Source: mem0ai-2047700288321331551.md].

**Speed:** On 1536-dim OpenAI embeddings, quantization runs in **0.0013 seconds**, versus 239.75 seconds for Product Quantization and 2267.59 seconds for RabitQ — **six orders of magnitude faster than the strongest prior method** [Source: mem0ai-2047700288321331551.md].

**Theoretical bound from the paper:** D_mse ≤ (√3π/2) · (1/4^b) for any bit-width b ≥ 0. Every bit added cuts distortion by 4×, and the constant gap to the theoretical floor is 2.7 [Source: mem0ai-2047700288321331551.md].

**Why it matters:** Agent memory is bounded by KV-cache cost, not model size. A 5× cache cut with zero quality loss means you can 5× the context window of a deployed agent for free. No retraining. No data collection. Just a rotation [Source: mem0ai-2047700288321331551.md].

## BEAM — long-context windows ≠ long-term memory

**Paper:** Tavakoli, Salemi, Ye, Abdalla, Zamani, Mitchell (University of Alberta + UMass Amherst). "Beyond a Million Tokens: Benchmarking and Enhancing Long-Term Memory in LLMs." arXiv:2510.27246.

**Result:** A new benchmark of 100 long-form conversations ranging from 100K up to 10M tokens, with 2,000 probing questions validated by human annotators. Three methods are tested: long-context LLMs (full conversation in window), RAG over BGE-embedded turn pairs, and **LIGHT** — the authors' framework with three concurrent memory systems (long-term episodic for retrieved past dialogue, short-term working memory for the active turn window, scratchpad for salient facts).

The 10 memory abilities tested:

1. Abstention (withhold when evidence missing)
2. **Contradiction Resolution** (new in BEAM)
3. **Event Ordering** (new)
4. Information Extraction
5. Information Update
6. **Instruction Following over long context** (new)
7. Multi-hop Reasoning
8. Preference Following
9. Summarization
10. Temporal Reasoning

**Headline finding:** Even LLMs with 1M-token context windows, with or without retrieval augmentation, struggle as dialogues lengthen. LIGHT improves over the strongest baseline by 3.5%–12.69% on average, with the biggest gains in summarization (+160.6%), preference following (+76.5%), information extraction (+56.7%), and temporal reasoning (+56.3%). The paper is direct evidence that a **memory layer must live outside the model**, not merely inside a longer window [Source: mem0ai-2047700288321331551.md].

## MEM1 — RL-trained agents that rewrite their own memory

**Paper:** Zhou, Qu, Wu, Kim, Prakash, Rus, Zhao, Low, Liang (SMART + NUS + MIT + Yonsei). "MEM1: Learning to Synergize Memory and Reasoning for Efficient Long-Horizon Agents." arXiv:2506.15841.

**Argument:** Memory and reasoning should not be separate. Most agents append every past turn to context and let the model figure out what to attend to. MEM1 trains the agent end-to-end with reinforcement learning to maintain a compact shared internal state that supports memory consolidation and reasoning at the same time. The agent rewrites its own memory every turn, discarding what is irrelevant and promoting what matters [Source: mem0ai-2047700288321331551.md].

**Numbers:** On 16-objective multi-hop QA, **MEM1-7B reaches 3.5× the accuracy of Qwen2.5-14B-Instruct at 3.7× less memory**. Tested on internal retrieval QA, open-domain web QA, and multi-turn web shopping. The agent generalizes beyond its training horizon [Source: mem0ai-2047700288321331551.md].

**Why it matters:** The paper frames memory as a *learned behavior trained jointly with reasoning*, rather than a separate retrieval subsystem. This is the strongest evidence yet for the position that memory operations belong inside the agent's policy, not bolted on as a side service.

## LightMem — token-level compression of memory operations

**Paper:** Fang, Deng, Xu, Jiang, Tang, Xu, Deng, Yao, Wang, Qiao, Chen, Zhang (Zhejiang University). "LightMem: Lightweight and Efficient Memory-Augmented Generation." arXiv:2510.18866.

**Observation:** Memory retrieval in agent loops is mostly wasted tokens. Most of what comes back from a vector store roundtrip is never consulted by the model.

**Result:** LightMem compresses memory operations at the token level, reducing memory tokens by **up to 38×** and runtime by **up to 12.4×**, with flat or better generation quality on long-conversation benchmarks. Efficiency scales with context length: the longer the session, the larger the gap versus a full-retrieval baseline [Source: mem0ai-2047700288321331551.md].

**Why it matters:** The paper treats memory latency as a measurable cost that scales with session length, rather than treating retrieval as a single one-shot operation. This is the efficiency complement to MEM1's quality argument.

## MemoryAgentBench — every frontier model degrades

**Paper:** Hu, Wang, McAuley (UCSD). "Evaluating Memory in LLM Agents via Incremental Multi-Turn Interactions." arXiv:2507.05257.

**Setup:** Information is supplied in chunks across the session. The agent is then evaluated on whether it can retrieve, combine, or act on facts introduced earlier. The benchmark covers four competencies: accurate retrieval, test-time learning, long-range understanding, and selective forgetting.

**Tested:** Proprietary (GPT-4o, Claude-3.7-Sonnet, Gemini-2.0-Flash) and open-source models.

**Headline finding:** **No tested model handles incremental memory well across all four competencies.** Performance degrades as session length grows. This is the across-the-frontier validation of the position that memory cannot be substituted by raw context length [Source: mem0ai-2047700288321331551.md].

## The mem0 takeaway

Three separable problems:

1. **Cheaper storage** of what you already have — TurboQuant, LightMem.
2. **Better benchmarks** for what you actually lose at scale — BEAM, MemoryAgentBench.
3. **Learned compression** of memory during reasoning — MEM1.

If you are building an agent that runs longer than a single request, all three matter [Source: mem0ai-2047700288321331551.md].

## Connection to harness engineering

These benchmarks reinforce a structural point made elsewhere in this wiki: **memory is the harness**. Sarah Wooders' formulation ("memory isn't a plugin, it's the harness") gets empirical backing here. Long-context windows alone don't solve any of the four MemoryAgentBench competencies. Filesystem-based memory (Anthropic's Managed Agents) and learned-compression policies (MEM1) are the two architectural moves that actually move the needle.

The other implication: *evaluation* is the binding constraint on the field. BEAM and MemoryAgentBench are the first benchmarks to make incremental-memory degradation legible. Until 2026, "long-context performance" was usually measured with single-shot needle-in-a-haystack tests, which BEAM/MemoryAgentBench show *do not* predict multi-turn memory behavior.

## Sources

- [raw/mem0ai-2047700288321331551.md](../raw/mem0ai-2047700288321331551.md) — Mem0's "ICLR 2026 Highlights: AI Agent Memory" (April 24, 2026), summarizing five papers from the conference's MemAgents workshop.

## Related

- [Agent Memory and Context Management](agent-memory-and-context-management.md) — broader memory architectures, cognitive-science taxonomy, files-as-memory pattern.
- [Managed Agents and the Meta-Harness Pattern](managed-agents-meta-harness.md) — Anthropic's filesystem-based memory and the brain/hands/session decoupling.
- [Tool Attention and the MCP Tools Tax](tool-attention-mcp-tax.md) — context utilization above 70% as a reasoning-quality cliff (also reported by these papers).
- [Long-Running Agent Harnesses](long-running-agent-harnesses.md) — durable state across sessions.

## Open Questions

- TurboQuant claims zero observable quality loss at 4× compression on Llama-3.1-8B. Does the result hold on frontier models (Opus 4.6, GPT-5.2) where the activation distributions may differ? The paper doesn't test on closed-weight models for obvious reasons.
- MEM1 is a 7B model trained end-to-end. Can the policy of "rewrite memory every turn" be transferred to frontier closed-weight models without retraining (e.g., via prompted memory-rewriting)? The paper doesn't test the transfer.
- BEAM's three new abilities (Contradiction Resolution, Event Ordering, Instruction Following over long context) are the ones where 1M-token windows degrade hardest. Are these the failure modes that show up most in production long-running agents (Claude Plays Pokémon, Devin), or is the production failure mode different?
