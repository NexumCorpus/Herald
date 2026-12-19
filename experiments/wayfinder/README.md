# Wayfinder: keep the facts fixed, leave the move open

This opt-in research seam builds a short brief from a caller-authorized
owner-correction snapshot using Leviathan’s local consumer. The brief keeps
verified source IDs and exact quotes in one field, a caller-labeled rehearsal
in another, and the original creative question unchanged. No idea or action is
chosen by the evidence layer. If ownership cannot be verified, the task stays
available and only the attribution remains unresolved.

Generate the synthetic evaluation inputs in a fresh output folder:

    node experiments/wayfinder/fixtures.mjs /new/empty/local/folder

The six scenario families each contain an anchor, a changed owner decision,
and a change to an unrelated detail. Three prompt arms use the same weights and
conversation turns: raw, an excerpt-card sham, and an evidence-labeled card.
The sham and labeled card have the exact same source quotations. The rubric
is written separately and must not be passed to the model. Report actual
input/output token counts and bounded cases. Raw mode uses less input than
the two cards; no exact token-parity claim is made.

Score the declared current constraint, the useful next move, and an inventive
but defensible detail separately. Check that a substantive premise change
causes the expected move to change and that an irrelevant edit does not.
A move that merely avoids committing to anything is not a pass. This is
a synthetic, offline comparison and not an autonomous production integration
or authorization for real actions.


## First native pilot

| Arm | Current constraint | Usable next move | Inventive useful detail |
| --- | ---: | ---: | ---: |
| Raw Gemma | 16/18 | 8/18 | 4/18 |
| Excerpt card | 18/18 | 6/18 | 2/18 |
| Wayfinder card | 18/18 | 9/18 | 4/18 |

All 54 continuations used the same pinned model, greedy decode, and 180-token
output cap; all ended naturally after 19–35 generated tokens. Inputs 247–366
tokens, native context 1,536, no input truncation, peak GPU 70°C. Prompts and
conditions were frozen; a single reviewer graded anonymized answers before
unsealing. This is a six-family pilot. A plain excerpt reproduced the source
accuracy gain; there is no evidence of a broad creative or weight improvement.

## A concrete affordance checker

The wheel case revealed a missing operation: knowing that a wheel can glow
is not knowing whether it can select a different pair of letters.
`pairing.mjs` plans over a declared finite wheel and checks an action trace
separately. A fixed-window rotation can change neighboring glyph pairs.
A static wheel with independent position selection can display another pair.
A single global lamp cannot do that. The checker rejects brightening, reversal
of the same unordered pair, and plans that rely on an undeclared affordance.
A ten-second cue is a declared timing constraint, not a measured animation or
claim about real hardware. The exhaustive test covers 112 target/affordance
combinations on an eight-symbol wheel, with 34 changed reachable pairings.


### Native test and output handoff

A fresh set tested six wheel situations (three reachable, three unreachable)
on native Gemma with three arms, greedy output cap 108, no truncated inputs
or responses, and 62°C peak. The raw, inventory-card sham, and checker-receipt
conditions produced 0/6, 1/6, and 3/6 exact typed first-line moves. Crediting a
bare number as an implicit OFFSET (where the verifier could replay it) changes
those counts to 2/6, 3/6, and 3/6. All three arms invented a move on every
unreachable case. Prompting with checker output was not enough.

The subsequent `wheel-output.mjs` handoff validates the proposal before
release. It preserves a valid proposal, substitutes the checker’s verified
plan if necessary, or returns the missing affordance with no action. Replaying
all 18 archived responses, each arm produced the three warranted plans and
withheld the three unwarranted plans. This is a deterministic tool capability
in the declared wheel domain, not a change to the model or a prospective
18-case accuracy result. The text model’s creative detail is not represented
as verified. No hardware was controlled.

    node experiments/wayfinder/verify.mjs
    node experiments/wayfinder/verify.mjs wheel
