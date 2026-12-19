# Correction ledger: literal facts are not generated prose

This is a pre-Rattle reference contract for a narrow failure: a believable answer may contradict what the latest message actually changed. Preserve the original message and represent an independently established update separately from the eventual reply.

| Stage | Job | Failure boundary |
| --- | --- | --- |
| Transport | Bind the authenticated conversation and speaker to a single turn. | A user or model must not assign roles or select another thread. |
| Extraction | Propose one explicit update linked to an exact source span. | A matching substring proves provenance, not that the proposal has the right meaning. The caller must prove the field and update semantics before calling the ledger. |
| Reduction | Check thread, source, sequence, predecessor, and exact literal; leave unrelated fields unchanged. | Do not interpret event sequences as chat turns: only a trusted adapter may number accepted ledger events. |
| Projection | Return the supported literal or an explicit request for the missing field. | Do not let a model override the projection. Unknown is not an empty string and is not permission to make up an answer. |
| Conversation | Measure whether the agent advances the dialogue after correction. | Good recall does not qualify emotional judgment or a live Discord deployment. |

The reference uses UTF-16 code-unit offsets because its frozen oracle is JavaScript. The parity fixture includes an astral character, an unchanged field, an out-of-thread update, a real replacement, and a known-to-unknown transition. Rejected events do not advance the sequence. An explicit unknown marker must be independently adjudicated by the caller; automatic semantics are not established here. There is no storage, Discord route, or automatic extraction in this module.

```sh
node --test methodology/correction-ledger.test.mjs methodology/sustained-dialogue.test.mjs
node methodology/correction-ledger-parity.mjs
```

## Dec 19 Ophanim trial

Three independent roles isolated the input/output boundary, prototyped the source-bound reduction, and froze paired holdouts. A CPU-only probe confirmed the correction reached the rendered packet without changes, and a clean but contradictory answer passed the existing text filter. On five synthetic cases, JSON packaging and native chat roles both fabricated details of an unspecified score under the same model/seed; separate genuine venue and date corrections worked in both. That rules out simple relay text loss for these cases, not every role-packing issue. Neither model weights nor quantization were isolated by this comparison.

A constrained exact-quote experiment produced valid JSON and literal in-turn excerpts on 8/8 paired holdouts. It still failed useful follow-through. Both attribution replies initially described the correction instead of answering; a separate renderer gave different advice on those two cases, but failed to preserve all surviving queue IDs and did not tell the caller how to handle a missing date. Structural validity and an exact quote are not proof of a correct reply.

**Disposition:** admit the deterministic reduction and replay as the JS parity target. Withhold the model route and any live Ava expansion. The next human checkpoint requires a useful response to an explicit correction, not another explanation of how important it is to listen.
