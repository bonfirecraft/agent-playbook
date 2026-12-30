import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { anchorOf, checkRecords } from "./check-records";

let root: string;

function write(rel: string, text: string) {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const messages = (folder?: string) =>
  checkRecords(root, folder).problems.map((p) => `${p.file}:${p.line}: ${p.message}`);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "check-records-"));
  write(".agents/handoff.md", "# Handoff\n\nBranch `main`.\n");
  write(".agents/AGENTS.md", "# Conventions\n");
  write(
    "docs/requirements/README.md",
    [
      "| Feature | What it does |",
      "|---|---|",
      "| [Sign in](access.md#sign-in) | Starts a session |",
      "| [Reset a password by emailed link](access.md#reset-a-password-by-emailed-link) | Sends a link |",
      "",
    ].join("\n"),
  );
  write(
    "docs/requirements/access.md",
    [
      "# Access",
      "",
      "## Sign in",
      "Depends on: nothing.",
      "",
      "## Reset a password by emailed link",
      "Depends on: [Sign in](#sign-in)",
      "",
      "## Why it is this way",
      "Not a feature, so it needs no index row.",
      "",
    ].join("\n"),
  );
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("clean records report nothing", () => {
  expect(messages()).toEqual([]);
});

test("a feature without an index row is reported at its heading", () => {
  write("docs/requirements/billing.md", "# Billing\n\n## Refund an order\nDepends on: nothing.\n");
  expect(messages()).toEqual([
    "docs/requirements/billing.md:3: feature has no row in docs/requirements/README.md: #refund-an-order",
  ]);
});

test("a link to a renamed heading or a deleted file is reported", () => {
  write(
    "docs/requirements/billing.md",
    "# Billing\n\nSee [sign in](access.md#signing-in) and [the old page](gone.md).\n",
  );
  expect(messages()).toEqual([
    "docs/requirements/billing.md:3: link to a missing heading: access.md#signing-in",
    "docs/requirements/billing.md:3: link to a missing file: gone.md",
  ]);
});

test("links in code and links that leave the repo are not checked", () => {
  write(
    "docs/requirements/billing.md",
    [
      "# Billing",
      "",
      "Write `[text](missing.md)` and visit [the site](https://example.com/a#b).",
      "",
      "```",
      "[also not a link](missing.md#x)",
      "## not a heading",
      "```",
      "",
    ].join("\n"),
  );
  expect(messages()).toEqual([]);
});

test("a code block ends only at its own closing fence", () => {
  write(
    "docs/requirements/billing.md",
    [
      "# Billing",
      "````markdown",
      "```bash",
      "## Example",
      "Depends on: [x](missing.md)",
      "```",
      "[still code](missing.md)",
      "````",
      "1. A step:",
      "    ```text",
      "    [code in a list](missing.md)",
      "    ```",
      "[a real link](gone.md)",
    ].join("\n"),
  );
  expect(messages()).toEqual(["docs/requirements/billing.md:13: link to a missing file: gone.md"]);
});

test("links are found with titles, as definitions and from the repo root", () => {
  write(
    ".agents/references/queue.md",
    [
      "[a](gone-1.md 'title') [b](gone-2.md (title)) [c](/docs/gone-3.md) [d](/login)",
      "[e]: gone-4.md \"title\"",
      "[Decision]: use Postgres 18",
    ].join("\n"),
  );
  expect(messages()).toEqual([
    ".agents/references/queue.md:1: link to a missing file: gone-1.md",
    ".agents/references/queue.md:1: link to a missing file: gone-2.md",
    ".agents/references/queue.md:1: link to a missing file: /docs/gone-3.md",
    ".agents/references/queue.md:2: link to a missing file: gone-4.md",
  ]);
});

test("parentheses, queries, code spans and HTML anchors in valid links are understood", () => {
  write("docs/requirements/notes_(old).md", "# Notes\n<h3 id='kept'>Kept</h3>\n");
  write(
    ".agents/todo.md",
    "[a](../docs/requirements/notes_(old).md#kept) [b](../docs/requirements/access.md?plain=1#sign-in) ``[c](`x`.md)``\n",
  );
  expect(messages()).toEqual([]);
});

