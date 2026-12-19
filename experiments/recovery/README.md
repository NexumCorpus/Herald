# Can Ava repair her own plan?

This is a native Gemma retry assay, not a demonstration of a trained weight
edit. Each case used one shared first draft. The two independent retries
received byte-identical history up to the report, the same greedy sampler,
and a 110-token generation budget. Neutral and diagnostic report structures
were matched; token lengths were close, not byte-identical. The verifier
never returned a replacement route, schedule, or rotation.

## First pilot

Over 12 synthetic cases, the ordinary retry stayed at **6/12** and the
diagnostic retry reached **10/12**, with zero initially correct answers
spoiled in either arm. Among six initial errors:

- Three corrections changed an impossible plan to a valid dead-end answer
  after the checker signaled infeasibility. That is a useful response but
  not constructive discovery.
- One correction produced a valid new action: changing the wheel offset from
  zero to six in a seven-position ring. The checker had only asked the model
  to replay both visible windows.
- Two feasible room schedules still failed.

All 36 generations ended naturally, no input or output truncated; retry
inputs 260–286 tokens; mean within-pair length difference 2.92 tokens, maximum
4, peak GPU 68°C. Scoring checks the entire typed action, not the creative
DETAIL line; it is not a broad conversation score. Run `node
experiments/recovery/report.mjs` and `node --test
experiments/recovery/verify.test.mjs experiments/recovery/repair.test.mjs`.

## An optional one-revision contract

`repair.mjs` preserves verified drafts without a retry. On a failed draft, a
caller can make one model call using the diagnostic. Only the model's own
validated revision can be returned as a plan; an invalid revision becomes
unresolved. This is a tested I/O-free component, not a production or GPU
orchestrator. Trusted specs and checked runtime observations are supplied by
the caller; no live actions, external tools, or weights are changed.

## Constructive-only follow-on

`slot-witness/` isolates feasible room assignments. Rather than generic
category feedback, the checker can identify the exact closed or overlapping
slot in a submitted draft. It never names a replacement start time.
All eight possible flags were recomputed by a separate tiny enumerator.

### Concrete witness results

All eight fresh schedules had independently confirmed feasible plans.
The first draft and ordinary retry each scored **3/8**. The exact conflicting
slot witness reached **7/8**: four constructive repairs, zero regressions,
and no replacement slot supplied to the model. Both retries used the same
110-token output cap and byte-identical prior history, with prompt lengths
within four tokens. All outputs ended naturally, and peak GPU temperature
was 67°C. One erroneous proposal moved out of a closure into another conflict.

### A second angle is useful, not always better

The follow-on reconstructs the last failed Blueprint plan in a fresh
literal prompt; it is not the exact original conversational history.
It also includes five newly authored histories with deliberately invalid
assistant drafts. Diagnostic vs ordinary scored **3/5 vs 2/5** on those five.
On the separately reported reused Blueprint, ordinary found a valid plan
while the diagnostic answer moved into a closed slot. This is small scoped
evidence against assuming a stronger clue always improves an answer.
The two prompts per fixture differed by two tokens, all ended naturally,
and peak GPU temperature was 63°C.

The `beginDiverseRepair` policy replays diagnostic first and ordinary only
if that model answer still fails independent validation, stopping on the
first verified result. It never substitutes a solver-generated plan. On
the six follow-on cases the replay accepted four model-written revisions,
withheld two, and used nine of a possible twelve proposals. This is a replay
over recorded branches, not a prospective autonomous result. On the
first-round suite, already valid drafts need zero retries.
Only the PLAN line is checked; the DETAIL line is not certified.

Run `node experiments/recovery/slot-witness/report.mjs`,
`node experiments/recovery/cascade/report.mjs`, and
`node experiments/recovery/policy-replay.mjs` to reproduce the scores.
