# Gates on a shared machine

Two builds in one checkout clobber each other (a false red), and several test runs across
worktrees can exhaust memory.

## Lock
What matters is the result: runs that execute tests take turns on the machine. Compile-only runs
need no turn. How the turn is taken is open. Use the best way available: what the project already
uses, a lock the build tool, test runner or task board provides, or something better that turns up
later. Whatever is used:

- it is one lock for the whole machine, shared by every session. A lock per checkout lets two
  worktrees test at once. Write the choice in the project's `.agents/AGENTS.md`
- it frees itself when the run ends or crashes
- nothing the run starts keeps it: a build daemon that outlives the run would hold it, and every
  later run waits

With nothing better at hand, an exclusive lock on one agreed file is one way that works:

| System | One way to take the lock |
|---|---|
| Linux, WSL | `flock -o <file> <command>` |
| macOS (no `flock` command) | the Python wrapper below |
| Windows (no `flock` command) | the PowerShell block below |

**Linux and WSL.** `-o` (`--close`) closes the lock's descriptor before the command runs;
without it the command and everything it starts inherit the lock. A script that holds the lock
through an open file descriptor closes it on the command instead (in bash, `9>&-`).

**macOS.** Save as `lock-run.py` and run `python3 lock-run.py <file> <command...>`. It waits for
the lock, runs the command and exits with its exit code; the lock goes when the wrapper exits.

```python
import fcntl, os, subprocess, sys

fd = os.open(sys.argv[1], os.O_RDWR | os.O_CREAT, 0o644)  # not inherited by the command
fcntl.flock(fd, fcntl.LOCK_EX)  # waits for the lock
sys.exit(subprocess.run(sys.argv[2:]).returncode)
```

**Windows.** A file opened with sharing `None` cannot be opened by anyone else, and the open
fails instead of waiting, so retry. .NET does not pass the handle to child processes. Give the
lock file's full path; its folder must exist.

```powershell
$lock = $null
while (-not $lock) {
  try { $lock = [System.IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
  catch [System.IO.DirectoryNotFoundException] { throw }   # waiting would never end
  catch [System.IO.IOException] { Start-Sleep -Seconds 2 }
}
try { & $gate } finally { $lock.Dispose() }   # $gate: a script block that runs the gate
exit $LASTEXITCODE   # the exit code of the last program the gate ran
```

Exit codes, targeted runs and test scope: see `writing-tests`.

## Batched runs
- A worker checks a change with a compile (no lock) and the tests it touches, then commits.
- The lead merges several ready branches and runs one full gate for the batch, then sends each
  failure to the stream best placed to diagnose it (regression or flake, and whose change).
- Do not block on test runs for trivial changes. Queueing dozens of builds on one lock stalls everyone.

## Shared checkout
A gate in a shared checkout also compiles other streams' uncommitted edits. Before committing,
confirm a pass or failure is not caused by files outside your claim.
