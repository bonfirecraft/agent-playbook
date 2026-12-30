# OpenCode for a named model

Use this route for an explicit OpenCode request or a named model outside the native routes. A failed native request stays on its original route. No default provider or model is implied.

## Select the target

- Find `opencode` on PATH or check `$HOME/.opencode/bin/opencode`. Check `--version`, `run --help`, `models --help` and `session export --help`. The commands below use OpenCode v2.7.0, Bash and jq.
- Require an exact [provider/model](https://opencode.ai/docs/models/) from the available catalog. If the user gave only a model, resolve it only when there is one unambiguous approved provider. Otherwise ask before sending the brief. Use a supported `#variant` suffix only when requested. Set `MODEL` to the full selection.
- Resolve any [provider mapping](https://opencode.ai/docs/providers/) from the catalog ID to the upstream `modelID` and deployment. Compare the underlying model and version to the caller before sending anything. An alias, different endpoint or variant cannot make the same model eligible. Stop on an opaque mapping or automatic substitution.

## Prepare a private run

Use one fresh Bash shell per run. Set `ROLE=review` or `ROLE=worker`. For a review, include the sanitized diff and supporting source in the brief. The reviewer receives no tools. For a worker, use the [assigned worktree](workers.md) as `D`. Write `$RUN/scope.json` with arrays of exact, worktree-relative file paths, for example `{"read":["src/input.ts"],"edit":["src/output.ts"]}`. Edited files are also readable. Exclude secrets, directory grants, globs, symlinks, paths outside the worktree and Git metadata. The caller runs commands and tests.

```bash
set -eu
OC=$(command -v opencode || printf '%s' "$HOME/.opencode/bin/opencode")
test -x "$OC"
case "$ROLE" in
  review) D="$RUN/empty"; mkdir "$D"; scope='{"read":[],"edit":[]}' ;;
  worker) scope=$(jq -ce . "$RUN/scope.json") ;;
  *) exit 1 ;;
esac
cd "$D"
OPENCODE_CONFIG_CONTENT=$(jq -cn --argjson scope "$scope" '
  def grant($action): {action:$action, resource:., effect:"allow"};
  {
    share:"disabled", formatter:false,
    policies: (["mcp.use","plugin.use","skill.use"] | map({action:.,resource:"*",effect:"deny"})),
    agents: {"playbook-delegate": {
      mode:"primary", description:"One explicitly delegated task",
      permissions: ([{action:"*",resource:"*",effect:"deny"}]
        + (($scope.read + $scope.edit) | unique | map(grant("read")))
        + ($scope.edit | map(grant("edit"))))
    }}
  }')
export OPENCODE_CONFIG_CONTENT OPENCODE_DISABLE_PROJECT_CONFIG=1
"$OC" debug agents --standalone > "$RUN/agents.json"
"$OC" models --standalone > "$RUN/models.txt"
```

Check the catalog and inspect the resolved `playbook-delegate` [permissions](https://opencode.ai/docs/permissions/) before proceeding. Require the deny-all rule followed only by the intended file grants and any further restrictions. Confirm the [policies](https://opencode.ai/docs/policies/) apply and no additional instructions, plugins or settings can expand the scope. Stop if the CLI ignores the temporary configuration. Never use `--auto` or grant directory-wide edits.

## Run and verify

In the same shell, use a fresh session. For worker feedback only, add `--session "$SESSION_ID"` after verifying the exact ID belongs to that worker, directory and model. An unknown ID can create a new session.

```bash
"$OC" run --standalone --agent playbook-delegate --model "$MODEL" \
  --format json --title "Delegated task" \
  < "$RUN/brief.md" > "$RUN/events.jsonl" 2> "$RUN/stderr.log"
SESSION_ID=$(jq -ers '
  if any(.[]; .type=="error" or (.type=="tool_use" and .part.state.status!="completed"))
  then error("Inspect failed tool or session")
  else [.[].sessionID | select(. != null)] | unique |
    if length==1 then .[0] else error("Expected one session") end
  end' "$RUN/events.jsonl")
"$OC" session export --standalone "$SESSION_ID" --sanitize > "$RUN/session.json"
```

Check the exit status and stderr. Require a completed final step and substantive `text` events in `part.text`. Inspect tool calls against the assigned scope. A session can succeed after a denied edit.

Check the sanitized export for the expected `info.id`, `info.agent` and `info.outcome` of `succeeded`. Compare `info.model` and every assistant message's `model` against the requested provider, ID and variant (`providerID`, `id`, `variant`). Reject missing or conflicting evidence. These fields confirm OpenCode's selection. They cannot independently verify a provider's deployment.
