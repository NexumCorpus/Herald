# Direct weight-space experiments

These are optional research tools, separate from Herald’s deterministic evidence path. No model receives tool access. The BERT-Tiny base is pinned and loaded as safetensors; neither Gemma nor Ava is needed to run these scripts.

## Actual attention-weight result

- **QQP:** On all 40,430 labeled GLUE validation pairs, the learned attention edit reached **75.13% accuracy**, versus **69.93%** with the same scoring head and the attention edits disabled and **64.73%** for the trained lexical baseline. The effect persisted after excluding 87 exact overlapping pairs. This is the labeled benchmark split, not the unlabeled GLUE leaderboard test.
- **PAWS:** On 1,543 same-anchor ranking groups, the edit improved top choice from **45.43% to 65.59%** relative to its own zeroed control. The lexical baseline still led at **86.39%**. On 8,000 binary pairs, AUC rose from **0.519 to 0.586** with the edit; randomized training labels gave **0.500**.
- A direct fold into four Q/V matrices matched adapter logits within **9.54e-7** on 128 samples. The parent checkpoint was not modified.

## Recursive loop: no optimizer or gradient descent

The parent was the QQP model above, with its learned Q/V deltas folded into the four attention matrices. Each round reads activations on a new calibration batch, derives a low-rank basis from text-conditioned activation/error covariance, solves regularized linear equations for a proposed last-layer feed-forward edit, and tests a fixed grid of weight-only changes. It never changes prompts, retrieval, tokenizer, or startup instructions, and does not call autograd or an optimizer. Independent validation gates commit an edit or retain the preceding weight checkpoint.

Two rounds passed (both changed the internal projection and the head); two then failed, triggering the stop rule. The gate AUC rose **0.83385 → 0.84519**.

| Held-out evaluation | Accuracy: parent → winner | Winner, same threshold | ROC AUC: parent → winner |
|---|---:|---:|---:|
| 8,192 unseen QQP pairs, reserved from the original train partition before edits | 71.69% → 75.23% | 74.34% | 0.83726 → 0.84733 |
| 40,430 official labeled QQP pairs | 73.05% → 75.19% | 74.76% | 0.83979 → 0.84062 |
| 8,000 PAWS pairs, zero-shot with QQP thresholds | 46.13% → 45.44% | 45.31% | 0.48886 → 0.49389 |

The first two accuracy columns distinguish threshold recalibration (using only the gate) from the effect at a fixed parent cutoff. PAWS transfer clearly did not improve enough. No automatic recall or 100% accuracy is claimed. A ranker can order candidates; the source verifier decides what can be quoted.

GPU log: RTX 5060 Ti, **34–47°C** and peak 2,565 MiB board allocation in sampled readings. The run used a 75°C hard stop and aborts when GPU telemetry is unavailable. Windows did not expose a reliable CPU package sensor. Do not interpret cross-device wall-clock timings as a speedup claim.

## Reproduce

See [protocol](PROTOCOL.md) and [baseline result notes](RESULTS.md). Use a disposable Python environment. Dependencies for the measurements are pinned in `requirements.txt`. For CUDA weight loops, replace CPU Torch with a compatible official CUDA build; BLD used `torch==2.14.1+cu130`. An explicit `--cpu` fallback exists for the direct loop; a missing requested GPU is an error. Keep the workspace network disabled after fetching verified public files.

```powershell
.\fetch_inputs.ps1 -WithQQP
python benchmark_qqp.py --train 12288 --epochs 4 --threads 4 --arms frozen-head attention-lora
$env:CUBLAS_WORKSPACE_CONFIG=':4096:8'
$env:HF_HUB_OFFLINE='1'
python direct_weight_loop.py
```

Result JSON, partition digests, and GPU samples are included. Model weights, training rows, and any local agent data are not included.

## Follow-up: mixed calibration, task-vector splice, and an ablation

The QQP gain is not just the scoring head learning a different cutoff. On 8,192 locked QQP pairs, keeping the parent cutoff fixed, the parent scored 71.69%, the **internal matrix only** scored 73.62%, the **head only** scored 72.42%, and **both** scored 74.34%. AUC was 0.83726, 0.84580, 0.84022, and 0.84733, respectively.

