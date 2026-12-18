# Herald research: genuine attention-weight edits

**Finding:** Learned changes inside the encoder measurably improve its own held-out paraphrase ranking. They do not yet beat the strongest tested lexical baseline on this PAWS ranking slice.

## Primary ranking result

From the official PAWS-Wiki test, 1,543 same-source groups (3,714 unique pair rows) had both a true paraphrase and a near-miss. Conflicting labels for the same normalized candidate were not used. Top choice scores average each group equally; ties are scored fractionally.

| Candidate scorer | Top choice | Positive vs negative pair ranking |
|---|---:|---:|
| Frozen BERT-Tiny, independently trained head | 46.14% | 49.98% |
| Same trained adapter head, attention edits set to zero | 45.43% | 49.55% |
| BERT-Tiny with learned rank-8 attention edits | **65.59%** | **68.42%** |
| Trained lexical and order features | **86.39%** | **89.06%** |

The paired difference between enabled and zeroed attention edits is **+20.16 percentage points** in top choice. This controls for the scoring head, which is identical in those two arms.

## Full official test, without grouping

Across 8,000 test pairs, attention edits improved ROC AUC from **0.519** with the same head and zeroed edits to **0.586**; shuffled-label training scored **0.500**. Balanced accuracy improved from **50.98%** to **56.06%**. The raw accuracy gain over the same head with its edits removed was **4.15 points** (shared-sentence-cluster 95% bootstrap interval **+2.75 to +5.63**). All 8,000 test pairs used sentences not present in training or development after normalization. Removing the 256 setup-smoke rows still gave **+4.36 points**. The learned lexical baseline remained stronger at **0.777 AUC** and **70.91% balanced accuracy**. At a high-precision cutoff fixed on validation, the lexical model reached 91.43% precision at 14.59% coverage; the attention edit did not qualify for a comparable cutoff.

## Are these actual model weight edits?

Yes. Four query/value projection matrices (two BERT layers) received updates of the form `W + 2 × B × A`. Their factors contain 8,192 fitted coefficients; the separately trained head has 129. I folded the deltas directly into copies of the four projection matrices and checked 128 public pairs. Direct edits and adapter execution differed by at most **9.54×10⁻⁷** in logit; the maximum difference from the unchanged weights with the same head was **1.149**. The original checkpoint hash stayed the same.

## Useful limit

A later, exploratory combination fitted on official development groups improved a *matched* lexical ranker from 84.25% to 86.20% (+1.94 points, paired bootstrap 95% interval +0.81 to +3.11). Repeating the fit with the weight changes disabled stayed at 84.25%. It still did not beat the independently trained 86.39% lexical baseline, so this is complementary signal, not a new strongest model.

This is a benchmark of paraphrase selection, not source authorization or end-to-end Herald memory. These benchmark runs did not modify Ava's live model or runtime. Any future use should be candidate ordering only, leaving exact links and source text to the deterministic verifier.

See `PROTOCOL.md` for pinned data, model, exact commands, split policy, and package versions. No benchmark data or original model checkpoint is distributed in this bundle.
