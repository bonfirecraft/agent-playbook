#!/usr/bin/env bun
// Checks a repo's project records. Usage: bun check-records.ts [repo root]
// Exit 0: nothing found. Exit 1: problems, one per line as "path:line: message".

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative, sep } from "node:path";

export type Problem = { file: string; line: number; message: string };

const KB = 1024;
const REQUIREMENTS = "docs/requirements";
const INDEX = `${REQUIREMENTS}/README.md`;

// The limits stated in SKILL.md, "Size limits".
type Limit = { file: string; lines?: number; bytes: number };
const LIMITS: Limit[] = [
  { file: ".agents/handoff.md", lines: 120, bytes: 8 * KB },
  { file: ".agents/AGENTS.md", lines: 300, bytes: 16 * KB },
];
const REQUIREMENTS_BYTES = 50 * KB;

// Files whose links are checked, besides everything under docs/requirements.
const RECORD_FILES = [
  ".agents/AGENTS.md",
  ".agents/handoff.md",
  ".agents/todo.md",
  ".agents/questions.md",
];

type Heading = { line: number; anchor: string; feature: boolean };
type Doc = { lines: string[]; code: boolean[]; headings: Heading[]; anchors: Set<string> };

const toPosix = (path: string) => path.split(sep).join("/");

function markdownFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...markdownFiles(path));
    else if (entry.name.endsWith(".md")) found.push(path);
  }
  return found.sort();
}

// The anchor GitHub gives a heading: lower case, punctuation dropped, spaces to hyphens.
export function anchorOf(heading: string): string {
  return heading
    .replace(/\s+#+\s*$/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
    .replace(/ /g, "-");
}

function parse(text: string): Doc {
  const lines = text.split(/\r?\n/);
  const code: boolean[] = [];
  const headings: Heading[] = [];
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fence: string | null = null;

  lines.forEach((line, i) => {
    const mark = line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if (mark) {
      if (fence === null) fence = mark[1][0];
      else if (mark[1][0] === fence) fence = null;
      code[i] = true;
      return;
    }
    code[i] = fence !== null;
    if (code[i]) return;

    for (const id of line.matchAll(/<a\s+(?:id|name)="([^"]+)"/g)) anchors.add(id[1]);

    const heading = line.match(/^#{1,6}\s+(.+)$/);
    if (heading) {
      const base = anchorOf(heading[1]);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      const anchor = count === 0 ? base : `${base}-${count}`;
      anchors.add(anchor);
      headings.push({ line: i + 1, anchor, feature: false });
    } else if (line.startsWith("Depends on:") && headings.length > 0) {
      headings[headings.length - 1].feature = true;
    }
  });
  return { lines, code, headings, anchors };
}

// Inline links on one line, with text inside `code spans` blanked out first.
function linksIn(line: string): string[] {
  const visible = line.replace(/`[^`]*`/g, (span) => " ".repeat(span.length));
  const targets: string[] = [];
  for (const match of visible.matchAll(/\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+"[^"]*")?\s*\)/g)) {
    targets.push(match[1].replace(/^<|>$/g, ""));
  }
  return targets;
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function checkRecords(root: string): Problem[] {
  const problems: Problem[] = [];
  const docs = new Map<string, Doc>();
  const load = (rel: string): Doc | null => {
    if (!docs.has(rel)) {
      const path = join(root, rel);
      if (!existsSync(path) || !statSync(path).isFile()) return null;
      docs.set(rel, parse(readFileSync(path, "utf8")));
    }
    return docs.get(rel)!;
  };

  const requirements = markdownFiles(join(root, REQUIREMENTS)).map((path) =>
    toPosix(relative(root, path)),
  );

  // 1. Size limits.
  const sized: Limit[] = [
    ...LIMITS,
    ...requirements
      .filter((rel) => rel !== INDEX)
      .map((file) => ({ file, bytes: REQUIREMENTS_BYTES })),
  ];
  for (const limit of sized) {
    const path = join(root, limit.file);
    if (!existsSync(path)) continue;
    const bytes = statSync(path).size;
    const lineCount = load(limit.file)!.lines.length;
    if (bytes > limit.bytes) {
      problems.push({
        file: limit.file,
        line: 1,
        message: `${(bytes / KB).toFixed(1)} KB, over the ${limit.bytes / KB} KB limit`,
      });
    } else if (limit.lines !== undefined && lineCount > limit.lines) {
      problems.push({
        file: limit.file,
        line: 1,
        message: `${lineCount} lines, over the ${limit.lines} line limit`,
      });
    }
  }

  // 2. Links resolve: the target exists, and so does the heading a #fragment names.
  const indexed = new Set<string>();
  for (const rel of [...requirements, ...RECORD_FILES]) {
    const doc = load(rel);
    if (!doc) continue;
    doc.lines.forEach((line, i) => {
      if (doc.code[i]) return;
      for (const target of linksIn(line)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/")) continue;
        const hash = target.indexOf("#");
        const pathPart = decode(hash < 0 ? target : target.slice(0, hash));
        const fragment = hash < 0 ? "" : decode(target.slice(hash + 1));
        const targetRel = pathPart === "" ? rel : toPosix(normalize(join(dirname(rel), pathPart)));
        if (targetRel.startsWith("..")) continue;
        if (!existsSync(join(root, targetRel))) {
          problems.push({ file: rel, line: i + 1, message: `link to a missing file: ${target}` });
          continue;
        }
        if (fragment === "" || !targetRel.endsWith(".md")) continue;
        if (!load(targetRel)!.anchors.has(fragment)) {
          problems.push({ file: rel, line: i + 1, message: `link to a missing heading: ${target}` });
        } else if (rel === INDEX) {
          indexed.add(`${targetRel}#${fragment}`);
        }
      }
    });
  }

  // 3. Every feature (a heading whose section has a "Depends on:" line) has an index row.
  if (requirements.length > 0 && !requirements.includes(INDEX)) {
    problems.push({ file: INDEX, line: 1, message: "the feature index is missing" });
  }
  for (const rel of requirements) {
    if (rel === INDEX) continue;
    for (const heading of load(rel)!.headings) {
      if (heading.feature && !indexed.has(`${rel}#${heading.anchor}`)) {
        problems.push({
          file: rel,
          line: heading.line,
          message: `feature has no row in ${INDEX}: #${heading.anchor}`,
        });
      }
    }
  }

  return problems.sort((a, b) =>
    a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line,
  );
}

if (import.meta.main) {
  const root = process.argv[2] ?? ".";
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`not a directory: ${root}`);
    process.exit(2);
  }
  const problems = checkRecords(root);
  for (const problem of problems) {
    console.log(`${problem.file}:${problem.line}: ${problem.message}`);
  }
  if (problems.length > 0) {
    console.log(`${problems.length} problem${problems.length === 1 ? "" : "s"} in the records`);
    process.exit(1);
  }
  console.log("records ok");
}
