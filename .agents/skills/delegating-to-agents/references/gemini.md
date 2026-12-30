# Gemini through Antigravity CLI

Check `agy --help` and `agy models`. Select an exact standalone model slug for this account. The effort is part of the slug. Compare the underlying model without the effort suffix. Exclude Orchestrator entries because they can hand work to a different model.

Select the role in [models.yaml](../models.yaml) before checking for a match with the caller.

- Reviews and brainstorming use `review.default`. Use `review.carbon` when Carbon is requested.
- Implementation uses `worker.routine` for ordinary changes, `worker.fast` for a request prioritizing speed, and `worker.complex` for complex work. If speed and complexity conflict, ask which takes priority.
- An explicit model or effort takes precedence for the requested role. Resolve the exact slug in the catalog. A Neon caller cannot delegate to Neon at any effort. Ask before switching models.

## Read-only review or brainstorming

Use the [headless stream protocol](https://antigravity.google/docs/cli/headless/) and [session permissions](https://antigravity.google/docs/permissions/). Headless mode alone can allow edits. Require a CLI supporting session-only settings and the deny rules below. For reviews, run from a fresh empty directory and include the scoped diff and relevant source in the brief. Do not give it the working tree. Disable file, command, URL and MCP access for the session.

```bash
mkdir "$RUN/empty" &&
jq -Rs -c '{event:"user",message:{content:.}}' < "$RUN/brief.md" > "$RUN/input.jsonl" &&
(cd "$RUN/empty" && agy --model "$MODEL" --disable-slash-commands \
  --settings '{"permissions":{"deny":["read_file(*)","write_file(*)","command(*)","read_url(*)","execute_url(*)","download_url(*)","mcp(*)"]}}' \
  --input-format stream-json --output-format stream-json \
  < "$RUN/input.jsonl" > "$RUN/events.jsonl" 2> "$RUN/stderr.log")
```

## Implementation

Use the [worker workflow](workers.md). Set `D` to the assigned worktree. Check that the active workspace contains only that worktree, with no extra grants to edit other paths. Stop if the CLI cannot limit edits to that scope. Allow file edits only for this worker. Keep shell commands, URL access and MCP disabled. The caller runs formatting and tests.

```bash
jq -Rs -c '{event:"user",message:{content:.}}' < "$RUN/brief.md" > "$RUN/input.jsonl" &&
(cd "$D" && agy --model "$MODEL" --mode accept-edits --disable-slash-commands \
  --settings '{"permissions":{"deny":["command(*)","read_url(*)","execute_url(*)","download_url(*)","mcp(*)"]}}' \
  --input-format stream-json --output-format stream-json \
  < "$RUN/input.jsonl" > "$RUN/events.jsonl" 2> "$RUN/stderr.log")
```

For feedback, add `--conversation "$CONVERSATION_ID"` using only that worker's `conversation_id`. Confirm the saved project still points to the assigned worktree before resuming. Reuse its worktree, model and permissions with a fresh run directory.

## Check each result

Require a successful exit, the expected `init.cwd`, the requested `init.model`, one terminal `result` event with `result.status` equal to `SUCCESS`, and a substantive `result.response`. Inspect stderr for denied actions or incomplete work even on exit zero. If a reviewer needs more context, provide the missing material within scope. Never remove review restrictions to complete a review.
