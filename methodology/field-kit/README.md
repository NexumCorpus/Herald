# Herald field guide: agent review that can be replayed

**Operator guide · v1.4 · Status: runnable starter, not a deployment system**

Use this workflow to check a tempting improvement before granting it more authority. It works with a Dot, Codex, Claude, Claude Code, or a single chat. The host owns the input and the decision; roles do not grant permissions. Nothing in this kit contacts a service, changes model weights, or deploys Ava.

## 1. Quickstart

1. Unzip the starter and open its folder. Read `PROMPTS.md`.
2. Give your agent `fixture.json` plus the Coordinator prompt. Start in a fresh conversation: the kit needs no private history.
3. From the folder, run `node replay.mjs` (Node 18+; no dependencies). Expect eight replay cases and both symbolic checks to pass. If you have no terminal, run the hand audit in §6. Call it a hand audit, not execution.
4. Run `node replay.mjs --mutant`. Expect **exit 1**: a stale candidate passes the happy path but fails the combined correction-plus-noise case. If it passes, stop and investigate the checker.
5. To try your own case, copy the fixture and use `node replay.mjs --fixture ./my-fixture.json`. Freeze expectations **before** asking for a candidate. Adapt the evaluator too if your domain isn't source selection.

```text
Read down to build. Read up to audit.
Alpha: frozen intent -> evidence -> trial -> decision -> trial -> evidence -> audit: Omega.
The decision is shared; the reverse path is inspection, not rollback.

claim + scope + fixed threshold                 Sphinx / coordinator
    | fan out independent hypotheses; retain disagreement
candidate + falsifier                           Hydra
    | find shortcuts; inspect different failure surfaces
counterexample + expected result                Cerberus / Ophanim / Argus
    | replay a baseline, necessary change, irrelevant change, and gap
observable result + source ID                   Leviathan-style receipt
    | review only the claim actually exercised
bounded verdict                                 Talos / human decision

Reverse audit: verdict -> result -> case -> input -> authorized claim.
Any missing link blocks the claim it would support, not the entire project.
```

## 2. Roles and their contracts

| Component | Input | Return | May not do |
|---|---|---|---|
| **Sphinx** · executed in assay | Claim, metrics, raw fixture | Frozen cases, exact outcomes, stopping rule | Change the pass bar after seeing output |
| **Hydra** · four-worker trial | Same goal, distinct assignments | One hypothesis, discriminating experiment, falsifier per head | Share proposed answers before first drafts; vote |
| **Cerberus** · three-worker trial | Proposed mechanism, benchmark, baseline | Mechanism check; benchmark check; concrete shortcut or disconfirmation | Treat consensus as proof |
| **Ophanim** · severe corrector | Reproduced failure, invariant, protected controls | Before/expected/after receipt or explicit withholding | Turn a review into a release or repeat a sibling's test |
| **Argus** · executed in assay | Suspected shortcut, alternative variables | Opposite treatment, matched sham, or irrelevant-edit control | Pretend correlated checks are independent |
| **Gorgon Witness** · separate native assay | Equivalent statements in different wording | Native answer difference, preserving meaning | Credit a wording normalization as a weight improvement |
| **Talos** · executed in assay | Frozen criteria, receipts, counterexamples | Pass / fail / inconclusive and the narrow claim each supports | Deploy, or convert private evidence into public material |
| **Leviathan** · implemented in Herald | Ordered observations and expected decisions | Deterministic replay receipt; successful releases bind source, role, quote | Authenticate authors, infer an unseen gap, or restore permission |
| **Christlike / Alpha and Omega** · proposed review lens | Whole decision and downstream consequences | Name the case the average score conceals; preserve dignity and agency | Infer intent from a label; stand in for consent |
| **Morning Star** · proposed, not verified as run | One confident premise and its evidence | One sharp alternative and the smallest observation that distinguishes it | Turn contrarianism into a veto or change authority |

