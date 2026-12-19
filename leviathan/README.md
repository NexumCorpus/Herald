# Leviathan

A small, agent-facing protocol for carrying a failure from one builder to the
next: a versioned program, its expected results, and a replay receipt.
Another agent can reproduce it without chat context, local model weights,
network access, or GPU time. It is a harness primitive, not a model.

From the repository root:

```sh
node leviathan/cli.mjs manifest
node leviathan/cli.mjs verify
node leviathan/cli.mjs fixture seed > program.json
node leviathan/cli.mjs replay program.json
node leviathan/cli.mjs weights
```

## What crosses between agents

The input is JSON, not executable code: reset an authorized complete snapshot,
replace it with the next complete snapshot, report a gap, prepare a question, or
commit the one pending answer. Programs refer to issued tickets by local alias.
No program can present a hardcoded ticket. A receipt describes a past replay;
it is not a permission, a shortcut to fresh verification, or an authority that
can be restored. To continue, replay the observations under the enclosing
application's authorization. Output is deterministic after removing the live
opaque tickets. An accepted quote includes exact source ID, role, and wording.

Leviathan does not discover real source gaps, authenticate users, make an
atomic network send, or verify that external data was complete. The one-owner
ordered stream and correctness of submitted snapshots are application inputs.
Use over bounded fixture files without wrapping it around untrusted production
actions. A supplied program cannot call a model, shell, network, or filesystem
action; the CLI only reads the named local fixture.

## Two completed loops

1. **Derive.** Take a verified recall and construct counterworlds. Same words
   but a different speaker, a new competing topic, a new correction, or a
   source gap must defeat the stale reply. An unrelated edit must not.
2. **Compose.** Try tickets across two worlds with the same question and
   quote but different source IDs. Then enumerate all eight-bit
   counterhistories independently from the same seed, in routing and
   gap-aware modes. A bit toggles a competitor versus leaving it alone;
   each step carries an irrelevant stamp so identical terminal outcomes
   do not collapse distinct input traces. An explicitly reported gap in
   the designated slot remains blocking even after the competing topic is
   absent. These are terminal checks plus asserted intermediate protocol
   outcomes, not native model evaluations.

The checkpoint ran **568 distinct synthetic histories**, **5,896 checked
operations**, and **zero model calls**. The routing tree released 128 of
256 terminal answers. The gap-aware tree released 64 of 256. The number
of histories grows as 2 to the depth, capped at eight in this fixture.
Outcome diversity, proof, and model capability do not grow at that rate.
A false expected source ID is a deliberate negative control. Two fresh
processes return the same normalized receipt.

## The weight-space bridge

A builder can name a hypothesis in ordinary language and freeze its pass
conditions in a finite declarative vocabulary: improve dialogue checks
against both base and sham, preserve usable synthesis, and do not buy that
gain with new looping. The parser does not execute the prose. The
`weights` command replays this gate against the previously archived Ava
trial and rejects the candidate. These thresholds are applied
retrospectively to that evidence. Freeze new thresholds before fitting a
future candidate; use aligned independent evidence, and compare fixed
shared histories separately from the model's autonomous histories.

Even a passing candidate is only eligible for independent blind replication.
Leviathan does not train weights, authenticate experimental scores, deploy an
adapter, or claim recursive self-improvement. The leverage is cumulative:
every confirmed mismatch becomes a reusable experiment for the next builder.

## Ordered observation adapter

`node leviathan/ordered-ingress-demo.mjs` runs the local handoff at the consuming
boundary. An accepted correction arriving between preparation and release keeps
the old answer out of the in-memory sink; a new preparation delivers the corrected
quote. The stream identity and epoch come from the caller, not source text. Same-
epoch malformed, missing, reordered, or conflicting observations block old work.
Only a separate recovery handle can accept a complete authoritative reset.
An old ticket cannot revive after recovery.

This is an opt-in append-only adapter for a caller-authorized source. It keeps
generic kernel dispatch private and has no external output callback. It does not
authenticate the source, detect unreported gaps, provide crash persistence, or
make a later network send atomic. Creative requests remain outside the recall
gate. An application can continue the conversation while withholding just the
unverified quote. Run the acceptance tests with
`node --test leviathan/ordered-ingress.test.mjs`.
