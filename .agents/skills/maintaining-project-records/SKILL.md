---
name: maintaining-project-records
description: "Keeps project memory in the repo: handoff, todo, questions, requirements documents with the feature index, the README and the rules for parallel agent sessions. Use when a repo has .agents/handoff.md, todo.md or questions.md and a session starts or resumes, a session ends, a feature is added, changed or removed, a README is written, a sub-project closes out, or several sessions run in parallel (lead, workers, claims, merging streams, shared-machine test locks). Use in any repo, with or without those files, when the records are being set up or migrated, or when open work and questions move to a task board."
compatibility: The records check (scripts/check-records.ts) needs Bun.
---

# Maintaining project records

Project memory lives in the repo, not in chat. One
home per kind of fact, updated in the same commit as the change it describes. Git history holds
everything else.

## Layout
```
README.md              for people: what the project is and how to start
AGENTS.md              thin entry point: read order, imports. No rules here.
.agents/AGENTS.md      conventions, hard rules, commands, review checklist
.agents/todo.md        open work only (plus deferred findings and later ideas)
.agents/questions.md   open user questions only
.agents/handoff.md     current state and workstreams, rewritten on every state change
.agents/references/    deep guides to one subsystem, opened on demand
docs/requirements/     one document per product area plus the feature index (or the repo's existing docs location)
docs/plans/            plans for active work only
```
- Root `AGENTS.md` always holds both: a plain sentence saying where to start ("Open
  .agents/AGENTS.md first"), which any agent can follow, and the import `@.agents/AGENTS.md` on a
  line of its own. The import is Claude Code's syntax: with it the rules load by themselves; with
  the sentence alone they load only if the agent acts on it.
- Import nothing else there, and never `@.agents/handoff.md`. An import is read once, when the
  session starts: the whole handoff would load into every session whether its task needs it or
  not, and the loaded copy stays as it was while the file is rewritten on every state change.
- No `CLAUDE.md` beside the root `AGENTS.md`. Claude Code reads a root AGENTS.md only when no
  CLAUDE.md exists in the working directory or above, and never reads files under `.agents/` on its own.
- Reserve `.agents/memories/`, `skills/`, `agents/`, `tasks/`. Never create `.agents/agents.md`: it
  collides with `AGENTS.md` on case-insensitive file systems (Windows, default macOS).
- No ids anywhere (decision, work item, spec section). They point at files that get deleted.
- No worklog, history, learnings or mirror-of-the-code files. Skip speculative files few tools read (such as `llms.txt`).
- Requirements documents are complete enough to rebuild the feature from scratch. Each ends with a
  "Why it is this way" section: current behaviour and reasons, amended in place, no history,
  with accepted costs and rejected alternatives.
- `README.md` covers, in this order: what the project is and who it is for, quick start,
  configuration (a table of settings and their defaults), running it locally (with its ports) and
  running its gates, where the docs are (the feature index), and the licence. Facts another file
  owns are linked, not copied.

## What stays out
Every session loads `.agents/AGENTS.md` and reads the handoff before it does anything, so each
line in them is paid for in every session. No file has a size limit; what belongs in it decides.

- The handoff holds four things only: the branch and its tip, the active workstreams (one row
  each, fields under End of session), the calls waiting on the user, and the active blockers.
  Nothing finished stays in it: no "Merged on this branch" section, no summary of a completed
  wave or round, no dated account of checks that ran. `git log` holds those.
- A handoff over about 20 KB is checked for stale entries; the records check prints a note then.
  Compare each entry with git and with the owning record: is the branch merged or gone, the
  question answered, the blocker cleared? Move any fact that lives only there to its home (table
  below), then delete the entry. The size is a prompt to look, not a limit: entries that are all
  still current stay.
- When the handoff is still over that size after the look, raise the size for the project, so the
  note does not come back until it grows again: write `Handoff review size: 30 KB` on a line of
  its own in `.agents/AGENTS.md`, using the next multiple of 10 above the handoff's size. Never
  raise it without the look. Delete the line once the handoff is back under 20 KB.
- `.agents/AGENTS.md` holds only what is specific to the project. It never copies a global rule
  or a skill; it names the skill. A deep guide to one subsystem goes in
  `.agents/references/<topic>.md`, linked from the rule it belongs to.
- A requirements document that has grown to cover several separate areas is split into
  `docs/requirements/<area>/<subarea>.md` files that replace it. Fix the index rows and
  `Depends on:` links that pointed into it.

## Features
- A feature is the smallest piece of behaviour that makes sense on its own and that a user or
  another feature relies on: "reset a password by emailed link", not "auth". Each feature has its
  own heading in its area's requirements document.
- `docs/requirements/README.md` is the feature index: one table row per feature, with a link to
  its heading and one line on what it does. Read it to find a feature before searching the code.
- A feature's section starts with a `Depends on:` line linking the features it relies on (document
  and heading, no ids). Each link is written once, in the feature that relies on the other. A
  feature that relies on none writes `Depends on: nothing.`, so every feature has the line. To
  find what relies on a feature, search the requirements for links to its heading.
- Before changing a feature's behaviour, find the features that rely on it and check that each
  still holds. One that would break is fixed in the same change or raised with the user.

