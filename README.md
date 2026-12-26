# Herald

**Keep the source. Carry it through the retry.**

Herald is an experimental memory layer for local language models. It retrieves exact statements and corrections without asking the model to rewrite the conversation into a summary. If a reply hits its output limit, the retry gets the same evidence rather than a shorter prompt that quietly drops the answer.

This repository is a **standalone reference implementation**, not the full local agent. It does not run a model, manage a GPU, or include a bot.

## Quickstart

With Node.js 24, run these commands from the repository root. No packages, network, model, or GPU needed.

```sh
node demo.mjs
node --test herald.test.mjs
```

The owner switches a cabinet handle from walnut to maple. The demo checks two things using synthetic history and a mock completion.

1. After a capped reply, the mock adapter deletes the receipt from its copy of the request. The retry must arrive with the identical prompt, including correction #2, and a smaller output budget.
2. Change only the speaker of message #2 to the assistant. Herald must abstain without calling the adapter.

Both checks run automatically. They test what reaches the adapter. They cannot establish what it forwards or how a model answers.

## What changed in this revision

Herald now resolves the topic separately from the version being requested, walks explicit owner correction chains, and can return the original, current linked version, both endpoints, or the full timeline. Short same-topic follow-ups such as “And now?” reuse a verified chain instead of guessing what the pronoun refers to. The model-free path returns exact stored wording and source IDs.

Topic resolution tries exact shared wording and caller-approved aliases first. A fallback recognizes bounded English question frames and a small set of routing equivalences, such as `pickup` and `collection`. It still requires all remaining qualifiers, a shared literal anchor, and one valid chain. `{ semantic: false }` disables the fallback; `conceptGroups` adds explicitly chosen, archive-local equivalences. No embeddings, API keys, model weights, or network access are needed.

### Ask rather than guess

`index.suggestRecall(question)` can return up to three candidate labels when automatic recall is uncertain. It does not return quotes in that state. Show the labels and a “none of these” option to the owner. Only after an explicit owner choice, call `index.confirmRecall(ticket, choiceId)`. Cancel the ticket when the conversation moves on. Tickets are single-use, scoped to the creating index, not durable, and not authentication. Callers must isolate and authorize the archive and owner session. A suggestion can be wrong; never call confirmation on behalf of the owner.

### Reproduce the comparison

```sh
node --test
node evaluate.mjs
node herald-weight-experiment.mjs
```

| Evaluation | Lexical only | Revised automatic recall | Limits |
| --- | ---: | ---: | --- |
| First diagnostic, tuned after the initial run | 3/9 exact | 9/9 exact | Development set |
| Second diagnostic, initially a tie before added frames | 4/10 exact | 10/10 exact | Used for development after the first blind run |
| Third agent-authored set, not used for tuning | 2/10 exact | 3/10 exact | Both abstained on all 10 negatives; no wrong verified answers |
| Optional clarification on the third set | — | 2 of 7 unresolved positives included the right choice | Also offered options for 6 negatives. This is not automatic recall. |

The weight experiment fitted a small CPU ranking model, not Gemma. On its synthetic held-out topics, learned and equal weights tied: both got 36/36 answerable items and abstained on all 16 negatives, while raw lexical features got 12/36. A shuffled-label control answered none. The templates and equivalences were shared across those splits, so this supports the feature design more than the learned weights. Nothing from that experiment runs in the default harness.

## Weight-space research

The [optional weight-space experiments](experiments/weight-space/) report real held-out benchmarks and direct checkpoint edits. They are not used by the default harness.

## Why it exists

In a controlled local replay, a 31B model retrieved a correction, ran out of output space, and then retried **without the correction**. Its fallback sounded fluent but confidently said the information had never been provided. The information was not missing from storage. It was missing from the second request.

| Step | What Herald preserves |
| --- | --- |
| Select | The original speaker, message ID, and text |
| Update | The explicit link from an older statement to its correction |
| Separate | The assistant’s interpretation, labeled separately from owner statements |
| Retry | The same evidence packet, with a smaller output allowance |
| Abstain | No verified correction if a source is missing, inconsistent, or ambiguous |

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

