# Implementation workers

Use only after the caller and target checks in [the skill](../SKILL.md). Use the selected CLI guide for every invocation.

## Plan and isolate

1. Set `R=$(git rev-parse --show-toplevel)` and `BASE=$(git -C "$R" rev-parse HEAD)`. Outside a Git repo, stop and ask. If `git -C "$R" status --porcelain` is nonempty, ask the user to commit or set their work aside before starting workers. Read-only requests have no clean-tree requirement.
2. Tell the user the split. Run up to four independent units at once in separate worktrees. Schedule units sharing files or depending on earlier changes in a later wave.
3. Use a unique, simple slug for each unit. Run `git -C "$R" worktree add --detach "$W/wt/$slug" "$BASE"` and set `D=$W/wt/$slug`. Later waves start from the integration commit. Follow project setup rules for dependencies. Never install a missing tool without the required approval.
4. Give each worker a file boundary, the formatter and test requirements, and a concrete check that proves its task complete. Include the project rules and any imported instructions inline when the CLI cannot load them. Require a summary of changes, checks and open issues. No destructive commands, other agents, commits or edits outside the assigned scope.

## Review each result

Run the selected worker command in its own directory. Keep a separate run directory and exit status for each process. Start review as soon as each worker finishes.

1. Check the response, then inspect `git -C "$D" status --short` and the full diff, including new files. Check scope, conventions, tests, secrets and debug leftovers. Stage only reviewed paths inside the disposable worktree and inspect `git -C "$D" diff --cached HEAD`.
2. Run the formatter, build and tests in that worktree. If the worker cannot run a check, run it yourself. Fix small issues yourself. For larger fixes, send feedback in a fresh run directory to the same worker session by its exact ID, at most twice. Never resume the most recent session by default.
3. After fixes, recheck and stage the final paths in the worker worktree. Save the result with `git -C "$D" diff --cached --binary HEAD > "$RUN/patch.diff"`.

## Integrate and verify

1. Create one detached integration worktree at `$BASE` with `git -C "$R" worktree add --detach "$W/integrate" "$BASE"`.
2. Apply each reviewed patch there with `git -C "$W/integrate" apply --3way "$RUN/patch.diff"`. Resolve conflicts and run the full formatter, build and tests. Review and stage any resulting fixes there.
3. Before a dependent wave, commit only the reviewed paths in the disposable integration worktree. Use its new HEAD as the next wave's base. Keep the original `BASE` for the final diff.
4. Confirm the original tree is still clean and its HEAD still equals `$BASE`. If either changed, stop and preserve the patches. Otherwise apply without staging:

```bash
git -C "$W/integrate" diff --cached --binary "$BASE" > "$W/combined.diff" &&
git -C "$R" apply --check "$W/combined.diff" &&
git -C "$R" apply "$W/combined.diff"
```

Verify the resulting files, including new files, against the integrated result. Report each unit's changes, fixes, conflicts and check results. Leave the result uncommitted unless asked.

Remove only this run's disposable worktrees after checking every change is accounted for. Preserve unintegrated, unrecognized or unrelated work. Follow the project's cleanup and approval rules.