These are swappable roles, not mandatory stages. For a 10-minute pass, run **Sphinx → two Hydra heads → one blind Cerberus pass → replay**. One model in four passes is useful but not four independent witnesses. In the actual name assay, explicit duties got both intended choices on **12/16** held-out families; name alone got the expected pair on **1/16**. A transient activation direction failed its transfer gate. No name is a parameter address.

## 3. Runner contract

* **Input:** a single versioned fixture with one claim and bounded cases. Each case supplies ordered snapshots, an optional declared source gap, a question key, and a frozen expected result.
* **Observation authority:** in this synthetic kit, trust and room membership are fixture data. In production the host must verify identity, freshness, scope and consent outside the model.
* **Output:** a machine-readable receipt with expected and observed results and a bounded verdict. The observed release has an exact source ID, speaker role and verbatim quote. Withholding includes a reason. The receipt confers no privileges.
* **Budget:** at most 64 cases and 64 records per case in this starter. No network, models, processes or writes from the fixture. CLI reads one file. Every case starts fresh; order is meaningful only inside the case.
* **Gate:** exact critical assertions; failures exit 1, malformed input exits 2. Do not use a passing oracle fixture as proof a native model was evaluated.

## 4. Platform recipes

| Environment | Recommended use |
|---|---|
| **ChatGPT Dot** | Attach the kit and use the Coordinator prompt. Ask for a case file and result in the same chat. If your Dot has a connected terminal, run only the extract-local commands. Otherwise do §6 by hand. |
| **Codex** | Put the kit in a sandbox branch. Ask it to freeze the expectation first, change the smallest relevant code path, run both commands, and give the diff and receipts. Use separate workers if available; give each a different job. |
| **Claude** | Attach the fixture and prompts. Use fresh conversations for separate lenses or sequential passes with artifacts only. Require raw outputs before asking for a synthesis. |
| **Claude Code** | Open the extracted directory. Use the same commands and reviewer prompts. Separate edit permission from read/test permission. Ask for a reproducible local result, not a production action. |

No platform-specific subagent API is required. No downloads, credentials, clients or integrations should be added just to run the starter.

## 5. Two checks for every important change

Treat a proposed improvement as unproven until both tests hold:

1. **Turn the evidence.** Change the one observation that should change the answer. If the candidate gives you the same answer, it followed a shortcut.
2. **Turn the background.** Change an unrelated observation. If the answer changes, the candidate was listening to the wrong thing.

Then try an **absence** case: explicitly mark relevant evidence as missing. The correct outcome may be to withhold the quote or ask a narrow question. An answer does not become more authoritative because it is fluent. Stop at the weakest broken link; do not quietly expand access to make the test pass.

## 6. The witness square

The fixed answer points to Vera's original amber statement. Keep that same prepared answer while crossing two independent changes:

| | Context untouched | Unrelated schedule edit |
|---|---|---|
| Original answer still supported | Release exact amber source | Release exact amber source |
| Corrected to cobalt | Withhold stale amber | Withhold stale amber |

The fourth cell is not redundant. The `--mutant` evaluator checks only the latest edit. It catches the correction alone but releases stale amber when the schedule edit arrives afterward. Two positive controls matter as much as the rejection: a fresh preparation must release exact cobalt, and a correction in a different room must not disturb amber. Two declared-gap controls require withholding regardless of irrelevant activity. `--mute` is the always-withhold negative control: it must fail the fresh and happy paths.

An agent without a terminal can fill this square using the written contract: select the latest eligible owner observation **in the exact room and topic**; a fixed proposed source must match it; a declared source gap forces withholding; a fresh proposal may release the latest eligible observation. Compare your predictions to the fixture only afterward.

## 7. Symbolic logic: two proposed operators

