# Qwen4 delivery calibration

Changing the model exposed a transport mismatch. Qwen4 sometimes copied the relay's input envelope into its answer. On another test, the current and lower-temperature arms both returned good prose inside an unexpected reply envelope. The older validator accepted those as user-visible chat.

| Observed shape | Required delivery behavior |
| --- | --- |
| Internal conversation envelope, with or without trailing prose | Withhold it; permit one bounded request for a plain reply |
| Exact Qwen4 reply object, or one well-formed Ava row | Extract only the reply text; still run normal finish, privacy and garble checks |
| Exact Ava speaker row | Extract only its text; reject a different identity or unknown fields |
| Ordinary prose or user-requested JSON | No automatic unwrapping |
| Unknown speaker, malformed reply envelope, or nested echo | Do not extract or deliver it |

The extraction allowlist is deliberately narrow. This isn't a general JSON parser for user-facing chat. It grants no new memory or access. A second malformed answer stays withheld. No messages, recordings or local paths from live chats are in this replay.

Run the portable check:

```sh
node methodology/qwen4-transport-replay.mjs
```

The replay covers six observed failure shapes in sanitized synthetic form and four neighboring controls. It does not run a model or certify open-ended reasoning. A separate owner-chat comparison holds the model fixed and changes sampling or message packing. A crisp quote can still infer motives, dodge the requested artifact, or hit the token cap. Those are distinct from delivery.

## Matched model-side calibration

Eight synthetic owner-chat prompts ran against the same live-profile Qwen4 backend, in three rotated arms. The run stopped at the predeclared third timeout across 24 calls. "Reached stop" means the model reached a stop token, not that the answer was correct or clean.

| Arm | Reached stop | Capped | Timed out |
| --- | ---: | ---: | ---: |
| Existing packet and sampling | 6/8 | 0 | 2 |
| Packet with lower temperature and adjusted repetition | 7/8 | 0 | 1 |
| Alternating roles with focused follow-through cue and same lower-temperature settings | 7/8 | 1 | 0 |

The native-role arm produced the only complete long response within this test's 13.5-second budget, but capped a concrete example and asserted an unsupported choice behind a room going quiet. The temperature and packing changes did not earn deployment. Windows also reached 96–98% committed memory with paging: no thermal or throughput equivalence is claimed from this run.

The qualified live profile is **Qwen4 32K with vision**, with no alternative-model fallback. The startup run passed 18 existing private checks and a new local image test before reopening the same Discord channel. No checks posted messages. The 64K text-only target remains a private development profile.
