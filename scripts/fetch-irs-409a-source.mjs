#!/usr/bin/env node
/**
 * Fetch IRC Section 409A and Treas. Reg. Section 1.409A-1 through 1.409A-6 from Cornell LII.
 * Saves raw text to data/irs-409a/sources/
 */
import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { htmlToLegalText } from "./lib/legal-text-clean.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_DIR = join(ROOT, "data", "irs-409a", "sources");

const SOURCES = [
  {
    id: "409A",
    url: "https://www.law.cornell.edu/uscode/text/26/409A",
    title: "IRC Section 409A - Nonqualified deferred compensation plans",
  },
  {
    id: "1.409A-1",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-1",
    title: "Definitions and covered plans",
  },
  {
    id: "1.409A-2",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-2",
    title: "Deferral elections and transfers",
  },
  {
    id: "1.409A-3",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-3",
    title: "Permitted payments",
  },
  {
    id: "1.409A-4",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-4",
    title: "Prohibited distributions and acceleration",
  },
  {
    id: "1.409A-5",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-5",
    title: "Special rules and exemptions",
  },
  {
    id: "1.409A-6",
    url: "https://www.law.cornell.edu/cfr/text/26/1.409A-6",
    title: "Exclusions from coverage",
  },
];

function extractCornellContent(html) {
  let s = html;
  const contentMatch = s.match(/<div[^>]*id="content"[^>]*>([\s\S]*?)<div class="subnav bottom"/i);
  if (contentMatch) s = contentMatch[1];
  else {
    const tabMatch = s.match(/<div[^>]*tabcontent[^>]*>([\s\S]*?)<\/div>\s*<\/div>\s*<div class="subnav"/i);
    if (tabMatch) s = tabMatch[1];
  }
  return htmlToLegalText(s);
}

async function fetchSource(src) {
  console.log(`Fetching ${src.id}...`);
  const res = await fetch(src.url, {
    headers: { "User-Agent": "CA-CloudDesk/1.0 (legal reference import)" },
  });
  if (!res.ok) throw new Error(`${src.url} => ${res.status}`);
  const html = await res.text();
  const text = extractCornellContent(html);
  const minLen = src.id === "1.409A-4" || src.id === "1.409A-5" ? 20 : 500;
  if (text.length < minLen) throw new Error(`${src.id}: extracted text too short (${text.length})`);
  return { ...src, text };
}

async function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

  const manifest = [];
  for (const src of SOURCES) {
    const result = await fetchSource(src);
    const path = join(OUT_DIR, `${result.id.replace(/\./g, "-")}.txt`);
    writeFileSync(path, result.text, "utf8");
    manifest.push({
      id: result.id,
      title: result.title,
      url: result.url,
      file: `sources/${result.id.replace(/\./g, "-")}.txt`,
      chars: result.text.length,
    });
    console.log(`  OK ${result.id} (${result.text.length} chars)`);
  }

  writeFileSync(join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Done: ${manifest.length} sources saved to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
