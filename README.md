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

## Next experiments

1. **Counterfactual recall:** Ask for both the current answer and what it would have been without the correction. Score each against a distinct source.
2. **Wrong-speaker controls:** Keep the text identical but swap its speaker. A system should not earn credit for a correct-looking answer with the wrong attribution.
3. **Equal-budget comparison:** Compare against a plain runner and another memory harness with the same quantization, hardware, input/output allowances, and held-out prompts. Report wrong answers and timeouts alongside successes.

Herald is not a universal recall benchmark, a prompt-injection guarantee, or a pretrained-model modification.
