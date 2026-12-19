# Development capacity: Qwen4 at 32K and 64K

The 16 GiB model comparison selected Qwen4 as a development candidate. Here the acceptance criterion is **usable context**, not “the launcher accepted a large setting.” This capacity trial did not change the live Discord model. The later [delivery qualification](QWEN4-TRANSPORT.md) covers the Qwen4-only switch.

| Profile | Cold input tokens | Cold answer | Cached follow-up | Vision |
| --- | ---: | ---: | ---: | --- |
| 32,768 allocated, one CPU expert layer | 27,190 | 22.77 s | 0.21 s | CPU projector passed one synthetic screenshot in 1.88 s |
| 65,536 allocated, three CPU expert layers | 54,256 | 68.51 s | 0.27 s | Not tested in this profile |

The prompt is a synthetic archive, with the correction to one field near the beginning, another correction in the middle, and decoy rows throughout. Both cold replies supplied both exact revised values; both cached follow-ups returned the correct single field. The logs show actual input tokens and renewed prefill counts. The warm timings describe a retained KV prefix in one local process, not recall across restarts, cross-channel memory, or end-to-end Discord latency. Neither trial proves the full 1M advertised maximum or all long-dialogue behavior. Temperature peaked at 62°C and 60°C respectively in these bounded runs.

**Decision:** use 32K with the CPU vision projector as the private development default, and 64K as text-only long work. Development capacity does not grant access to prior rooms or private records. Keep model choice and public deployment behind their own conversation, permissions, and startup checks.

Source weights: [DASLab Qwen4-35B-A3B GSQ-RCO](https://huggingface.co/ISTA-DASLab/Qwen4-35B-A3B-GSQ-RCO-GGUF), IQ3_XXS with the separate Q8_0 lookup. This is measured local evidence, not a claim that another machine or quant will hit these timings.

Run the evidence check:

```sh
node methodology/qwen4-capacity-replay.mjs
```

This checks what the saved receipt actually supports. It does not call the model, deploy Ava, or turn a synthetic success into measured general reliability.
