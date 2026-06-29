#!/usr/bin/env node
/**
 * Data integrity verification for CA CloudDesk / ALL ACT.
 * Run: node tests/verify-data.mjs
 * Does not modify any files or PDFs.
 */
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA = join(ROOT, "data");
const FORMS = join(ROOT, "FORM_OF_ALL_ACT");

let failures = 0;
let warnings = 0;

function fail(msg) {
  failures += 1;
  console.error(`FAIL: ${msg}`);
}

function warn(msg) {
  warnings += 1;
  console.warn(`WARN: ${msg}`);
}

function pass(msg) {
  console.log(`OK: ${msg}`);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    fail(`Cannot read JSON: ${path} — ${e.message}`);
    return null;
  }
}

function countSections(act) {
  if (!Array.isArray(act?.chapters)) return { chapters: 0, sections: 0 };
  return {
    chapters: act.chapters.length,
    sections: act.chapters.reduce((n, ch) => n + (ch.sections?.length || 0), 0),
  };
}

function verifyActsIndex() {
  const index = readJson(join(DATA, "acts-index.json"));
  if (!index?.acts) return;

  let checked = 0;
  for (const [key, entry] of Object.entries(index.acts)) {
    if (entry.available === false || !entry.file) continue;
    const filePath = join(ROOT, entry.file);
    if (!existsSync(filePath)) {
      fail(`Missing act file for ${key}: ${entry.file}`);
      continue;
    }
    const act = readJson(filePath);
    if (!act?.act) {
      fail(`Invalid act structure: ${entry.file}`);
      continue;
    }
    const stats = countSections(act);
    if (entry.chapters != null && stats.chapters !== entry.chapters) {
      fail(`${key}: chapters ${stats.chapters} !== index ${entry.chapters}`);
    }
    if (entry.sections != null && stats.sections !== entry.sections) {
      fail(`${key}: sections ${stats.sections} !== index ${entry.sections}`);
    }
    checked += 1;
  }
  pass(`Acts index vs JSON — ${checked} acts checked`);
}

function verifySectionForms() {
  const path = join(DATA, "section-forms.json");
  if (!existsSync(path)) {
    warn("section-forms.json missing (optional)");
    return;
  }
  const forms = readJson(path);
  if (!forms || typeof forms !== "object") {
    fail("section-forms.json invalid");
    return;
  }
  pass("section-forms.json loads");
}

function verifyManifestPdfs() {
  if (!existsSync(FORMS)) {
    warn("FORM_OF_ALL_ACT folder missing (optional — forms panel uses section-forms.json)");
    return;
  }
  const manifestPath = join(FORMS, "manifest.json");
  if (!existsSync(manifestPath)) {
    warn("FORM_OF_ALL_ACT/manifest.json missing (optional)");
    return;
  }
  const manifest = readJson(manifestPath);
  if (!manifest?.acts) {
    fail("FORM_OF_ALL_ACT/manifest.json missing acts");
    return;
  }

  let pdfTotal = 0;
  let pdfMissing = 0;
  let refTotal = 0;
  let refMissing = 0;

  for (const actEntry of Object.values(manifest.acts)) {
    for (const sec of Object.values(actEntry.sections || {})) {
      if (sec.sectionPdf?.path) {
        pdfTotal += 1;
        if (!existsSync(join(FORMS, sec.sectionPdf.path))) pdfMissing += 1;
      }
      for (const form of sec.forms || []) {
        if (form.path) {
          pdfTotal += 1;
          if (!existsSync(join(FORMS, form.path))) pdfMissing += 1;
        }
      }
    }
    for (const ref of actEntry.referenceForms || []) {
      if (ref.path) {
        refTotal += 1;
        if (!existsSync(join(FORMS, ref.path))) refMissing += 1;
      }
    }
  }

  if (pdfMissing) fail(`Manifest section PDFs missing: ${pdfMissing} / ${pdfTotal}`);
  else pass(`Manifest section PDFs — ${pdfTotal} paths exist`);

  if (refMissing) fail(`Manifest reference PDFs missing: ${refMissing} / ${refTotal}`);
  else pass(`Manifest reference PDFs — ${refTotal} paths exist`);
}

function verifyRequiredAssets() {
  const required = [
    "index.html",
    "app.js",
    "styles.css",
    "vendor/jspdf.umd.min.js",
    "images/logo-ca-clouddesk.png",
  ];
  for (const rel of required) {
    if (!existsSync(join(ROOT, rel))) fail(`Missing required asset: ${rel}`);
  }
  pass("Core app assets present");
}

function verifyAppJsSyntax() {
  try {
    execSync(`node --check "${join(ROOT, "app.js")}"`, { stdio: "pipe" });
    pass("app.js syntax valid");
  } catch (e) {
    fail(`app.js syntax error: ${e.stderr?.toString() || e.message}`);
  }
}

function verifySecurityPatterns() {
  const appJs = readFileSync(join(ROOT, "app.js"), "utf8");
  const checks = [
    { name: "esc() helper", pattern: /function esc\s*\(/ },
    { name: "safeHref() helper", pattern: /function safeHref\s*\(/ },
    { name: "sanitizeChatMessage()", pattern: /function sanitizeChatMessage\s*\(/ },
    { name: "fetchWithRetry()", pattern: /function fetchWithRetry\s*\(/ },
    { name: "section body uses textContent", pattern: /getElementById\("section-body"\)\.textContent/ },
  ];
  for (const { name, pattern } of checks) {
    if (!pattern.test(appJs)) fail(`Security/reliability pattern missing: ${name}`);
    else pass(`Pattern present: ${name}`);
  }

  if (/innerHTML\s*=\s*related\.map\(\(s\)\s*=>\s*`\s*[\s\S]*data-number="\$\{s\.number\}"/m.test(appJs)) {
    fail("Unescaped data-number in related panel HTML");
  } else {
    pass("Related panel data-number escaping");
  }
}

function main() {
  console.log("CA CloudDesk — verification suite\n");
  verifyRequiredAssets();
  verifyAppJsSyntax();
  verifySecurityPatterns();
  verifyActsIndex();
  verifySectionForms();
  verifyManifestPdfs();

  console.log(`\n--- Summary: ${failures} failure(s), ${warnings} warning(s) ---`);
  process.exit(failures > 0 ? 1 : 0);
}

main();
