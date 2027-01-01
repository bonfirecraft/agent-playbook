---
name: plan-changes
description: "Plans a change to an existing codebase so that no affected place is missed: studies the requirements and the code, finds every feature the change touches or could affect, checks each one separately with helper agents, and writes one plan with open questions. Use only when the user calls this skill by name or asks for the plan-changes workflow, however short the request is."
disable-model-invocation: true
---

# Plan a change

A short request rarely names every place it affects. This workflow finds them before anyone edits code. The result is a plan for the user to read. It changes no code.

Accuracy comes before time and tokens. Do every step in order, for small requests too. Never shorten a step because the change looks simple.

## Who does what

The steps name roles, not models. Fill each role with what your own agent offers.

| Role | Which model | Work |
| --- | --- | --- |
| Lead | The model of this session | Steps 1, 5 and 7: requirements, plan, report. Runs the workflow |
| Task helper | Your agent's normal model for subagents or tasks. The session's model if there is none | Steps 2, 3 and 6: features, checks, review of the plan |
| Light helper | Your agent's fast, lightweight model. The task helper's model if there is none | Step 4: one check each |

- Choose the light model on purpose: look at the models your agent offers for helpers and pick the one it describes as fast, small or affordable, at its default effort. Do this even when the tool suggests inheriting the session's model.
- Use your agent's own helpers. Never start another product's CLI or call another provider for this.
- Every helper starts fresh, without this conversation, and only reads. It sees what its brief says and nothing else.
- Fill in the briefs in [references/briefs.md](references/briefs.md) and send them whole.
- If your agent cannot start helpers, do each brief yourself, one after the other, and write each answer down before you start the next. Tell the user the checks were not independent.

Keep the working notes (features, checks, answers) as files in a private scratch folder outside the repo, so that nothing depends on memory in a long session.

## Steps

### 1. Understand the request and the requirements

1. Write down the user's request word for word. Every helper gets these words, not your version.
2. Read the project's own instructions (`AGENTS.md` or similar) and find its requirements: `docs/requirements/`, or else its specs, docs and README. Read the parts about the features in the request, and follow their `Depends on:` links in both directions.
3. Write a short statement of the change:
   - what works differently afterwards, and for whom;
   - which rules in the requirements it touches, keeps or contradicts;
   - what the request leaves open.
4. Ask the user now only if two readings would lead to different features. Every other open point goes into the plan as a question.

### 2. Find the features

Send one task helper the *Features* brief. It returns the features that change, and every feature that could be affected, each with a decision (`check` or `not affected`) and a reason from the code.

Compare its list with the `Depends on:` links from step 1 and with every other place that uses the same data. Add each feature it left out as `check`. When you doubt a `not affected`, make it `check`.

### 3. Write the checks

Send one task helper the *Checks* brief with the statement and the features. It returns a numbered list. Each check is one specific question about one behaviour, with the files to open first.

Then test the list yourself and add what is missing:

- Every changed feature and every `check` feature has at least one check.
- Every rule from step 1 has a check.
- Every kind of effect in the brief is covered or clearly does not apply.
- Each check asks about the right person and state. For closing a warehouse, "Can a new order still go to a closed warehouse?" does not cover "What happens to orders already waiting there?" Those are two checks.

There is no upper limit. A change across several features usually needs 30 to 40 checks. Merge two checks only when they ask the same thing.

### 4. Answer every check

Send each check to its own light helper with the *One check* brief. Never put several checks in one brief: a helper with a list answers the later ones from guesswork. Run as many at once as your agent and the computer allow, in batches.

Each answer is `must change`, `fine` or `unclear`, with the code that proves it. Save every answer as the helper wrote it, not a summary: the reason often holds what the verdict leaves out. Then:

- Read the reason of every `fine`. When it says that something which works today will be refused, fail, come up empty or show a default text after the change, it is not fine. Make it `must change`, or `unclear` when someone has to decide what should happen instead.
- Count them. Every check number has an answer. Send a missing, failed or unproven one again; after a second failure, answer it yourself.
- Collect every place under "also noticed" that no check covers. Write a check for each and send it the same way. Repeat until nothing new comes up.

### 5. Write the plan

Write it from the answers, not from memory.

- Open the code yourself for every `must change`, for answers that contradict each other, and for every `unclear`. A helper's answer is a lead, not a fact.
- For each `must change`, ask whether the proposed edit really removes the wrong result the check describes. Naming the right file with an edit that leaves the effect in place counts as a miss.
- Follow each new refusal, empty value or default text to the person who meets it. Can they still finish what they could do before? Does the screen tell them the truth? If not, the plan fixes it or asks about it. Listing it as a consequence is a miss.
- Leave a `must change` out only when the code shows it is wrong, and say so under "Checked, no change needed".
- Compare every edit with the project's rules, for example on migrations, permissions and layers. Change the edit when it breaks one.
- An open point becomes a question only when neither the request, the requirements nor the code answers it.

Use the plan format below.

### 6. Have the plan reviewed

Send a fresh task helper the *Review* brief with the request, the statement and the plan, but not the checks or answers. It looks for missed places, edits that do not solve the effect, and broken project rules.

Verify each finding in the code. Fix the plan for those that hold. If a finding adds a feature, write its checks and go through steps 4 to 6 again for that feature.

### 7. Report

Save the plan in the repo's git-ignored `temp/` folder, or outside the repo when `temp/` is not ignored, and give the user the path. In your message, give:

- what will change, in a few sentences;
- the questions, each with the answer you recommend and why;
- the number of checks, and any that stayed open;
- anything you could not do as written here, such as checks without helpers.

Then stop. Start coding only when the user says so.

## Plan format

1. **Goal**: what works differently, and for whom.
2. **Questions**: numbered, each with a recommendation. "None" when there are none.
3. **Changes**: grouped by feature, in the order to build them. For each place: file, function or component, what changes, and what goes wrong without it.
4. **Existing data**: migration or clean-up of what is already stored, or why none is needed.
5. **Requirements to update**: which documents and which sections.
6. **Tests**: the behaviours to prove, one line each.
7. **Checked, no change needed**: each place a reader might expect to change, with the reason.
