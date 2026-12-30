# Gates on a shared machine

Two builds in one checkout clobber each other (a false red), and several test runs across
worktrees can exhaust memory.

## Lock
Every run that executes tests takes one machine-wide lock (`flock`). Compile-only runs need none.
Nothing the run starts may inherit the lock: a build daemon that outlives the run keeps it, and
every later run waits. With `flock <file> <command>`, pass `-o` (`--close`), which closes the
lock's descriptor before the command runs. A script that holds the lock through an open file
descriptor closes it on the command instead (in bash, `9>&-`).

Exit codes, targeted runs and test scope: see `writing-tests`.

## Batched runs
- A worker checks a change with a compile (no lock) and the tests it touches, then commits.
- The lead merges several ready branches and runs one full gate for the batch, then sends each
  failure to the stream best placed to diagnose it (regression or flake, and whose change).
- Do not block on test runs for trivial changes. Queueing dozens of builds on one lock stalls everyone.

## Shared checkout
A gate in a shared checkout also compiles other streams' uncommitted edits. Before committing,
confirm a pass or failure is not caused by files outside your claim.