test("a dangling link file and a folder named like a document do not stop the check", () => {
  symlinkSync(join(root, "nowhere.md"), join(root, "docs/requirements/dangling.md"));
  mkdirSync(join(root, "docs/requirements/folder.md"));
  write(".agents/todo.md", "[folder](../docs/requirements/folder.md#part)\n");
  expect(messages()).toEqual([]);
});

test("requirements in another folder are checked when it is named", () => {
  renameSync(join(root, "docs/requirements"), join(root, "docs/specs"));
  write("docs/specs/billing.md", "# Billing\n\n## Refund an order\nDepends on: nothing.\n");
  expect(messages("docs/specs")).toEqual([
    "docs/specs/billing.md:3: feature has no row in docs/specs/README.md: #refund-an-order",
  ]);
});

function run(...args: string[]) {
  const result = Bun.spawnSync(["bun", join(import.meta.dir, "check-records.ts"), ...args]);
  return { code: result.exitCode, out: result.stdout.toString() + result.stderr.toString() };
}

test("the command says what it checked, and fails when there was nothing to check", () => {
  expect(run(root)).toEqual({
    code: 0,
    out: "records ok (2 files in .agents, 2 in docs/requirements)\n",
  });
  expect(run(root, "docs/specs").code).toBe(2);
  expect(run(root, ".").code).toBe(2);
  expect(run(root, "").code).toBe(2);
  rmSync(join(root, ".agents"), { recursive: true });
  rmSync(join(root, "docs"), { recursive: true });
  expect(run(root).code).toBe(2);
});

test("the command prints each problem and exits 1", () => {
  write(".agents/todo.md", "[a](gone.md)\n");
  expect(run(root)).toEqual({
    code: 1,
    out:
      ".agents/todo.md:1: link to a missing file: gone.md\n" +
      "1 problem in the records (3 files in .agents, 2 in docs/requirements)\n",
  });
});

test("the command exits 2 when it cannot read the records", () => {
  rmSync(join(root, "docs/requirements"), { recursive: true });
  write("docs/requirements", "a file, not a folder");
  const { code, out } = run(root);
  expect(code).toBe(2);
  expect(out).toStartWith("the check could not finish:");
});

test("a big handoff gets a note to look for stale entries, and still passes", () => {
  write(".agents/handoff.md", "x".repeat(20 * 1024));
  expect(run(root).out).not.toContain("note:");
  write(".agents/handoff.md", "x".repeat(22 * 1024));
  expect(run(root)).toEqual({
    code: 0,
    out:
      "note: .agents/handoff.md is 22.0 KB, over its 20 KB review size; " +
      "take out stale entries, or raise the size in .agents/AGENTS.md if every entry is current\n" +
      "records ok (2 files in .agents, 2 in docs/requirements)\n",
  });
});

test("a project can raise the size at which its handoff gets the note", () => {
  write(".agents/AGENTS.md", "# Conventions\n\n- Handoff review size: 30 KB\n");
  write(".agents/handoff.md", "x".repeat(25 * 1024));
  expect(run(root).out).not.toContain("note:");
  write(".agents/handoff.md", "x".repeat(31 * 1024));
  expect(run(root).out).toContain("31.0 KB, over its 30 KB review size");
});

test("requirements without a feature index are reported", () => {
  rmSync(join(root, "docs/requirements/README.md"));
  expect(messages()).toContain("docs/requirements/README.md:1: the feature index is missing");
});

test("a repeated heading gets a numbered anchor, as on GitHub", () => {
  write(
    "docs/requirements/billing.md",
    "# Billing\n\n## Limits\n\n## Limits\n\nSee [the second](#limits-1) and [a third](#limits-2).\n",
  );
  expect(messages()).toEqual([
    "docs/requirements/billing.md:7: link to a missing heading: #limits-2",
  ]);
});

test("anchors drop punctuation and keep hyphens", () => {
  expect(anchorOf("Sign in with the organisation's identity provider")).toBe(
    "sign-in-with-the-organisations-identity-provider",
  );
  expect(anchorOf("`flock` and the [lock](x.md) (shared-machine)")).toBe(
    "flock-and-the-lock-shared-machine",
  );
  expect(anchorOf("_Fast_ <kbd>Ctrl</kbd> and `_raw_` snake_case_name")).toBe(
    "fast-ctrl-and-_raw_-snake_case_name",
  );
});
