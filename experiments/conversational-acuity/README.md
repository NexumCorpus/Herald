# Conversational acuity in weight space

An offline experimental record, not a deployed upgrade or a model release.

## Four corners, two changes

Exchange the user and assistant attribution while holding the words fixed. The
answer should flip. Paraphrase the correction while holding its meaning fixed.
The answer should stay. Training, gate, and final noun banks were disjoint.
The final panel contains nine four-case families, with option order fixed inside
each family. The two true option logits define a local contrast, not a canonical
distance in the model’s weight manifold.

| Condition | Native choices | Complete families | Conversation checks | Usable final synthesis | Final runaway loops |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 29/36 | 3/9 | 10/18 | 2/3 | 2/3 |
| Fitted final-norm edit | 29/36 | 3/9 | 15/18 | 1/3 | 2/3 |
| Permuted sham | 29/36 | 3/9 | 16/18 | 2/3 | 1/3 |

All three picked the same option in every short question. Native logits did
change. On the original model, mean role separation was 8.48 logits and mean
absolute paraphrase drift was 4.62. The fitted edit barely changed those
(8.41 and 4.56). These are different transformations, not percentages.

The conversation pilot used the first three of six five-turn authored dialogues.
The model’s visible answers became its next-turn context. No input was truncated
(maximum 792 tokens); output caps were 105 tokens on early turns and 320 on
finals. The original/edit replies were rated in anonymized pairs before revealing
the conditions; the remaining sham responses were scored against the same rubric
afterward. This is not an independently blind three-arm human study. The edit
and sham each changed 9 of 15 replies vs original. Score gains on a checklist
and movement in the sampled text are not evidence of better synthesis.

## A deliberate refrain is not a runaway loop

The same answer prefix can properly end in one conversation and properly repeat
in another. A separate rank-one attention-output adapter used a gate orthogonal
to calibration activations at the last decision position of requested
repetitions. The dose that raised the stop-vs-repeat margin for finish requests
by 0.143 also reduced the intended repeat-vs-stop margin by 0.085, beyond the
predeclared 0.05 tolerance. The opposite dose worsened stopping. Neither
progressed to development scoring. This is a conditional next-token test,
not a general loop detector.

The [novelty challenge](acuity-novelty-challenge.json) asks for an unexpected,
useful move and then removes an easy route. It tests open-ended adaptation, not
a demonstrated weight improvement. It rewards following changes in the
conversation without flattening the response to a checklist.

## Recheck the evidence

- Run `node experiments/conversational-acuity/verify.mjs` from the repo root
  to recalculate the reported choices and four-corner geometry from native
  logits. This verifies the evidence file, not inference reproduction.
- Run `python experiments/conversational-acuity/matched_dataset.py` to check
  the fixture structure. `loop_gates.py` runs its synthetic null-space
  self-test; `score_loops.py` scores completion files.
- Native test: RTX 5060 Ti 16 GiB, llama.cpp b13132, CUDA, 1,536-token
  experiment context, 75°C cutoff. The first comparison peaked at 71°C.
  No Herald retrieval, tools, network serving, live chat, or bundled template.
- Model: [exact revision](https://huggingface.co/mradermacher/gemma-4-31B-it-ARA-heretic-GGUF/tree/fc33534ae3f26650903a64105512b7bd42841328).
  Q2_K source SHA-256:
  `d2309a709dc4b3aa1caeac59fbe749ab7e9bb77ef35086524f0b7d67e78c5b75`.
  The model, fitted weights, and runtime aren't distributed here. These are
  benign dialogue evaluations, not refusal-behavior optimization.


### Protecting a trajectory rather than a point

For an edit `Delta W = b a^T`, it is insufficient to make `a^T x = 0` only at
the final calibration state: changed earlier activations can change subsequent
states. If `a` is orthogonal to every original input to the edited projection
along a fixed trajectory, then the added output is zero at every invocation on
that trajectory. In exact arithmetic, induction preserves the whole fixed
forward computation. This does not guarantee floating-point exactness, altered
trajectories, or unseen paraphrases.

A native follow-up captured 603 protected activation rows (span rank 194) and
retained 77.75% of the original mean target direction after projection.
Its fitted gate had max recorded leakage 1.52e-14 in the calibration linear
algebra. On calibration, the chosen dose raised the finish margin by about
0.18 logits and reduced the deliberate-repeat margin by about 0.01, within the
targeted tolerance. That was not portable: in four disjoint phrase families,
all six conditions, including zero dose and restored base, were 8/8 on the
two-option test. The signed edit weakened both mean intended margins by
about 0.05 logits. There is no claim of new capability or deployment.

### Creative challenge diagnostic

All three model variants ran three matched two-turn challenges, with 258
generated tokens allowed per turn. Ratings were frozen before unsealing
condition labels. Original passed 10/12 constraints; the trajectory edit
and its sham passed 11/12 each. On the understudy scene, the edited model
brushed lint off the actor's shoulder rather than just touching or taking a
hand. This was a useful example for the open-ended quality rubric, not a
validated gain. The source-attribution and loop experiments did not justify
promoting weights. The diagnostic isn't a blinded population estimate.

### Identical-history native control

In a post-pilot control, base Gemma, the archived norm edit, and its shuffled
sham received literally the same history for each of eight cases in four
families. All scored 8/8 and all three generated identical visible answers,
including the proposal prompt. All 24 replies stopped naturally, max input
274 tokens, max output 34, peak GPU 61°C. This removes earlier-answer
divergence in the small assay but hits a ceiling; it neither establishes a
weight improvement nor proves no effect on harder or longer conversations.
Recompute from the recorded pack with `python
experiments/conversational-acuity/identical-history/score.py`.
