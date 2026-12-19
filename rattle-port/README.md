# Herald Rattle migration

This branch keeps the current Node implementation as the reference.
The first proposed Rattle slice gates an opaque handle bound by a trusted
host to one immutable room excerpt. It does not parse messages, infer
approval, copy private drafts, or post to a service. Normal host IDs are
nonzero and unique, invalid or withdrawn rows map to zero, and the host
must resolve handles within the same snapshot. The separate revision
equality check is not a database compare-and-swap.

## Agent workflow

1. Run the checked-in JavaScript oracle against today's implementation:
   `node rattle-port/room-parity.mjs`. Its receipt explicitly says
   `rattleExecuted:false`; a green reference row is not a port result.
2. Under x86-64 Linux with AVX2, `bash rattle-port/toolchain.sh fetch`
   brings in the pinned Anthropic source. `bazel` installs the pinned
   official Bazel with a SHA-256 check; `checker` builds AnTT locally.
3. `bash rattle-port/install-agent.sh` installs a small agent-facing
   command in the project tool prefix. `herald-rattle doctor` inspects
   tool availability, `status` reads a build receipt, `baseline` runs
   reference fixtures, `model` checks a stand-alone AnTT theorem, and
   `room` runs a normal verified Rattle crate build. Neither proof
   command falls back to unproved compilation.
4. On Windows use Ubuntu WSL and `start-pipeline.ps1` to start the
   long-running checker/bootstrap/room pipeline in a hidden local
   process. Its logs are excluded from Git. On Linux run `pipeline.sh`
   in a durable terminal. A lock prevents two bootstraps from modifying
   the same pinned source tree. The branch's first run caps the job count
   and CPU affinity; it may take longer than upstream's reference.

Tools install under `~/.local/share/herald-rattle` by default. They do not
replace global tools or edit the active Herald/Ava deployment. The branch
does not vendor Anthropic sources or prebuilt dependencies.

## What has and has not been checked

- The reference suite exercises the current room API, an independent
  normalization oracle, missing/foreign records, a withdrawn record,
  literal multibyte strings, boundary byte lengths, and invalid aliases.
- The AnTT model, when its checker passes, establishes conditional
  properties of the specification: unequal numeric rooms return no
  handle, and equal rooms return the given handle.
- A passing Rattle crate build is needed to connect the Rattle function
  to the specification. Neither proof establishes that the host assigned
  authentic Discord IDs, gave the correct approval, performed an atomic
  write, or kept an excerpt private after a recipient viewed it.
- There is no full-port or deployment claim. The upstream verifier is
  a research preview; it is not security audited. Its source-to-MIR
  frontend and correspondence to real hardware also carry assumptions.

## Full-port sequence

| Slice | Initial division | Gate before replacing the current module |
| --- | --- | --- |
| Room handoff | Rattle makes decisions on immutable, typed inputs; host retains identity, literal rendering and transport | verified crate, executable parity and concurrent-writer fixtures |
| Room evidence and speaker recall | Rattle selects scoped records and exact source handles | rotation, missing-source, alias collision, cross-room and byte-for-byte parity |
| Workshop | Rattle models revision transitions and quotas; trusted host initially performs file IO | restart, invalid UTF-8, stale edits, contention, and failure-atomicity |
| Project and intent continuity | Rattle models revision and grant transitions; model chooses actions | review anchoring, purpose permissions, cold restart, and real native continuation |
| Ava runtime and Discord adapters | keep native inference and transport in host where needed, with an explicit ABI and separate authority | local and simulated integration first, deployment review separately |

Resources: [upstream bootstrap](
https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md)
and [threat model](
https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md).

Validation note: the standalone model check admitted the two visibility
properties and the two definitions with zero holes using pinned AnTT and
its native natural-number extension. That checks the specification, not
the compiled Rattle function or the host adapter. The full bootstrap was
still running when this was recorded.
