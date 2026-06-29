#!/usr/bin/env node
/**
 * Build data/ind-as/ind-as.json from catalog + fetched ICAI source text.
 * Fetch sources: node scripts/fetch-indas-source.mjs
 * Run: node scripts/build-indas.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  formatSectionContent,
  indAsLabel,
  explanationFromContent,
  polishLegalText,
} from "./lib/standard-act-format.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const INDAS_DIR = join(ROOT, "data", "ind-as");
const CATALOG_PATH = join(INDAS_DIR, "catalog.json");
const SOURCES_DIR = join(INDAS_DIR, "sources");
const OUT_PATH = join(INDAS_DIR, "ind-as.json");

const GUIDANCE_BODIES = {
  GM: `The ICAI Compendium of Indian Accounting Standards publishes guidance material together with each Ind AS. This includes Application Guidance (typically Appendix A), implementation guidance derived from IFRS Part B, and other accompanying guidance issued by the Accounting Standards Board.

Guidance material has the same authority as the operative paragraphs when it is included within an Ind AS chapter. It illustrates how requirements apply but does not override or extend the standard unless expressly stated.

In this application, Application Guidance and related appendices are reproduced in full within each Ind AS section under the Appendices headings of the respective standard.`,

  IE: `The ICAI Compendium includes Illustrative Examples for many Ind AS, derived from IFRS illustrative examples. Illustrative Examples accompany, but are not part of, the Ind AS. They illustrate the application of requirements to typical fact patterns and do not add to or override the standards.

Each Ind AS section in this application includes Illustrative Examples where published in the ICAI HTML Compendium, under the Appendices portion of that standard.`,

  BFC: `Ind AS are converged with IFRS Standards. The ICAI Compendium reproduces IFRS Basis for Conclusions (Part C) as comparison appendices explaining the rationale for requirements and the Board's deliberations.

Basis for Conclusions material does not establish requirements. It is included within individual Ind AS chapters in this application where published by ICAI, typically as comparison appendices with IAS or IFRS standards.`,
};

function slugFor(number) {
  return `ind-as-${String(number).toLowerCase()}`;
}

function loadSourceBody(number) {
  const path = join(SOURCES_DIR, `ind-as-${number}.txt`);
  if (!existsSync(path)) {
    throw new Error(`Missing source for Ind AS ${number}: ${path}. Run node scripts/fetch-indas-source.mjs`);
  }
  return readFileSync(path, "utf8");
}

function buildSection(entry, chapterTitle) {
  const label = indAsLabel(entry.number);
  let body;
  if (GUIDANCE_BODIES[entry.number]) {
    body = GUIDANCE_BODIES[entry.number];
  } else {
    body = polishLegalText(loadSourceBody(entry.number));
  }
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
  if (!existsSync(INDAS_DIR)) throw new Error(`Missing ${INDAS_DIR}`);

  const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
  const chapters = [];

  const vol1Title = "VOLUME I: IND AS 101-117";
  chapters.push({
    id: "chapter-ind-as-101-117",
    title: vol1Title,
    sections: catalog.volume1.map((entry) => buildSection(entry, vol1Title)),
  });

  const vol2Title = "VOLUME II: IND AS 1-41";
  chapters.push({
    id: "chapter-ind-as-1-41",
    title: vol2Title,
    sections: catalog.volume2.map((entry) => buildSection(entry, vol2Title)),
  });

  const guideTitle = "GUIDANCE AND SUPPLEMENTARY MATERIAL";
  chapters.push({
    id: "chapter-ind-as-guidance",
    title: guideTitle,
    sections: catalog.guidance.map((entry) => buildSection(entry, guideTitle)),
  });

  const act = {
    act: "Indian Accounting Standards (Ind AS)",
    source: "https://indasaccess.icai.org/asb-publications.html",
    importedAt: new Date().toISOString(),
    chapters,
  };

  writeFileSync(OUT_PATH, JSON.stringify(act));
  const sections = chapters.reduce((n, ch) => n + ch.sections.length, 0);
  const minLen = chapters
    .flatMap((c) => c.sections)
    .filter((s) => !["GM", "IE", "BFC"].includes(String(s.number)))
    .reduce((m, s) => Math.min(m, s.content.length), Infinity);
  console.log(`OK: ${OUT_PATH}`);
  console.log(`   ${chapters.length} chapters, ${sections} standards/sections (shortest Ind AS: ${minLen} chars)`);
}

main();