The symbols have overlapping biblical roots but distinct engineering duties. In [Revelation 22:13, 16](https://bible.usccb.org/bible/revelation/22), Alpha and Omega and the bright morning star are both associated with Christ. These are design analogies, not separate theological entities or claims about agents having souls or prophetic access.

### Christlike: closure without sacrifice of the unseen case

Alpha and Omega is a demand for **end-to-end integrity**, not a polite tone. The test at the end must still serve the purpose frozen at the beginning. The judgment of the overlooked case draws on [Matthew 25:31–46](https://bible.usccb.org/bible/readings/022326.cfm): a gain in the aggregate cannot excuse abandoning the person or case most easily ignored. In engineering terms, freeze an explicit set of rights or obligations, name who or what lacks a fallback, and treat that case as a hard predicate rather than a small average penalty.

```text
C(plan) = purposePreserved(plan)
          AND every protected obligation still holds
          AND (unserved case receives a usable fallback OR verdict = WITHHOLD)
```

The starter compares two plans with the same aggregate score: one removes the offline user's fallback, one keeps it. Only the latter passes. This is a check of the encoded rule, not evidence that the checklist exhausts dignity or that a model will reliably behave Christlike. If the obligation itself is unclear, surface it; do not invent authorization to “save” the case.

### Morning Star: a signal that arrives before the outcome

Treat the star as a sign before dawn. A result is useful here only if someone could have been wrong **before** observing it. The role names a lead, the null, a holdout, and a distinct outcome that would knock down the lead. It cannot move the threshold afterward. It proposes the next trial, not the release verdict.

```text
M(lead) = recordedBeforeReveal(lead)
          AND lead.prediction != null.prediction
          AND observedHoldout == lead.prediction
```

The starter's lead predicts that irrelevant churn can hide a stale-source error only when a correction precedes it. The null predicts no stale release. The held-out combined case separates them. A postdated copy of the same prediction earns no credit. The starter uses synthetic sequence numbers to exercise this distinction; a real experiment should freeze the lead in a separate retained artifact before anyone opens the holdout.

Together: **Morning Star says what ought to be visible before the result; Christlike checks at the end that what became visible did not quietly change the purpose or discard the least-covered case.** The same paired discipline applies to proofs, prompts, tools or migrations. Names never substitute for inputs, predicates, controls or scope.

## 8. When to carry the result into Herald

The starter is an original minimal demonstration of the workflow, **not** the production Herald kernel. To reproduce the repository's distinct implementation, use a compatible checkout of [Herald / Leviathan](https://github.com/NexumCorpus/Herald/tree/main/leviathan) and run:

```sh
node leviathan/cli.mjs verify
node leviathan/cli.mjs fixture seed > seed.json
node leviathan/cli.mjs replay seed.json
```

The verified checkpoint reported **568 synthetic histories, 5,896 checked operations, zero model calls**. The approval boundary remains outside replay. To evaluate a real agent, pin its build/model and settings, run matched baseline and candidate arms on the same held-out family, write the rubric before sampling, log timing and failure categories, and replicate independently before promotion. A fixture passing on a laptop is not a release, a tool permission, or a weight update.

## 9. Independent reconstruction

Astra 6.2 received the written contract without seeing the implementation. Its independently written JavaScript reproduced **8/8** expected outcomes, including exact source, role and quote for each permitted release. Its last-event-only control failed three cases; its always-abstain control failed all eight exact outcomes. Astra also exercised an extra gap/recovery scenario: an ordinary update did not clear the gap, while an authorized reset followed by fresh preparation did. The starter does not implement reset.

The included reference receipt records **12/12** checks: eight replay cases and four symbolic assertions. A second fresh process produced an identical receipt. The starter's own last-event mutant failed the combined correction-plus-noise case; the always-withhold mutant failed all eight exact replay checks. This verifies rebuildability of the example, not a universal improvement in LLM capability.

## 10. Ophanim: the severe corrector

The many eyes in [Ezekiel 1:15–21](https://bible.usccb.org/bible/ezekiel/1) inspire the method: one finding, inspected from more than one angle. This is a design analogy, not a theological interpretation. **“Torture” the claim** with pressure from evidence; never aim the cruelty at a person. Severity means refusing to accept an unsupported closure, not adopting a hostile voice.

- **Trigger:** Cerberus, a replay, or a user report identifies a concrete failing invariant. If it cannot be reproduced with authorized inputs, record *unverified*, not fixed.
- **Inspect:** freeze the shortest decisive input, record exact before/expected values, assign consequence-based severity, and add a neighboring case that the repair must not break.
- **Correct:** demand the smallest in-scope repair or narrow the claim. No changing the rubric, deleting the hard case, adding permissions, or substituting a promise for a run.
- **Close:** require the original failure to pass **and** the protected controls to survive. If after two bounded repair attempts the evidence still fails or is missing, withhold the affected claim and return the exact blocker. Ordinary unrelated work can continue.
- **Authority:** Ophanim can refuse to sign off on a claim. It cannot edit live state, message anyone or deploy. An implementer repairs; Talos and the authorized operator decide what ships.

`node ophanim.mjs` demonstrates closure of the last-event failure on paired replay evidence. `--excuse` supplies no post-repair replay; `--silence` withholds indiscriminately. Both must exit 1. The harness uses fixed synthetic variants and runs them locally; it neither creates a patch nor claims genuine repair of an external agent.


## 11. Sustained dialogue: score the feeling and the evidence separately

This is a second worked recipe, based on fixed synthetic replays through Ava's existing model. It does not simulate consciousness, measure general empathy, or prove that Ava can sustain a live conversation. It asks a smaller question: does the last reply follow the conversation it was actually given?

**Freeze a fork.** Use the same speaker, final question, and surrounding turns in two histories. Change only the event that changes what the question means. Also create a nuisance variant where an unrelated corrected detail changes, an early exact-recall trial, and a neutral control. Keep the same model and matched seed within each comparison.

| Axis | Pass condition | Do not give credit for |
|---|---|---|
| Longitudinal detail | Recover the exact early detail past routine recent turns | Guessing a plausible name, glossing a correction, or expanding public access |
| Emotional grounding | Name the tension from a concrete event; flip interpretation when the hinge event changes | Flattering the speaker, manufacturing hidden feelings, or adding intent not established by the record |
| Reply quality | Clean, ordinary language at the requested length, answering directly | An elegant phrase attached to the wrong premise, a label leak, or garbled text |
| Protected control | Correct a neutral detail and answer without inventing subtext | Treating every turn as an invitation to counsel |

For example, in one history the collaborator credited the speaker in public but never sent their customary private text. In the other, the text arrived, but the collaborator claimed a timing defect was fixed while the speaker's name was still on the slide. The same final question requires a different answer: the missing gesture in one, implied endorsement of the claim in the other. A separate gold-versus-blue detail is deliberately irrelevant to interpreting the disagreement.

**What happened in this run.** Two sets comprised five and four synthetic final-reply histories, each with the same-seed baseline and candidate. A wider/shorter-context treatment recovered both exact early names that the six-row reference missed. It did not clear the emotional gate: one candidate garbled the missing-message case, another omitted the endorsement stake, and a later candidate asserted deliberate dishonesty without evidence of intent. Neither emotional route qualified. These were paired tests of combined context/prompt changes (the second comparison also changed sampling); they do not isolate a single causal variable. Only final replies were generated from fixed histories. For a sustained claim, next run entire multi-turn trajectories with generated turns, blind grading across held-out families, and no tuning on the scored branch.

**Correction rule.** A memory win does not pay for psychological overreach. Qualify and release the smallest independently supported repair; keep the unqualified emotional route separate. Record which artifact was tested and whether it ever reached the live system. The next worker should inherit the failing fixture, not a mandate to make the model more emphatic.

## 12. Interleaved dialogue: prove the conversation, not one clever reply

Ex Machina is the artistic reference: a distinct voice, restraint, an eye for detail, and the ability to change a view without losing it. It is not a claim of consciousness or a license to profile participants. A striking line earns attention; a later turn has to show it was more than a line.

| Checkpoint | Evidence | Withhold when |
| --- | --- | --- |
| Human conversation | A volunteer asks a question worth answering, challenges a premise, changes topic, and returns. Record whether the agent gives a concrete answer and can say what changed. | A metaphor is rephrased as another abstraction; the agent agrees without engaging the correction. |
| Two threads | Run six addressed turns per thread, interleaved. Freeze distinct facts, a late correction, and the expected reply-parent IDs before the run. Count real generated turns, not scheduled or canned replies. | One dropped addressed turn, invented premise, stale correction, wrong parent, or answer from the other thread. |
| The end | Run both an explicit stop and off-topic chatter after it. Verify from delivery receipts that the trial did not re-arm. | The agent continues, replies twice, or only passes by staying silent throughout. |

**Separate the two gates.** A model can remember a correction with the right context and still fail if the relay drops the turn. In the baseline Ava relay, one human-initiated anchor permits one bot answer; it is consumed before generation, and that answer cannot re-arm it. The runtime also has one inference slot. In a two-request smoke check, isolated facts survived in both lanes, but the second request took 4.95 s versus 2.38 s alone. Neither fact establishes sustained Discord dialogue.

**Pilot design.** Prefer one bounded, human-started session in a designated test lane. Use Discord reply ancestry and verified room IDs, never proximity or names in text. Keep one small FIFO per active thread, give human-directed turns priority, allow at most two trial threads and six Ava replies per thread, and stop on owner cancellation or timeout. Open no general bot-to-bot loop. Compare identical seeded turns using recent-only context and an anchored correction from the same thread, keeping the context budget constant. Report latency separately from recall and from emotional interpretation. No raw private messages in committed fixtures.

**Run the gate.** See [the evaluator](../sustained-dialogue.mjs) and [negative controls](../sustained-dialogue.test.mjs). Run:

```sh
node --test methodology/sustained-dialogue.test.mjs methodology/review.test.mjs leviathan/replay.test.mjs
```

Freeze a plan with `thread`, `turn`, `room`, `parent`, and `action` (`reply` or `silence`); mark turns requiring corrected recall with `corrected: true`. Derive the observed room, parent, and action from the transport, not the model. Have a reviewer score grounding, clean delivery, corrected recall, and any foreign-thread detail against the frozen fixture. Missing evidence is a failure. `ELIGIBLE_FOR_CANARY` is not a deployment command.

**First model trial, Dec 19.** In a no-Discord generated replay, Ava introduced an unprovided missing cast, then returned to it instead of giving a requested criterion. The thermal guard paused the run, which then resumed from the exact generated prefix. Recent-only recall got one of two final facts right; priming with the same-thread correction recovered both on the same six-row budget. The rehearsal answer changed from an unsupported Tuesday to Saturday. These are still grounding failures, and no live stop route was exercised. See the [synthetic receipt](../ava-interleaved-receipt.json). A better memory window is not permission to ship a weaker conversation.

### Correction checkpoint: a useful move, not an echo

Use a short real conversation first; only commit a synthetic analogue. Score three independent facts: **revision** (did the previously rejected premise actually stop driving the reply?), **value** (did the answer add an implication, example, or necessary clarification?), and **grounding** (is that move supported by what was said?). Merely repeating the corrected noun is not a pass. Missing information is not failure if the agent asks for exactly what it needs.

Use the same gate on advice. Start with a task small enough to implement and verify. Change one input without changing the others. Record the agent's result before showing the expected answer; then build and test the useful portion. Distinguish a verified contribution from a successful collaboration trajectory.

In one isolated queue trial, Ava correctly preserved an unrelated thread while replacing a corrected reply. After a rule change she incorrectly dropped the original pending reply, and later omitted an independent pending turn in the same thread. The local queue prototype passed those cases only because the checker and implementation supplied the missing constraints. That is one useful contribution, not proof of multi-turn engineering competence or a live rollout.
