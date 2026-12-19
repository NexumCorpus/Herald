# Verified gain: corrected deadlines in usable drafts

In the old path, noticing a corrected day did not reliably put it into the deliverable. This narrow path separates the two jobs: resolve a single explicit replacement weekday, then let the model write a brief draft. Check that the result states that weekday as the deadline. A stale or competing weekday, a question, or a negated deadline cannot count as a draft. This is advisory text only: it never sends the draft, changes a calendar, reads earlier private turns, or changes public or guest routing.

## Evidence

With the same local model, one fixed seed per input, and four synthetic cases (one reproduced defect, three new fixtures), the baseline produced **0/4** complete drafts under the check; the bounded route produced **4/4**. Baseline responses included advice about what to say, two dates, and a promise to send or update something. Some contained the right day; that alone is not the task. Paired local mean request times, excluding startup, were roughly **3.2 s** and **0.54 s**. Small synthetic evidence only; not a general latency benchmark.

```sh
node --test methodology/deadline-draft.test.mjs
node methodology/deadline-draft-replay.mjs
```

The replay re-scores the saved literal draft comparison. It does not call a model, contact Discord, or prove broad conversation quality. Ambiguous updates and unsupported cases remain on the existing path. Only a separately qualified canary may enable the route.

## Transfer: exact time and named room

The same extraction-plus-verification pattern was tested on two corrected clock times and two changed meeting locations, all synthetic. The original path produced 0/4 sendable drafts under the same check. It dropped a.m./p.m., included the stale room, or promised another step. The bounded path produced 4/4, retaining the exact time including meridiem or the single corrected room. Ambiguous times, competing rooms, and mixed field updates do not enter the checked route. This evidence covers a narrow drafting capability, not open-ended interpretation.

```sh
node --test methodology/correction-atoms.test.mjs
node methodology/correction-atoms-replay.mjs
```
