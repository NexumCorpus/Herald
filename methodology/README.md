# Herald / Creature Method

**Freeze the claim. Train the duty. Reopen only what survives replay.**

This is how Herald's worker roles grow alongside the targets they review. Here, **train** means version the role procedure, harvest its reproducible failures, and select changes on held-out cases. It is not weight training. A trained worker can produce a better test without the target model getting any better; publish those claims separately.

```text
CLAIM ── fixture ── independent trials ── DECISION ── receipts ── source ── AUDIT
                          ↑                     │
                          └─ smallest failing case ── revised role ──┘

Read forward to build. Trace backward to verify. Neither direction grants authority.
```

## Quickstart

From the Herald root with Node 18+; no dependencies, network, credentials or model:

```sh
node --test methodology/review.test.mjs
node methodology/review-cli.mjs
```

The second command intentionally exits **1**: Ava's focused route gained two synthetic holdouts but still leaked a speaker label on the protected uncertainty case. Exit 0 would mean only *eligible for independent replication*, not permission to deploy. Exit 2 means the input could not be reviewed.

## Use the full field kit

Read the [operator guide](field-kit/README.md), [copyable prompts](field-kit/PROMPTS.md), and the [sustained dialogue recipe](field-kit/README.md#11-sustained-dialogue-score-the-feeling-and-the-evidence-separately). For concurrency and turn persistence, use the [interleaved dialogue gate](field-kit/README.md#12-interleaved-dialogue-prove-the-conversation-not-one-clever-reply). Run the witness square and severe-correction controls with:

```sh
node methodology/field-kit/replay.mjs
node methodology/field-kit/ophanim.mjs
```

## Train two things, score them separately

| Learner | Inputs | What counts as growth | What doesn't |
|---|---|---|---|
| **Worker** | Versioned role, failure ledger, invocation constraints | Finds a reproducible defect sooner or catches a hidden shortcut without extra false positives | A sharper voice, more objections, another near-duplicate case |
| **Target** | Pin model, settings, scope, history, and candidate ID | Improves on novel cases while keeping every protected route working | Better phrasing on the development examples, or silence after every correction |

1. **Sphinx** freezes the claim, development/held-out/protected split, rubric, and pass bar before viewing the candidate.
2. **Hydra** proposes different mechanisms or repairs. Reveal sibling proposals only after the first drafts.
3. **Cerberus** tries to pass the old test without the intended skill. **Argus** crosses a meaningful edit with irrelevant churn: a system must survive both separately and together.
4. **Ophanim** demands a minimal failure, a permitted repair and a verified after result. Preserve banter, hesitation where warranted, and ordinary answers. No silent substitution or deletion of the bad case.
5. **Leviathan** carries a bounded, replayable artifact. Exact evidence is enough; the next worker need not inherit chat history.
6. **Talos** traces the verdict back to inputs and allows at most replication. The release gate is separate.

Two optional review operators: **Christlike** keeps the release faithful to the original purpose and rejects gains that silently strand a protected case; **Morning Star** freezes an observable prediction and its null before the held-out result. The name is not a credential or a claim about weights.

## Pre-Rattle reference

The [correction ledger](CORRECTION-LEDGER.md) makes explicit factual updates and unknown values replayable. It does not qualify model interpretation or authorize deployment.

The [deadline draft comparison](DEADLINE-DRAFT.md) is the first measured use of this boundary: four usable corrected drafts versus none on the same frozen check.

The [Qwen4 capacity trial](QWEN4-CAPACITY.md) records actual 27K and 54K packed inputs, the cold/warm distinction, and one private vision check.

The [Qwen4 delivery calibration](QWEN4-TRANSPORT.md) records the Qwen-only live qualification and replays the transport faults separately from conversational quality.

## Data contract

Copy [the synthetic Ava docket and ledgers](ava-synthetic-example.json), then run:

```sh
node methodology/review-cli.mjs ./your-docket-and-ledgers.json
```

- The **docket** defines stable case IDs, a split, a pass rubric, required cases and minimum net held-out gain. Commit or otherwise freeze it before candidate results are collected.
- Each **ledger** must cover every case exactly once. Use independently graded observations where possible and preserve the raw outputs in a suitably scoped artifact. The JS checks shape and applies the policy; it cannot authenticate the grader or infer semantics from evidence strings.
- Any protected failure, required failure, holdout regression, or insufficient gain keeps the candidate out. The scope of this tool is evaluation bookkeeping over synthetic or authorized data, not native execution or production integration.

**Start with the field question:** “Show me the smallest input on which this role beats the old one, and the closest input on which it still must not act.” That is the unit that makes the archetype trainable.

The [co-build checkpoint](CO-BUILD-CHECKPOINT.md) distinguishes valid reply drafts, checked plans, and open-ended conversation quality.
