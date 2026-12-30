#!/usr/bin/env bun
// Checks a repo's project records.
// Usage: bun check-records.ts [repo root] [requirements folder, default docs/requirements]
// Exit 0: nothing found. Exit 1: problems, one per line as "path:line: message".
// A "note:" line asks for a look at the handoff and does not change the exit code.
// Exit 2: the check could not run (wrong folder, no records there, an unreadable file).
// Not understood: headings underlined with === or ---, and HTML entities in headings.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, posix, relative, sep } from "node:path";

export type Problem = { file: string; line: number; message: string };

const REQUIREMENTS = "docs/requirements";
const HANDOFF = ".agents/handoff.md";

// Not a limit: past this size a handoff usually holds finished work, so it is worth a look.
// A project whose handoff is still bigger after that look raises it in its conventions file.
const HANDOFF_REVIEW_KB = 20;
const CONVENTIONS = ".agents/AGENTS.md";
const REVIEW_SIZE_LINE = /^\s*(?:[-*]\s+)?`?Handoff review size:\s*(\d+)\s*KB\b/im;

// Files whose links are checked, besides the requirements and .agents/references.
const RECORD_FILES = [
  CONVENTIONS,
  HANDOFF,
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

const withoutMarkup = (text: string) =>
  text
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/(?<![\p{L}\p{N}_])_(.+?)_(?![\p{L}\p{N}_])/gu, "$1");

// The anchor GitHub gives a heading: lower case, punctuation dropped, spaces to hyphens.
export function anchorOf(heading: string): string {
  return heading
    .replace(/\s+#+\s*$/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 === 1 ? part : withoutMarkup(part)))
    .join("")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "")
    .replace(/ /g, "-");
}

function parse(text: string): Doc {
  const lines = text.replace(/\r?\n$/, "").split(/\r?\n/);
  const code: boolean[] = [];
  const headings: Heading[] = [];
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fence: string | null = null;

  lines.forEach((line, i) => {
    // Any indentation: a fence inside a list item is indented with it.
    const mark = line.match(/^\s*(`{3,}(?!.*`)|~{3,})(.*)$/);
    code[i] = fence !== null || mark !== null;
    if (mark && fence === null) fence = mark[1];
    else if (mark && fence !== null && mark[1].startsWith(fence) && mark[2].trim() === "") fence = null;
    if (code[i]) return;

    for (const id of line.matchAll(/<[a-z][a-z0-9]*\s[^>]*?\b(?:id|name)=(?:"([^"]+)"|'([^']+)')/gi)) {
      anchors.add(id[1] ?? id[2]);
    }

    const heading = line.match(/^ {0,3}#{1,6}\s+(.+)$/);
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

const CODE_SPAN = /(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/g;
const INLINE_LINK =
  /\]\(\s*(<[^>]*>|(?:[^()\s]|\([^()\s]*\))+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const LINK_DEFINITION =
  /^ {0,3}\[(?!\^)[^\]]+\]:\s*(<[^>]*>|\S+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*$/g;

// Link targets on one line, inline or as a "[name]: target" definition, outside code spans.
function linksIn(line: string): string[] {
  const visible = line.replace(CODE_SPAN, (span) => " ".repeat(span.length));
  return [...visible.matchAll(INLINE_LINK), ...visible.matchAll(LINK_DEFINITION)].map((match) =>
    match[1].replace(/^<|>$/g, ""),
  );
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export type Report = { problems: Problem[]; records: number; requirements: number };

export function checkRecords(root: string, folder = REQUIREMENTS): Report {
  const index = `${folder}/README.md`;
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

  const markdownIn = (dir: string) =>
    markdownFiles(join(root, dir))
      .map((path) => toPosix(relative(root, path)))
      .filter((rel) => load(rel) !== null);
  const requirements = markdownIn(folder);
  const records = [...RECORD_FILES, ...markdownIn(".agents/references")].filter(
    (rel) => load(rel) !== null,
  );

  const indexed = new Set<string>();
  for (const rel of [...requirements, ...records]) {
    const doc = load(rel)!;
    doc.lines.forEach((line, i) => {
      if (doc.code[i]) return;
      for (const target of linksIn(line)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) continue;
        const hash = target.indexOf("#");
        const pathPart = decode((hash < 0 ? target : target.slice(0, hash)).replace(/\?.*$/, ""));
        const fragment = hash < 0 ? "" : decode(target.slice(hash + 1));
        const fromRoot = pathPart.startsWith("/");
        // A path from the root that is not a document can be an address in the app.
        if (fromRoot && !pathPart.endsWith(".md")) continue;
        const targetRel =
          pathPart === "" ? rel : toPosix(normalize(join(fromRoot ? "." : dirname(rel), pathPart)));
        if (targetRel.startsWith("..")) continue;
        if (!existsSync(join(root, targetRel))) {
          problems.push({ file: rel, line: i + 1, message: `link to a missing file: ${target}` });
          continue;
        }
        const targetDoc = targetRel.endsWith(".md") ? load(targetRel) : null;
        if (fragment === "" || !targetDoc) continue;
        if (!targetDoc.anchors.has(fragment)) {
          problems.push({ file: rel, line: i + 1, message: `link to a missing heading: ${target}` });
        } else if (rel === index) {
          indexed.add(`${targetRel}#${fragment}`);
        }
      }
    });
  }

  if (requirements.length > 0 && !requirements.includes(index)) {
    problems.push({ file: index, line: 1, message: "the feature index is missing" });
  }
  for (const rel of requirements) {
    if (rel === index) continue;
    for (const heading of load(rel)!.headings) {
      if (heading.feature && !indexed.has(`${rel}#${heading.anchor}`)) {
        problems.push({
          file: rel,
          line: heading.line,
          message: `feature has no row in ${index}: #${heading.anchor}`,
        });
      }
    }
  }

  problems.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
  return { problems, records: records.length, requirements: requirements.length };
}