## Where each fact goes
| Event | Record |
|---|---|
| Behaviour decided or changed | the area's requirements document, reason in "Why it is this way" |
| Chose X over Y | same section: why X, why not Y |
| Feature added, split, merged or removed | its heading, its feature index row, and every `Depends on:` line that links it (parallel streams: the index row is written at integration, see `references/parallel-sessions.md`) |
| A feature starts or stops relying on another | its `Depends on:` line |
| Deferred work or an unfixed finding | todo line only. A deferral is not a decision |
| Work finished | delete its todo line |
| Need user input | questions entry. Ask in the session that raised it |
| User answers | outcome into the owning document or a todo line, then delete the question |
| Agent chose without the user so work could go on | behaviour and reason in the requirements document, as for any choice; in questions, one line per choice that links that section (not a full entry), deleted once the user confirms or changes it |
| User states a durable rule | `.agents/AGENTS.md` and its review checklist |
| Same rule | owed tests to todo, update the affected plan in `docs/plans/`, sweep the code for violations |
| Trap that cost time | a rule in `.agents/AGENTS.md`, or a comment at the code |
| Stream assigned, committed, done, blocked | rewrite its handoff row now (sessions die) |

A question entry holds: what it is and what happens today, a recommendation with its reason,
alternatives with why and why not. No filler cons.

Record a user answer in the user's own words or a close paraphrase. Anything a worker adds
beyond it is labelled as the worker's note, so nobody later reads it as the user's decision.

Before reporting a review finding, check todo and questions. Before planning from a tracked list
of problems, recompute it from the code; records drift.

Documents the user asks for that are not records (research, reviews, analyses) go in one ignored
folder at the repo root (for example `temp/`), never `docs/` or the agent's own config directory.
Tell the user the path. Durable lessons go in
`.agents/AGENTS.md` or the global instructions file, never only in chat or agent memory.

## With a task board
A task board that agents write to (cards for work, questions and decisions, with claims and
environment locks) is used only when `.agents/AGENTS.md` declares one or the user asks for it.
Never set one up, or move records onto one, on your own. Where one is in use, it is the one home
for what it holds.
- Open work, deferred findings and later ideas are cards. So are questions and the user's
  answers. In the table above, read "todo line" and "questions entry" as a card.
- Delete `.agents/todo.md` and `.agents/questions.md` once their entries are on the board. Never
  keep either beside the board as a long form or a mirror: two homes for one fact drift apart.
- A claim is made on the card, so the handoff's workstream rows leave out claimed paths and
  anything else the card holds. They keep the session name and role, the branch or worktree and
  its last gated commit.
- A lock the board provides for an environment replaces a hand-rolled one for it.
- Unchanged: behaviour and its reasons live in the requirements documents, in the same commit as
  the code, and rules live in `.agents/AGENTS.md`. A decision recorded on the board is still
  written into "Why it is this way" before its card closes.
- `.agents/AGENTS.md` names the board and says how a fresh checkout binds to it.

## Cold start
1. Read the root AGENTS.md read order, then `.agents/handoff.md`.
2. Reconcile with git: `git status`, `git log --oneline -5`, `git worktree list`, `git branch -vv`.
   Git wins: fix the handoff first and say what was stale. Stale entries come out whatever the
   file's size.
3. Take the stream the user named. With none named you are the lead (see Parallel sessions).
   Never touch another stream's claimed files while it may be active: ask the user.

Test of the records: start a fresh agent with no chat history, ask what is in flight, what is next
and what is blocked, and compare with the handoff.

## End of session
1. Fold anything durable into its home (table above). Delete finished todo lines and answered questions.
2. Rewrite handoff.md: branch, workstreams (stream, session name and role, branch or worktree,
   last gated commit, claimed paths, state, next step), pending user calls, blockers. Never
   append, and take out what is finished.
3. Run the repo's line-width or format check on every edited record file, and the records check.
4. Commit record changes with the code they describe.
5. Push after a sensible chunk of committed work. Force pushes, PRs and remote branch changes
   other than deleting a merged branch still need the user's go per action.

## Checking the records
From this skill's folder, with the repo root as the argument. When the requirements live outside
`docs/requirements`, name their folder as the second argument:

```bash
bun scripts/check-records.ts <repo root> [requirements folder]
```

It reports, one per line as `path:line: message`, and exits 1 when it finds any:
- a feature (a heading with a `Depends on:` line under it, before any sub-heading) with no row in
  the feature index;
- a link in the requirements documents, the `.agents/` records or `.agents/references/` to a file
  that is gone or a heading that was renamed.

A line starting with `note:` asks for a stale-entry look at a big handoff and does not change the
exit code. Exit 2 means it could not check: a wrong folder, or no records there. The last line
counts the files it read; 0 requirements documents in a repo that has some means the folder is
wrong.

Run it at the end of a session, after a round of merges, and after renaming a heading or splitting
a document. Fix what it reports in the same change. The one exception is a parallel stream: it
leaves the feature index alone, so a missing row or a broken link in the index goes into its ready
report (`references/parallel-sessions.md`). The check does not judge whether the records are true,
so the fresh-agent test under Cold start still applies.

## Other situations
- Sub-project or long-running branch ends: open `references/closeout.md`.
- Setting up records in a new repo, or migrating off decision tables, worklog, history or
  learnings files: open `references/migrating-from-old-model.md`.
- Several sessions in one repo (one lead, named workers; the lead never edits code): open
  `references/parallel-sessions.md`. Before running tests or a gate on a shared machine, open
  `references/shared-machine-gates.md`.
