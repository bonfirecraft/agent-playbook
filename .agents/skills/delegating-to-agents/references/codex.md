# Codex CLI

Check `codex exec --help` and `codex exec resume --help`. Verify the exact model in the local Codex model catalog (`~/.codex/models_cache.json` when present). Confirm the chosen effort is supported. Reject an unknown or unavailable model.

Use `SANDBOX=read-only` for reviews and brainstorming, or `SANDBOX=workspace-write` only in an implementation worker's worktree. For a read-only run outside a Git repository, add `--skip-git-repo-check`. Ensure `features.multi_agent_v2` does not override `--no-subagents`. Use a trusted configuration with no write-capable integrations for reviews.

```bash
codex exec -C "$D" -m "$MODEL" --effort "$EFFORT" --no-subagents \
  -s "$SANDBOX" --json -o "$RUN/last.md" - \
  < "$RUN/brief.md" > "$RUN/events.jsonl" 2> "$RUN/stderr.log"
```

For worker feedback, use the `thread_id` from that worker's `thread.started` event. Run in its worktree and pin the sandbox on resume.

```bash
(cd "$D" && codex exec resume "$THREAD_ID" -m "$MODEL" --effort "$EFFORT" \
  -c 'sandbox_mode="workspace-write"' --json -o "$RUN/last.md" - \
  < "$RUN/brief.md" > "$RUN/events.jsonl" 2> "$RUN/stderr.log")
```

Require a successful exit, a completed turn and a nonempty `last.md`. Reject `turn.failed` and inspect errors before using the result. Check for a model change or unavailable-model warning.
