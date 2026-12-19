# Co-build checkpoint: a valid artifact after a correction

A collaborative answer only counts when the resulting artifact works. Do not count a correct description of a change as an applied change in the draft.

- **Targeted edits:** Qwen4 received three four-turn toy work sessions. The checked wire format returned 12/12 usable edits or requests for an unknown value, versus 10/12 from ordinary packet completion. Both reached the same final state. The difference is reliable delivery of individual instructions, not a final-state win.
- **Interdependent plans:** Qwen4 produced 6/8 valid initial schedules. Of two invalid drafts, generic retry fixed 0/2 and giving the first failing witness also fixed 0/2. The model moved the error from one constraint to another. A bounded deterministic search produced 2/2 independently verified replacements and returned no plan for four infeasible controls. That repair belongs to the solver, not the model.
- **Natural conversation:** a separate six-prompt comparison did not justify a broader role rewrite. A corrected poster brief hit the length cap in both arms and a recall answer inverted the objects in the candidate arm. A narrow cue for sitting with a moment did not beat the existing phrasing on paired controls and was not rolled out.

To replay the plan evidence:

    node methodology/co-build-schedule-replay.mjs

The checker simulates station occupancy and predecessor completion independently from the candidate search. The receipt contains synthetic outputs only. The planning check does not change Discord routing, send a message, or apply a draft to a real system.
