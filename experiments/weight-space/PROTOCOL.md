# Herald weight-space experiment: protocol

- Task: PAWS-Wiki labeled-final, independently human-labeled paraphrase classification. Labels do not come from Herald, Ava, or a generated fixture.
- Inputs: pinned Google BERT-Tiny and PAWS releases; verify expected bytes with `fetch_inputs.ps1`. No GGUF, chat template, instruction following, shell tools, or live Ava access in the training process.
- Training: seeded sample of 8,192 official train rows, four epochs, batch size 128, max pair length 96 wordpieces, six CPU threads. Binary paraphrase loss. Validate each epoch on official development data and choose epoch and threshold by balanced accuracy, then AUC. No main-test labels used to choose these settings.
- Arms: majority; fitted token/order features; pretrained encoder frozen with fitted head; same encoder and fitted head with trainable rank-8 deltas on Q and V in both attention layers; shuffled-label version of the same adapter; full fine-tuning. Also cut the learned deltas out of the same trained model while retaining its head, and recalibrate on dev.
- Evaluation: full 8,000-item test and sensitivity without the first 256 rows used in setup smoke tests; separately report rows whose two normalized sentences both never appear in official train or dev. Compare paired accuracy, balanced accuracy, ROC AUC, precision/recall, and high-precision coverage. Cluster intervals by connected components of shared test sentences as a sensitivity check.
- Gate for evidence claims: statistical improvement over the frozen control for a weight-effect claim; over lexical as well for a replacement claim on original heldout, persists with first smoke rows removed and strict sentence disjointness, ablation changes predictions. No claim of safe automatic Herald routing from pair accuracy alone. No claim that Gemma was changed.
- Setup diagnosis: an initial Transformers tokenizer constructor appeared valid but exposed only five tokens. Abandoned that run, loaded the raw pinned 30,522-token WordPiece vocabulary directly, and asserted known IDs before starting the measured run.

## Run

Use Python 3.13 on Windows, isolated venv. Install CPU Torch from the official CPU wheel index; see requirements.txt for measured versions.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu
.\fetch_inputs.ps1
$env:HF_HUB_OFFLINE='1'
$env:TRANSFORMERS_OFFLINE='1'
.\.venv\Scripts\python.exe benchmark.py --arms frozen-head attention-lora shuffled-lora full-finetune
.\.venv\Scripts\python.exe audit.py run-743-pinned
.\.venv\Scripts\python.exe verify_merge.py
```

Sources: https://github.com/google-research-datasets/paws ; https://huggingface.co/google/bert_uncased_L-2_H-128_A-2/tree/30b0a37ccaaa32f332884b96992754e246e48c5f


Paired evidence bundle: rank_competing.py and rank_hybrid.py reproduce rankings; rank_hybrid.py is an explicitly exploratory follow-up.