export function handoffNote(root: string): string | null {
  const path = join(root, HANDOFF);
  if (!existsSync(path)) return null;
  const conventions = join(root, CONVENTIONS);
  const raised = existsSync(conventions)
    ? readFileSync(conventions, "utf8").match(REVIEW_SIZE_LINE)
    : null;
  const reviewKb = raised ? Number(raised[1]) : HANDOFF_REVIEW_KB;
  const kb = statSync(path).size / 1024;
  if (kb <= reviewKb) return null;
  return (
    `note: ${HANDOFF} is ${kb.toFixed(1)} KB, over its ${reviewKb} KB review size; ` +
    `take out stale entries, or raise the size in ${CONVENTIONS} if every entry is current`
  );
}

function main(root: string, folder?: string): number {
  const isDirectory = (path: string) => existsSync(path) && statSync(path).isDirectory();
  if (!isDirectory(root)) {
    console.error(`not a directory: ${root}`);
    return 2;
  }
  const where = posix.normalize(toPosix(folder ?? REQUIREMENTS)).replace(/\/$/, "");
  if (folder !== undefined && (where === "." || !isDirectory(join(root, where)))) {
    console.error(`not a requirements folder inside ${root}: "${folder}"`);
    return 2;
  }
  const { problems, records, requirements } = checkRecords(root, where);
  if (records + requirements === 0) {
    console.error(`no project records found in ${root}`);
    return 2;
  }
  for (const problem of problems) {
    console.log(`${problem.file}:${problem.line}: ${problem.message}`);
  }
  const note = handoffNote(root);
  if (note) console.log(note);
  const checked = `${records} files in .agents, ${requirements} in ${where}`;
  if (problems.length > 0) {
    console.log(`${problems.length} problem${problems.length === 1 ? "" : "s"} in the records (${checked})`);
    return 1;
  }
  console.log(`records ok (${checked})`);
  return 0;
}

if (import.meta.main) {
  try {
    process.exitCode = main(process.argv[2] ?? ".", process.argv[3]);
  } catch (error) {
    console.error(`the check could not finish: ${error instanceof Error ? error.message : error}`);
    process.exitCode = 2;
  }
}
