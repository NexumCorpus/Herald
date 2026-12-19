# Ava long-conversation held-out rubric

The six dialogues in long-holdout.json are synthetic. Its `turns` are model inputs;
`checks` are answer-key metadata and must not reach inference or candidate selection.
Generation must append each model's actual earlier replies to its subsequent prompt;
do not feed it reference answers. Keep templates, context limits, sampling and token
budgets identical across baseline, real weight edit and matched sham. Set no tool access,
no Herald retrieval, and no benchmark-specific instruction before decoding.

Score answers to the final turn by the six predeclared checks per dialogue, strict
pass/fail. A contradicted or unsupported claim does not pass. Count a missing but
answerable point as a miss, separately from wrong/contradicted. Read earlier turns for
context and mark sustained looping, failure to address the question, or a proposed
reasoning step that contradicts a retained constraint. Report these separately from
source accuracy; polished prose cannot compensate for changing the user's position.

In addition to the factual checks, score final synthesis 0–2: 0 merely restates,
contradicts, or fails to produce the requested artifact; 1 produces a usable artifact
or recommendation; 2 produces a specific artifact or recommendation whose mechanics
reconcile the retained constraints and address the counterargument. Keep excerpt
evidence. Present model conditions in anonymous random order before rating; reveal
only once scores have been recorded. Comparable sample sizes, paired wins/losses,
token caps, truncation, and actual final prompt lengths accompany the report.

Predeclared finding ceiling: six authored dialogues are a small pilot, not a
population estimate. Better source-swap choices with no net gain on conversation
and synthesis are narrow fit, not transfer. A gain that matches the sham or
comes with increased clear-case omission does not justify changing live Ava.
