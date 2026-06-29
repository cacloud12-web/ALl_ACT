#!/usr/bin/env node
/**
 * Fetch Ind AS standards from ICAI indasaccess HTML compendium (2025-2026).
 * Saves extracted text to data/ind-as/sources/
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { htmlToLegalText } from "./lib/legal-text-clean.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const OUT_DIR = join(ROOT, "data", "ind-as", "sources");
const BASE = "https://indasaccess.icai.org/2025-2026/AS/";

const VOLUMES = [
  { id: "volume-I", url: `${BASE}volume-I.html` },
  { id: "volume-II", url: `${BASE}volume-II.html` },
];

async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "CA-CloudDesk/1.0 (legal reference import)" },
  });
  if (!res.ok) throw new Error(`${url} => ${res.status}`);
  return res.text();
}

function parseVolumeIndex(html) {
  const entries = [];
  const re =
    /<h3[^>]*>\s*Ind AS\s+(\d+)\s+([^<]+)<\/h3>[\s\S]*?asb\.html\?a=(\d+)/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    entries.push({
      number: Number(m[1]),
      title: m[2].trim().replace(/\s+/g, " "),
      pageId: m[3],
    });
  }
  return entries;
}

async function main() {
  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

  const manifest = [];
  const seen = new Set();

  for (const vol of VOLUMES) {
    console.log(`Fetching index ${vol.id}...`);
    const html = await fetchHtml(vol.url);
    const entries = parseVolumeIndex(html);
    console.log(`  Found ${entries.length} standards`);

    for (const entry of entries) {
      if (seen.has(entry.number)) continue;
      seen.add(entry.number);

      const pageUrl = `${BASE}asb.html?a=${entry.pageId}`;
      const file = `ind-as-${entry.number}.txt`;
      const outPath = join(OUT_DIR, file);
      if (existsSync(outPath)) {
        const existing = readFileSync(outPath, "utf8");
        if (existing.length >= 1000) {
          console.log(`  Ind AS ${entry.number} skipped (already fetched)`);
          manifest.push({
            number: entry.number,
            title: entry.title,
            pageId: entry.pageId,
            url: pageUrl,
            file,
            chars: existing.length,
          });
          continue;
        }
      }

      console.log(`  Ind AS ${entry.number} (${entry.pageId})...`);
      const pageHtml = await fetchHtml(pageUrl);
      const text = htmlToLegalText(pageHtml);
      if (text.length < 1000) {
        throw new Error(`Ind AS ${entry.number}: extracted text too short (${text.length})`);
      }

      writeFileSync(outPath, text, "utf8");
      manifest.push({
        number: entry.number,
        title: entry.title,
        pageId: entry.pageId,
        url: pageUrl,
        file,
        chars: text.length,
      });
      console.log(`    OK ${text.length} chars`);
    }
  }

  manifest.sort((a, b) => a.number - b.number);
  writeFileSync(join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Done: ${manifest.length} standards saved to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