## Integration: correction lineages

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

## Optional stability audit

[countercheck](countercheck.mjs) compares reversible model states without granting them source authority. Its paraphrase-only symmetry rule removes input-order flips. See the [GPU evaluation and limits](experiments/weight-space/README.md#countercheck-the-model-is-a-witness-not-the-judge).


## Skip work only when it cannot change the answer

Two optional paths share one rule: before skipping a check, identify what
could still change the result.

- [Certified paraphrase](certified-paraphrase.mjs) bounds the unseen reverse
  score. When that score cannot change the decision, Herald does not ask for
  it. A new 12,288-pair QQP panel replayed with 1,393 fewer model forwards and
  zero differences versus full two-pass decisions.
- [Scoped recall](scoped-recall.mjs) caches exact receipts against the topic
  revision that made them valid. A new correction invalidates that topic,
  even when the old quote still exists. On 10,000 synthetic queries against
  the actual source verifier, scoped invalidation used **3,452 verifications
  versus 9,693** for whole-cache invalidation, with **zero stale answers**.
  Caching only the source quote served 8,394 stale answers in that churn test.

The scoped cache must receive complete topic snapshots for one already
authorized owner. It is not a natural-language router, a change-stream
reader, or a stand-in for source authorization. Invalidate on a source gap
before serving recall. Counts are not wall-clock timings. Run the memory
stress test with node scoped-recall-bench.mjs. Both paths are opt-in.


## A proof with a known boundary

[relation-proof.mjs](relation-proof.mjs) is a standalone deterministic engine
for explicitly delimited directed facts. It is not a natural-language router.
It uses a finite exact hop count, typed direction, and unique next edges.
Unsupported clauses, conflicting destinations on the requested path, and
missing edges withhold the current answer.

A saved certificate includes both positive and negative dependencies:
**this edge exists, and this source has no competing successor in the
queried direction**. After an edit, the engine reparses the whole current
snapshot. It rebinds each usable leaf to the current source span, then
reuses a compound path segment only when both of its constituent proofs
remain valid. When the query changes it computes a new certificate. An
independent verifier checks the final proof against the current snapshot.
The caller cannot supply a previously trusted proof by writing JSON.

This is a deliberately narrow result, not a general rule for shortest paths,
unique paths in arbitrary graphs, open-ended reachability, chat-memory
freshness, actor provenance, or authorization. It must not be applied outside
the stated finite functional-walk contract.

On 128 synthetic trillion-hop-scale graph families and 1,024 snapshot edits:

- 384 preserved the answer with all needed old proof nodes reusable.
- 128 changed the answer and reused only eligible segments.
- 128 changed the query and required a fresh proof.
- 384 produced no warranted current answer.
- No discrepancy against cold recomputation or the independently implemented
  cycle-skipping oracle, and no stale source spans passed verification.

On the 640 resolved edits, there were 117,847 new proof nodes built with a
prevalidated starting checkpoint versus 441,275 built cold. These counts
exclude parsing, witness validation, scanning and copying reused nodes;
they are not a wall-clock speedup or an AI benchmark. This is a pure
developer API; the example creates no background process.

    node --test
    node relation-boundary-bench.mjs

In an already enabled local Ava relation session, !relation-diff takes two
complete !relation commands separated by a line containing only --- after ---.
Ordinary chat and Discord are not routed through that optional command.


## Conversational acuity in weight space

The [acuity checkpoint](experiments/conversational-acuity/) tests whether a
local weight edit separates speaker changes from paraphrases and transfers to
multi-turn conversation. All 36 short decisions were tied. The shuffled control
outperformed the fitted edit on the small dialogue pilot. Fixtures, native
choice logits, and a metric verifier are included. No weights ship with Herald.

## Check the destination when a quote is released

[recall-handoff.mjs](recall-handoff.mjs) wraps the existing lineage matcher
with a one-conversation, in-memory gate. Preparing a recall returns an opaque
ticket, not a quote. The final synchronous consumer rechecks the exact question
and source scope. If a complete snapshot arrived while drafting, it resolves
the question again and requires the same exact intent and source records.
The old quote can remain byte-for-byte intact and still be withheld: a second
matching topic can have appeared. A new turn, including a creative pivot or
identical repeated question, retires the previous ticket. After a source gap,
the caller must supply an independently verified complete reset; prior tickets
cannot revive.

Leviathan exercised 192 synthetic transitions across 24 lexical families:
96 released the expected record and 96 withheld it. Related corrections,
same-word competing lineages, role changes, and unrelated edits are distinct.
This is a guard for the declared matcher over caller-supplied snapshots, not
open-world completeness, identity verification, network-send atomicity,
or a deployment. Use one instance per authorized conversation, call
`prepare` on every turn, and use `commit` immediately at the no-await rendering
boundary. The caller must detect actual source gaps and never pass partial
histories as complete. Unrelated creative text remains outside the recall
ticket and can continue normally.

Run `node --test recall-handoff.test.mjs`. For model experiments,
[shared history examples](experiments/conversational-acuity/shared-history-cases.mjs)
now define the fixed-history arm separately from autonomous conversation.
Score the same externally supplied history across base/edit/sham before
attributing an effect to weights. Then test each model’s own rolling history
as a separate end-to-end measure. The public 24-family examples demonstrate
the design and are not a sealed test set or native result.

## How Herald is built

[Creature Method](methodology/) turns worker failures into held-out trials. Run the review gate, inspect an Ava candidate that was deliberately withheld, and adapt the docket for your own agent. The methodology separates worker training, model evaluation, and deployment authority.

## Leviathan: portable replay for agents

[Leviathan](leviathan/) packages the recall handoff, counterworlds, evidence
catalog, and weight-space review as offline JSON programs and receipts.
Another agent can reproduce the checkpoint with `node leviathan/cli.mjs verify`.
The first checkpoint checked 5,896 operations over 568 synthetic histories
without model calls. It also replays the documented rejection of the Ava
weight edit; no weights are changed by the protocol.

## Wayfinder: tie the next move to evidence

[The Wayfinder experiments](experiments/wayfinder/) compare evidence cards
under native Gemma and demonstrate a deterministic output handoff for a
declared wheel model. No changes to Ava’s weights or deployment are implied.

## Can Ava recover instead of having the tool answer for her?

[Recovery](experiments/recovery/) tests model-written revisions under equal
retry budgets. Typed validators report a violation without supplying a new
move. In the constructive room pilot, exact feedback repaired four of
five initially wrong drafts; an ordinary retry repaired none. Redundant
independent proposals can still be useful, so the optional repair controller
never commits an unverified result. Ava’s weights and live deployment are
unchanged.

## Room evidence: keeping the turn that settles the question

A rolling transcript can drop a decisive old turn while keeping newer chatter
about it. [Room evidence](./room-evidence.mjs) keeps same-room message IDs
pinned by the application and fills the remaining budget from the recent tail.
It returns the originals in chronological order, with speaker metadata
separate from literal text. Missing IDs are reported, not guessed; another
room cannot satisfy a pin. The application must supply trusted room and
message identities. The selector does not decide whether a speaker is right,
discover reply anchors from prose, grant permissions, or send messages.

```sh
node --test room-evidence.test.mjs
node room-evidence-bench.mjs
```

In six constructed cases where the decisive turn is outside the six-record
tail, the tail retains it in 0/6 cases and the pinned version in 6/6, with
no cross-room canary returned. This is a deterministic evidence-availability
test, not a claim about model accuracy.

A separate offline replay used the same local Gemma 31B build, prompt
wrapper, and 115-token generation cap for both sides. Each of six pairs used
the same synthetic room transcript and question; one side kept only the six
latest records, the other retained the explicitly identified old record and
five recent ones. We alternated order across cases. Scoring required the
requested value to appear accurately in the answer.

| Requested old detail | Tail only | Explicit anchor |
| --- | --- | --- |
| Microscope tray | Miss | Cobalt tray |
| Spool label | Miss | Wren |
| Photograph destination | Miss | Packet seven |
| Archive access | Miss | Zola, Tuesday after noon |
| Spare gauge location | Miss | Beneath the green mat |
| Emergency exit | Miss | East stair |

This was 0/6 versus 6/6 on six deliberately cut-off references with
caller-supplied IDs. It does not measure anchor discovery, live relay
behavior, broad accuracy, or conversational quality. Separate multiplayer
replays still exposed mistakes even when the evidence was present: the
model sometimes treated a confident agent claim as confirmation or
attributed one speaker's suggestion to another. No weight changes.

## First-person recall: identity comes from the adapter

Two room participants can have the same display name and ask the exact
same question. [Speaker recall](./room-speaker-recall.mjs) builds a receipt
from the current authenticated author ID and same-room source records,
rather than trying to infer who “I” is from text. A rename does not sever
authorship. Another person quoting or paraphrasing the speaker is not an
utterance by that speaker. The function returns the exact stored text
without normalization; normalization is only used for topic matching.

```js
import {collectSpeakerRecall} from './room-speaker-recall.mjs';

const evidence = collectSpeakerRecall(records, {
  room: event.roomId,                       // from a trusted adapter
  currentAuthorId: event.authorId,           // never from message text
  currentSpeaker: event.displayName,         // display only; may collide
  topic: 'canopy',                           // explicit recall topic
  window: 'first',                            // oldest matching records, or 'last'
  limit: 4,
});
```

Pass the bounded receipt as data, not instructions. Only submit complete
source records for verbatim recall; a clipped excerpt is not the original.
The selector returns literal topic
matches from the supplied history, not semantic equivalents; the caller still
chooses the recall topic. An empty result says there is no eligible source in
the supplied scope, not that the speaker never said it. Chronological
matches are candidates, not adjudicated truth or a replacement for correction
lineage. This is a portable component, not a live service or a Discord deployment.

For an explicit verbatim request, prefer
`resolveVerbatimRoomRecall(records, options)` over giving that receipt to a
model to rewrite. It returns one exact source, `missing`, or `ambiguous`.
Use `selection: 'original'` or `'latest'` only if the request specifies that
position; the default `'only'` never picks between multiple matches. Format
the returned text as a literal quote using your application's normal
escaping and mention restrictions. An ambiguous or missing result does not
authorize substituting another source.

In five held-out offline cases, the deterministic route returned the exact
eligible source or the correct absence in 5/5 with no model calls. Passing
the selected receipt into the model was not enough: in the duplicate-name
case it merged the speakers' words, and in the missing-author case it
borrowed another person's quote. The direct route avoids that generation
step; it does not improve ordinary open-ended replies.

## Private creation workshop

[Workshop](./workshop.mjs) is a local, bounded text workspace for an agent.
The agent decides what to make, read, revise, or close; the host supplies
the directory, budget, and application-specific access. The library stores
literal text documents, not executable instructions. It exposes no shell,
network, messaging, or arbitrary path tool.

```js
import {openWorkshop} from './workshop.mjs';

const workshop = await openWorkshop(hostSelectedAbsoluteDirectory);
const made = await workshop.act({op: 'create', key: 'rough-draft', text: draft});
if (made.ok) {
  const observed = await workshop.act({op: 'read', key: made.key});
  // A revision is accepted only if it still matches the stored version.
  await workshop.act({
    op: 'edit', key: observed.key, expectedRevision: observed.revision, text: revision,
  });
}
```

Operations: list metadata, read a saved document, create, edit with a revision
check, restore the previous revision, or finish this session. The host can
show the last receipt and remaining credits as operational state; neither is
a claim about subjective experience. An accepted write is reported after a
synced temporary file replaces the stored snapshot. Edits are bounded and a
contending writer may need to retry after a `busy` or a `conflict` receipt.
Restore increments the revision and swaps the two retained values. There is
no unbounded history. Opening a new capability resets its session credits;
it does not erase saved documents.

The host must use a dedicated directory with suitable filesystem permissions
and expose it only to the intended principal. The directory is not encrypted.
The tool does not implement a privacy policy or protect against a hostile
process that has direct write access to the directory. Reopen rejects
malformed stores instead of replacing them. A crash can leave a lock: the
operator must establish that there is no active writer before recovery.
Normal restart is tested; sudden power-loss durability is not claimed.

```sh
node --test workshop-persistence.test.mjs workshop-boundary.test.mjs
```

Workshop and room-evidence are separate surfaces. A public chat adapter does
not gain access to a private workspace merely because it knows the author's
name or ID. Speak in a distinctive voice if the model chooses to; verify
writes and exact quotes with the workspace and evidence APIs, not that voice.

### What is portable, and what was only a rehearsal

| Capability | Status |
| --- | --- |
| Room evidence and author-bound verbatim recall | Library components, with same-room/stable-ID checks and separate deterministic and native evidence above |
| Personal working storage and reversible creation | Local text workshop; host-granted capabilities, bounded receipts, no external route |
| Observable operational state | The workshop reports receipts and remaining run credits; prior small native probes did not establish a general planning gain from exposing a state snapshot |
| Voice and improvisation | Offline comparisons only; no default voice rewrite or weight change is part of this release |
| Service integration | No Discord onboarding, bot account information, connection credentials, private transcripts, or remote execution included |

### Three offline workshop trials

1. **Persistence:** seven deterministic tests checked actual subprocess
   restart, 24 repeated reopen cycles, revision conflicts, restore,
   overlapping writers, malformed JSON, and invalid UTF-8. Invalid UTF-8
   is rejected rather than being silently replaced and rewritten.
2. **Creation:** the same local Gemma 31B model worked on two synthetic
   creative seeds through the real workshop. With a strict command adapter,
   1 of 20 model turns reached the workshop successfully. A second run with
   a parser accepting a small number of harmless delimiter variations had
   10 accepted actions in 17 turns: three stores, three listings, one read,
   and three finishes. Both original documents were listed after reopening
   with fresh model contexts; one was read, and neither was revised. The
   model produced text artifacts, not audio. This is a two-seed diagnostic,
   not a general estimate or proof that parser changes alone caused a gain.
3. **Boundaries:** seven deterministic tests checked invalid requests,
   separate directories, inert literal text, quotas, and competing writers.
   The workshop has no execution or communications method. Native testing
   did not establish reliable action formatting or autonomous revision.

### Carry an original decision into the next session

[Project continuity](./project-continuity.mjs) composes with the workshop.
A draft and its original rationale are stored together. After reopening,
an agent can list projects and read its own work without replaying the
conversation. A host can present a critique tied to an actual revision and
a literal excerpt of the draft. The agent proposes a revision, a reasoned
decision to keep it, or a decision to defer; the adapter persists the
choice, exact reviewed excerpt and objection, and original rationale.
The host verifies reviewer identity and permission to receive the excerpt
outside this adapter. An objection is evidence to consider, not a command.

A stale review, an excerpt that does not occur, or a claimed revision that
leaves the draft unchanged receives no success receipt. The returned revision
is the stored project record revision: keeping a draft changes the decision
record, not the artifact text. This is not automatic proof that the model's
rationale is factually sound, and it neither generates a critique nor
decides how to respond.

```sh
node --test project-continuity.test.mjs
```

#### Cold-start continuity rehearsal

The local model chose a laundromat lost-and-found sign and recorded why it
wanted a small story rather than a utilitarian direction. A separate critic
read the saved artifact and identified a specific misleading implication.
Without an inventory, a cold model process did not produce any accepted
reentry action in seven turns. In the follow-up cold process, the host
supplied only the genuine project index (key, revision, and metadata),
not the draft, rationale, or old conversation. The model chose to read
the stored record. The bridge rejected a combined command; the model
then retried a single edit and finished. A fresh bridge verified
revision 2 and the stored reason. The criticism was not a prewritten reply.

This was one synthetic project, run end to end against the real local
workshop. It demonstrates a recovery path with an inventory, not a general
autonomous-continuity rate. The project adapter has separate deterministic
tests for original rationale, stale critique, unchanged edits, explicit
keep/defer, and separate private/public capabilities. No service deployment
or access to public-room messages was part of the trial.

### An explicit handoff, not shared memory

[Project room handoff](./project-room-handoff.mjs) gives the host two
different capabilities. The owner capability can publish an explicitly
approved **literal excerpt** of an exact private draft revision into a
separate sharing workshop, or withdraw that room's copy. The room capability
has only a lookup by share alias, and returns just the approved text. It
cannot see the source project key, title, reasoning, private turn memory,
other-room copies, or the owner functions. Publish returns a storage receipt;
nothing sends a message. The recipient adapter must still escape/disable
mentions and preserve literal content when rendering it.

The host must decide which room and audience the copy is for and validate
the approval before using the owner capability. The API does not turn a
request inside model output into approval. A share is a pinned copy, not a
live projection; editing the source does not widen what was shared.
Withdrawal stops future lookups by this capability; it cannot take back
text already viewed or physically erase retained history.

```sh
node --test project-room-handoff.test.mjs
```

#### Follow-up: actual adapter, two fresh projects

A second native round used the continuity adapter for the real writes and
review decisions, not just for a replay. One project never got past invalid
tool calls; the other browsed the shelf, read its prior work after a fresh
model process started, and persisted a revision. That second result passed
mechanically but changed the purpose of the piece: the original invited
participation, and the revision described a scene instead. A persisted
revision is therefore not evidence that the model preserved the reason for
doing the work.

The same run exposed an interface bug: writes returned a storage-prefixed
key while reads used the logical project key. The model reused the receipt
key and created an unintended second project. Write receipts now use exactly
the same logical key as list and read, with a round-trip regression test.
The fix was verified deterministically; the native round above ran before
that fix.

### Make a purpose change explicit

Before a decision, `reviewFrame(review)` returns the original purpose, the
currently authorized purpose, the real draft, the revision-bound criticism,
and the available choices. It does not recommend keeping or revising. An
ordinary edit retains both purposes. Declaring a new active purpose requires
a distinct host grant for the exact project key, current revision, review
ID, and proposed purpose text. A critic's prose is not that grant. Later
reviews retain the original purpose separately even after a change.

This makes deliberate goal changes auditable; it does not prove that a new
draft actually serves the declared purpose. The host should keep the
purpose-grant argument out of model-controlled tool input. Tests cover
ungrounded reviews, denied scope changes, deliberate authorized changes,
and recovery from the persisted record.

#### Decision-quality rerun

With both arms seeing the original brief and source, an ordinary prompt
and a compact decision frame each passed two of three synthetic contrast
cases. A second matched set examining the actual change in function tied
two of two. In a separate decision-only rerun with the exact snowfall
draft, original rationale, and critic, both arms kept the invitation that
the earlier tool-loop revision had removed. This was not a replay of the
whole tool transcript, and neither intervention beat its matched baseline.
Keep the auditable state and authorization boundary; do not infer a model
judgment improvement from these small trials.

A subsequent full cold tool-loop rerun reproduced the original regression:
the baseline read revision 1 and committed a revision that removed the
invitation to participate. Restoring the original creation brief led the
model to propose wording that retained the invitation, but it did not open
the reviewed record in that arm. Its edits were therefore denied, and the
stored invitation survived unchanged. This is an example of a working
precondition, not proof of a more capable model or a successful revision.
