#!/usr/bin/env node
/**
 * Build data/irs-409a/irs-409a.json from catalog + fetched source text files.
 * Fetch sources: node scripts/fetch-irs-409a-source.mjs
 * Run: node scripts/build-irs-409a.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { formatSectionContent, explanationFromContent } from "./lib/standard-act-format.mjs";
import { cleanIrsSourceText } from "./lib/clean-irs-text.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const IRS_DIR = join(ROOT, "data", "irs-409a");
const CATALOG_PATH = join(IRS_DIR, "catalog.json");
const OUT_PATH = join(IRS_DIR, "irs-409a.json");

function slugFor(number) {
  return `section-${String(number).toLowerCase().replace(/\./g, "-")}`;
}

function sectionLabel(number) {
  return number === "409A" ? "IRC Section 409A" : `Treas. Reg. Section ${number}`;
}

function loadBody(entry) {
  const path = join(IRS_DIR, entry.sourceFile);
  if (!existsSync(path)) throw new Error(`Missing source: ${entry.sourceFile}`);
  const raw = readFileSync(path, "utf8");
  return cleanIrsSourceText(raw);
}

function buildSection(entry, chapterTitle) {
  const label = sectionLabel(entry.number);
  const body = loadBody(entry);
  const content = formatSectionContent(chapterTitle, label, entry.title, body);
  return {
    number: entry.number,
    title: entry.title,
    slug: slugFor(entry.number),
    chapterTitle,
    content,
    explanation: explanationFromContent(content) || entry.intro || "",
    formerTitle: "",
  };
}

function main() {
  const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));

  const statuteTitle = "IRC SECTION 409A";
  const statuteChapter = {
    id: "chapter-irc-409a",
    title: statuteTitle,
    sections: catalog.statute.map((e) => buildSection(e, statuteTitle)),
  };

  const regTitle = "TREASURY REGULATIONS: SECTION 1.409A-1 THROUGH SECTION 1.409A-6";
  const regChapter = {
    id: "chapter-treas-reg-409a",
    title: regTitle,
    sections: catalog.regulations.map((e) => buildSection(e, regTitle)),
  };

  const act = {
    act: "IRC Section 409A - Nonqualified Deferred Compensation",
    source: catalog.source,
    importedAt: new Date().toISOString(),
    chapters: [statuteChapter, regChapter],
  };

  writeFileSync(OUT_PATH, JSON.stringify(act));
  const sections = act.chapters.reduce((n, ch) => n + ch.sections.length, 0);
  const minLen = act.chapters.flatMap((c) => c.sections).reduce((m, s) => Math.min(m, s.content.length), Infinity);
  console.log(`OK: ${OUT_PATH}`);
  console.log(`   ${act.chapters.length} chapters, ${sections} sections (shortest content: ${minLen} chars)`);
}

main();
