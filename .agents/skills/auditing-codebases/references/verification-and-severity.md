# Verification, falsification and severity calibration

Open before writing or verifying an audit report. Every finding that reaches the user clears the gates below.

## Falsification checklist

Run this on every candidate finding before keeping it:

1. **Trace the state machine by hand.** Write out exact variable values, lock acquisitions, atomic transitions and return points at each step of the trigger. If a step is impossible under the actual synchronisation, drop the finding. Conversely, when downgrading or dismissing a bug as rare or self-healing, trace boundary states (zero, one, empty, full) to confirm recovery is actually guaranteed.
2. **Check callers, siblings and outer guards.** Look one level up and sideways: does an outer framework enforce request limits, reset deadlines between requests, isolate errors per item or handle the same path consistently elsewhere?
3. **Search tests, comments and docs for design intent.** Search tests and docs for the symbol, option or behaviour. A behaviour pinned by a named test or documented as a trade-off is usually an intentional design choice rather than an oversight: cite the test or doc, understand why it was chosen, and frame a real downside as a design trade-off (or as a deliberate choice carrying real risk if it breaks a security or data-safety invariant). Comments and test helpers are evidence of project intent only, never of how an external specification, library or metric behaves.
4. **Verify external and runtime behaviour, never guess.** Never assume how a specification, third-party library, stdlib server, database driver, query planner, or runtime or OS metric behaves from memory, a code comment or a hand-written test helper. Read its source or docs, check the resolved version in the lockfile, or run a small probe. For runtime and container metrics, check what the counter includes (cgroup `memory.current` counts reclaimable page cache `inactive_file`; runtime total-CPU counters can include idle time), when it updates, and whether a process parallelism cap (such as `GOMAXPROCS`) sits below the container CPU quota.
5. **Check dependency floors before recommending version drops.** Check transitive module, lockfile or build-descriptor requirements before saying a project can lower its language or runtime version.
6. **Check both directions on parity and shared state.** If implementation A accepts input X and B rejects it, also check what B accepts that A rejects. When two implementations or two deployed versions share stored data, a queue or a wire format, check both directions (A writes -> B reads and B writes -> A reads). Compare mirrored scripts, schemas or configs programmatically (diffs or scripts), not by eye.
7. **Check the proposed fix for regressions.** Trace the fix against existing tests, contracts and concurrency invariants. If the fix breaks a tested workload, changes a documented contract or reopens a race, redesign or narrow it before recommending it.
8. **Check contract and threat boundaries.** Do not treat stored data the project's own code cannot write (`building-backends`) or an unrealistic attacker (`securing-applications`: name the attacker and the step they take) as a bug.
9. **Separate hot and cold paths on performance claims.** Distinguish per-request or per-item hot paths from startup, periodic ticks or admin queries, check realistic `N`, and measure non-obvious performance claims or fixes with a benchmark before presenting them as wins.

## Live verification when permitted and available

- **Trust boundary first.** Only run probes on code the user already trusts and runs. Never execute build scripts, tests or probes on an untrusted third-party repository without the user's go (`~/.agents/AGENTS.md`, Safety).
- **Reproduce Critical and High claims when runnable.** On a trusted repo where the language toolchain is installed and execution is permitted, do not leave Critical or High behavioural, concurrency, protocol or parser claims purely static. Reproduce them with a small, isolated probe (for example a scratch copy, a temporary test outside the repo or a compiler overlay such as `go test -overlay`) without modifying the working tree.
- **Test proposed fixes the same way.** For Critical and High bugs you reproduced live, validate the proposed fix against the same probe: a fix that looks right on paper (such as adding a limit or wrapper at one layer) can still fail under real runtime mechanics.
- **Keep probes bounded.** Do not install tools, stand up heavy external infrastructure or stall when execution is blocked by a read-only sandbox, missing runtime or unavailable external service. State the limit in Verification scope and keep the finding static.
- **Clean up.** Remove temporary scratch binaries and probe caches when finished (`~/.agents/instructions/environment.md`).
- **Disclose scope up front.** Open the report with a **Verification scope** section stating what was executed (and how) versus what was checked by reading code only (and why).
- **Tag every finding with one verification basis:**
  - **Reproduced live**: command or isolated probe ran and observed the failure.
  - **Verified in source**: full code path, callers, guards and tests traced statically without running a probe (for Critical or High findings, state why it was not executed).
  - **Unverified**: cannot confirm from source or execution (for example, depends on unavailable dependency source, runtime behaviour or external environment); never present as a confirmed bug.

## Severity calibration

Rate severity by practical impact in realistic deployments, not theoretical worst-case framing.

| Severity | Bar to clear | Does not qualify |
|---|---|---|
| **Critical** | Exploitable, data-corrupting or crashing in default or standard production configurations under realistic input or normal failure modes, with high blast radius and no mitigating guard. | Requires rare non-default tuning with narrow blast radius, a contract-violating caller or plugin, stored data the code cannot write or an attacker who already holds host or config secrets. |
| **High** | Real reliability, security or availability bug reachable in supported configurations (including default operational or API surfaces) with clear user or operator impact (such as remote denial of service, unrecovered hang, silent data or task loss, or mixed-version cluster breakage). | Bounded performance suboptimality, missing defence-in-depth on an already-mitigated surface or narrow microsecond races with benign recovery. |
| **Medium** | Real bug, interop defect or scaling flaw under specific conditions (non-default settings, container or deployment edge cases, sustained load or missing observability on failure paths). | Pure micro-optimisations, style nits or unsupported-feature requests. |
| **Low** | Cheap hygiene fix, narrow race with self-healing recovery, minor validation inconsistency or doc drift. | Unverified speculation, or defensive checks for stored data the code cannot write. |
| **Opinion / Strategic** | Architecture, dependency choice, API ergonomics, missing features or benchmarks. Keep strictly separate from bugs. | Mixing product opinions into bug severity counts. |

## Verdict labels when verifying another audit

When checking an existing audit report, assign one label per claim and cite the exact file, test or probe behind it:

| Verdict | Meaning |
|---|---|
| **CONFIRMED** | Real issue, and the reported severity and mechanism are accurate. |
| **REAL BUT OVERSTATED** | Real mechanism, but severity, frequency or blast radius is inflated; state the revised severity and why. |
| **REAL BUT UNDERSTATED** | Real issue, but true impact, blast radius or root cause is worse than reported; state the revised severity and mechanism. |
| **WRONG** | Misreads the code, runtime or library; cite the exact guard, test or probe that disproves it. |
| **ALREADY HANDLED** | Existing code, tests or docs already cover the case. |
| **OPINION** | Valid design or product suggestion, not a bug. |
| **CAN'T TELL** | Requires a toolchain, environment or runtime evidence unavailable here. |

Falsification works both ways: flag inflated or false claims, and also flag understated bugs or proposed fixes that are incomplete or introduce regressions.

## Report shape

Structure an audit report so the reader can judge evidence before acting:

1. **Verification scope.** Commands and probes run versus read-only areas and why.
2. **Summary.** Calibrated counts per severity (keeping Opinion / Strategic separate from bug counts) and the few findings that matter most.
3. **Findings**, ordered most severe first. Each finding carries: severity, verification basis, file and line citations, exact trigger trace, practical impact and a regression-checked fix (or design trade-off note).
4. **Opinions and strategic notes.** Listed apart from bugs.
