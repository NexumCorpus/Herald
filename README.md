# Herald

**Keep the source. Carry it through the retry.**

Herald is an experimental memory layer for local language models. It retrieves exact statements and corrections without asking the model to rewrite the conversation into a summary. If a reply hits its output limit, the retry gets the same evidence rather than a shorter prompt that quietly drops the answer.

This repository is a **standalone reference implementation**, not the full local agent. It does not run a model, manage a GPU, or include a bot.

## Why it exists

In a controlled local replay, a 31B model retrieved a correction, ran out of output space, and then retried **without the correction**. Its fallback sounded fluent but confidently said the information had never been provided. The information was not missing from storage. It was missing from the second request.

| Step | What Herald preserves |
| --- | --- |
| Select | The original speaker, message ID, and text |
| Update | The explicit link from an older statement to its correction |
| Separate | The assistant’s interpretation, labeled separately from owner statements |
| Retry | The same evidence packet, with a smaller output allowance |
| Abstain | No verified correction if a source is missing, inconsistent, or ambiguous |

## Quickstart

Requires Node.js 24. No packages, network, model, or GPU needed.

```sh
node demo.mjs
node --test herald.test.mjs
```

The demo supplies synthetic history and a mock completion. The first completion is deliberately capped; the second receives the same exact records. Try changing the correction’s speaker from `user` to `assistant`: the selector should stop treating it as an owner correction.

### Integration points

- `collectProvenance`: validates explicit source references against records and an explicit correction link.
- `selectProvenance`: finds a receipt for narrowly phrased questions about the original statement, the correction, and an inference. It is a lexical selector, not general semantic search.
- `replayProvenance`: hands the same receipt to a caller-provided completion function on retry. The caller supplies the archive and completion adapter; this reference does not persist data.

Pass a bounded receipt into the model, not the entire archive. Treat quotes as data, and validate the final answer separately if exact wording or citations are required. A receipt proves what was supplied, not whether the model used it correctly.

## What we measured on the local prototype

These are observations from the **larger isolated harness**, not claims that the offline demo reproduces model inference. The evaluation used synthetic conversations.

| Experiment | Observed result | Limit |
| --- | --- | --- |
| Same-model retry | The baseline denied an earlier correction; the revised run returned the corrected value and exact wording. | One paired replay; not a latency or general accuracy claim. |
| Long archive | The model recovered an exact correction from **130,525 tokenizer-counted archive tokens** amid 110 later contradictory assistant turns. The harness returned its source separately. | The active model window stayed at **16,384 tokens**. This is archive reach, not a 130K context window. |
| Forced retry | With real tokenizer counts and mocked generation, the first request used 4,903 input tokens plus 520 reserved; the corrected retry used 259 plus 144 and kept the exact source. | Tests the evidence passed on retry, not what a model would say. |
| Statement vs. inference | With source IDs supplied, a real run correctly returned the original, correction, and assistant inference verbatim. A separate no-ID run got the attributions and IDs right but paraphrased the quotes. | Exact wording without supplied IDs remains unproven in that run. |

## Reference model and hardware

- **Language weights:** `gemma-4-31B-it-ARA-heretic.Q2_K.gguf`
- **Vision projector in the local configuration:** `gemma-4-31B-it-ARA-heretic.mmproj-Q8_0.gguf`. The memory trials above were text-only.
- **Runtime:** [llama.cpp](https://github.com/ggml-org/llama.cpp), RTX 5060 Ti with 16 GB VRAM, 16,384 active tokens. The local setup ran the projector on the CPU.
- **Exact source:** [Gemma 4 31B ARA Heretic GGUF at the pinned Hugging Face revision](https://huggingface.co/mradermacher/gemma-4-31B-it-ARA-heretic-GGUF/tree/fc33534ae3f26650903a64105512b7bd42841328). Model access and terms are separate. No weights or third-party runtime code are included here.

## Experimental: correction lineages

A single correction is not the whole history. The lineage prototype answers **original**, **latest linked**, **both**, or **timeline** queries from exact user records. It follows explicit correction links; it does not infer a correction from a newer message or an assistant’s guess.

```sh
node lineage-demo.mjs
node --test
node lineage-bench.mjs
```

```js
import { createLineageIndex } from './lineage.mjs';

// Supply one authorized archive and its explicit correction links.
const index = createLineageIndex(history, ownerMemories);
const receipt = index.lookup({ topic: 'Harbor cabinet handle', intent: 'current' });
// Or: index.recall('What should we use now for the Harbor cabinet handle?')
```

- Each history row has `{ id, role, content }`; IDs are unique, positive, increasing message ordinals. Each correction has `{ corrected: true, originalSource, source }`; both source objects carry `{ messageId, quote }`.
- `verified` means that the selected records, speaker labels, exact text, and supplied links agree. It does not certify that the user's statement is factually true or that an omitted link never existed. `current` means the latest end of that **linked chain**, not the newest message in the archive.
- Missing or altered records, wrong speakers, forks, merges, and duplicate edges invalidate a chain. Ambiguous and unmatched topics produce an abstention, not a nearest-topic answer.
- Timeline lookups abstain instead of silently clipping a chain beyond 64 records (configurable with maxTimelineRecords). This is a record limit, not a token count.
- The index snapshots inputs. Rebuild it when the archive or links change. Lookups use shared topic words, not embeddings or model generation; a renamed topic or unfamiliar phrasing can fail to match. Structured lookup avoids intent-parsing misses but does not do semantic search.
- The offline benchmark is a deterministic synthetic retrieval test, not an evaluation of model output, live integration, or context-window size.

### Same-topic follow-ups

`createRecallSession()` keeps a short-lived reference to the last verified correction chain. After “What did I originally say about the Harbor cabinet handle?”, “And now?” returns the latest linked quote without a model call. Pass every user turn to `session.ask(question, index)`; an unrelated or ambiguous turn clears the reference. Keep a distinct session per conversation. Rebuilding the index invalidates old references.

### Evaluation

- `node lineage-bench.mjs` checks 24 cases across 18,000 synthetic messages and 2,400 explicit links.
- `node lineage-dialogue-bench.mjs` is a development set: 10/13 answerable queries returned the correct exact records. The other three abstained, as did seven unsupported or ambiguous queries.
- `node lineage-heldout.mjs` uses different topics and phrasing: 6/8 answerable queries returned the expected records; two abstained. All four expected declines and all seven multi-turn checks matched expectations.

The dialogue tests score the returned source records, not the readability or factual accuracy of a generated answer. The reference will miss some valid paraphrases and does not infer aliases. A caller can supply an owner-approved mapping such as approvedAliases: [{ phrase: "dock reopening", topic: "North Wharf launch date" }]. Aliases match ordered topic words after normalization and can locate a chain, but never supply a quote or replace conflicting direct evidence.

## Next experiments

1. **Counterfactual recall:** Ask for both the current answer and what it would have been without the correction. Score each against a distinct source.
2. **Wrong-speaker controls:** Keep the text identical but swap its speaker. A system should not earn credit for a correct-looking answer with the wrong attribution.
3. **Equal-budget comparison:** Compare against a plain runner and another memory harness with the same quantization, hardware, input/output allowances, and held-out prompts. Report wrong answers and timeouts alongside successes.

Herald is not a universal recall benchmark, a prompt-injection guarantee, or a pretrained-model modification.
