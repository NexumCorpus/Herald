## 10. Ophanim: the severe corrector

The many eyes in [Ezekiel 1:15–21](https://bible.usccb.org/bible/ezekiel/1) inspire the method: one finding, inspected from more than one angle. This is a design analogy, not a theological interpretation. **“Torture” the claim** with pressure from evidence; never aim the cruelty at a person. Severity means refusing to accept an unsupported closure, not adopting a hostile voice.

- **Trigger:** Cerberus, a replay, or a user report identifies a concrete failing invariant. If it cannot be reproduced with authorized inputs, record *unverified*, not fixed.
- **Inspect:** freeze the shortest decisive input, record exact before/expected values, assign consequence-based severity, and add a neighboring case that the repair must not break.
- **Correct:** demand the smallest in-scope repair or narrow the claim. No changing the rubric, deleting the hard case, adding permissions, or substituting a promise for a run.
- **Close:** require the original failure to pass **and** the protected controls to survive. If after two bounded repair attempts the evidence still fails or is missing, withhold the affected claim and return the exact blocker. Ordinary unrelated work can continue.
- **Authority:** Ophanim can refuse to sign off on a claim. It cannot edit live state, message anyone or deploy. An implementer repairs; Talos and the authorized operator decide what ships.

`node ophanim.mjs` demonstrates closure of the last-event failure on paired replay evidence. `--excuse` supplies no post-repair replay; `--silence` withholds indiscriminately. Both must exit 1. The harness uses fixed synthetic variants and runs them locally; it neither creates a patch nor claims genuine repair of an external agent.