Two mixed-domain direct-solve rounds tried to raise PAWS AUC while preserving QQP. Neither cleared the gate. A separate splice tried 15 signed scalings of a PAWS attention delta across the first layer, last layer, or both. None cleared the cross-domain gate. No losing candidate replaced the winner. The highest GPU reading across all four logged phases was 51 C with a 75 C stop threshold; measured allocation peaked at 2,565 MiB.

The offline scorer emits an uncalibrated candidate score only. It does not retrieve a message, select an authoritative source, run a tool, or enable itself.

Reproduce the follow-ups after the direct loop: run mixed_weight_loop.py --rounds 4, splice_weight_loop.py --rounds 1 (requires the PAWS attention checkpoint), and ablate_weight_loop.py --rounds 1. These preserve the GPU temperature stop and write isolated result folders.


## Checkpoint: a reversible weight channel

The harness can pass a weight change to an **isolated BERT-Tiny scorer**, without
changing its input text or scoring head. The optional scorer path verifies an
operator-pinned artifact checksum and the parent, rejects changes to any other
tensor, installs one internal projection for one inference, and restores it
even if inference throws. It is not registered with Ava or Herald's default
evidence path. A score is not a source receipt.

The GPU smoke test on the same input went **0.65329957 -> 0.60074925 ->
0.65329957** (base, overlay, restored). This is evidence that the weight
channel works, not that lowering that single score is an improvement. The
overlay uses the earlier internal-only QQP ablation, which raised fixed-cutoff
accuracy from 71.69% to 73.62% on 8,192 held-out pairs. No new weights are
published here.

The new proposal used 3,200 PAWS same-anchor contrast pairs and a Quora
replay penalty, with the head frozen. On the 1,504-anchor selection split
the parent won 49.20%. The highest PAWS arm reached 52.06%, but dropped
Quora AUC from 0.84519 to 0.74262. The best arm inside the Quora budget
reached 50.20%, short of the predeclared +1.2-point bar. Across 16 edit
candidates and 16 matched sign-shuffled controls, no edit passed both gates.
The final 1,528-anchor PAWS panel was not scored for promotion. The last
good checkpoint is unchanged. This GPU run peaked at 48 C.

### Where to take the channel next

- **Route a specialist by task.** A trusted local runtime can select a vetted,
  reversible overlay for an ambiguous comparison, then return to base for
  general turns. Compare routed, always-on, and base-only runs on interleaved
  workloads before adding it to the harness.
- **Use correction evidence for proposing, not authorizing, edits.** A future
  experiment could compile verified before/after examples into a temporary
  ranker direction. Exact quotes and source identities stay outside the
  weights; training can change what the ranker notices, not what was said.
- **Persist only after an independent gate.** Explicitly keep benchmark
  selection, final evaluation, and the weight authorization separate. Chat
  text and model output do not choose tensors or upload checkpoints.

Re-run the contrast test with the same pinned inputs and direct-loop winner:

    python anchor_weight_loop.py
    python -m unittest -v test_weight_overlay

To reproduce the smoke, compile the tested internal-only overlay locally:

    python compile_weight_overlay.py direct-loop-743/parent.safetensors direct-loop-743/winner.safetensors internal-only.safetensors

Then pass the base and generated overlay to score_pair.py using
--expect-sha256, --overlay and --overlay-sha256, plus --cuda for GPU inference.
The scorer accepts one JSON array with two strings on standard input. This
software is for an exclusively owned offline scorer process, not in-place
edits to a shared inference server or a quantized Gemma file.



The batched replay also ran the actual verified overlay path on all 8,192
frozen QQP inputs: fixed-cutoff accuracy was 71.69% at base and 73.62% under
the overlay, with 414 changed classifications. All 8,192 original logits
returned bit-for-bit after rollback. This replay verifies delivery of the
previously measured edit, not independent improvement on a new dataset.
Peak sampled GPU temperature in the replay was 44 C.

    python anchor_weight_loop.py --overlay-replay internal-only.safetensors --overlay-sha256 <trusted-local-sha256>
