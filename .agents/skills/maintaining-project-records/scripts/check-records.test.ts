import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { anchorOf, checkRecords } from "./check-records";

let root: string;

function write(rel: string, text: string) {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const messages = () => checkRecords(root).map((p) => `${p.file}:${p.line}: ${p.message}`);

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

test("a record file over its limit is reported, by size or by line count", () => {
  write(".agents/handoff.md", `# Handoff\n${"x".repeat(9 * 1024)}\n`);
  write(".agents/AGENTS.md", "rule\n".repeat(301));
  write("docs/requirements/access/tokens.md", `# Tokens\n${"x".repeat(51 * 1024)}\n`);
  expect(messages()).toEqual([
    ".agents/AGENTS.md:1: 302 lines, over the 300 line limit",
    ".agents/handoff.md:1: 9.0 KB, over the 8 KB limit",
    "docs/requirements/access/tokens.md:1: 51.0 KB, over the 50 KB limit",
  ]);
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
});
