#!/usr/bin/env node
/**
 * Build data/icai-vs/icai-vs.json from catalog + compendium text.
 * Optional: data/icai-vs/compendium.txt (full ICAI VS 2018 extract)
 * Run: node scripts/build-icai-vs.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  formatSectionContent,
  sectionLabelFor,
  explanationFromContent,
  fixEncoding,
} from "./lib/standard-act-format.mjs";
import { parseIcaivsCompendium } from "./lib/parse-icai-vs-compendium.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const VS_DIR = join(ROOT, "data", "icai-vs");
const CATALOG_PATH = join(VS_DIR, "catalog.json");
const OUT_PATH = join(VS_DIR, "icai-vs.json");
const COMPENDIUM_PATH = join(VS_DIR, "compendium.txt");

function slugFor(number) {
  return `vs-${String(number).toLowerCase()}`;
}

function loadCompendiumSlices() {
  if (!existsSync(COMPENDIUM_PATH)) return {};
  const raw = readFileSync(COMPENDIUM_PATH, "utf8");
  return parseIcaivsCompendium(raw);
}

function buildSectionBody(entry, chapterTitle, slices) {
  const label = sectionLabelFor(entry.number);
  const key = String(entry.number).toUpperCase();
  const slice = slices[key] || slices[entry.number];

  if (slice && slice.length > 200) {
    return formatSectionContent(chapterTitle, label, entry.title, slice);
  }

  return formatSectionContent(chapterTitle, label, entry.title, entry.intro || "");
}

function buildSection(entry, chapterTitle, slices) {
  const content = buildSectionBody(entry, chapterTitle, slices);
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

function buildChapter(id, title, entries, slices) {
  const chapterTitle = fixEncoding(title);
  return {
    id,
    title: chapterTitle,
    sections: entries.map((entry) => buildSection(entry, chapterTitle, slices)),
  };
}

function main() {
  const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
  const slices = loadCompendiumSlices();

  const chapters = [
    buildChapter("chapter-vs-intro", "INTRODUCTION", catalog.introduction, slices),
    buildChapter("chapter-vs-100", "VS 100 SERIES - FRAMEWORK", catalog.framework, slices),
    buildChapter("chapter-vs-200", "VS 200 SERIES - ENGAGEMENT", catalog.engagement, slices),
    buildChapter("chapter-vs-300", "VS 300 SERIES - ASSET-SPECIFIC", catalog.assetSpecific, slices),
  ];

  const act = {
    act: "ICAI Valuation Standards",
    source: catalog.source,
    importedAt: new Date().toISOString(),
    chapters,
  };

  writeFileSync(OUT_PATH, JSON.stringify(act));
  const sections = chapters.reduce((n, ch) => n + ch.sections.length, 0);
  const withText = chapters.reduce(
    (n, ch) => n + ch.sections.filter((s) => s.content.length > 500).length,
    0
  );
  console.log(`OK: ${OUT_PATH}`);
  console.log(`   ${chapters.length} chapters, ${sections} standards (${withText} with full text)`);
}

main();
