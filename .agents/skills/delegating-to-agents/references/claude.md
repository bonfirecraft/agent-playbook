# Claude Code

Check `claude --help` for the flags below and verify access to the exact versioned model. Check [model settings and fallback behavior](https://code.claude.com/docs/en/model-config). Use a fresh top-level process. Do not use a floating alias or a subagent that may inherit the caller's model.

Set the following values by role. File-only tools let the caller run the formatter and tests separately.

| Role | `TOOLS` | `MODE` |
| --- | --- | --- |
| Review or brainstorm | `Read,Glob,Grep` | `default` |
| Implementation in an isolated worktree | `Read,Glob,Grep,Edit,Write` | `acceptEdits` |

Use the [restricted CLI](https://code.claude.com/docs/en/cli-reference) with an explicit tool list. Check that managed settings do not supply a fallback chain, additional writable tools or conflicting hooks. Include required project instructions in the brief.

```bash
(cd "$D" && CLAUDE_CODE_DISABLE_MODEL_ACCESS_FALLBACK=1 claude -p \
  --model "$MODEL" --effort "$EFFORT" --output-format json \
  --restricted --strict-mcp-config --disable-slash-commands \
  --tools "$TOOLS" --permission-mode "$MODE" --permission-prompts none \
  --settings '{"switchModelsOnFlag":false}' \
  < "$RUN/brief.md" > "$RUN/result.json" 2> "$RUN/stderr.log")
```

For worker feedback, repeat with `--resume "$SESSION_ID"` using only that worker's `session_id`. Check the [JSON response](https://code.claude.com/docs/en/headless) for a successful exit, `is_error: false` and a substantive `result`. Inspect the per-model usage, permission denials and diagnostics. Reject model switches, errors or missing work even if the subtype says success.
