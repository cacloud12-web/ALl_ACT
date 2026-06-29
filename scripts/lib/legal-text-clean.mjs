/**
 * Clean legal / compendium text: encoding, PDF/HTML artifacts, navigation junk.
 */

export function fixEncoding(text) {
  return String(text || "")
    .replace(/\uFFFD/g, "")
    .replace(/\u00EF\u00BF\u00BD/g, "")
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\u202F/g, " ")
    .replace(/\u200B/g, "")
    .replace(/\uF0B7/g, "-")
    .replace(/[^\S\n]+/g, " ")
    .trim();
}

export function joinBrokenLines(text) {
  const lines = text.split("\n");
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    let line = lines[i];
    while (i + 1 < lines.length && line.trimEnd().endsWith("-")) {
      line = `${line.trimEnd().slice(0, -1)}${lines[++i].trimStart()}`;
    }
    while (
      i + 1 < lines.length &&
      line &&
      !/[.!?:;)\]]$/.test(line.trim()) &&
      /^[a-z(]/.test(lines[i + 1].trim())
    ) {
      line = `${line.trimEnd()} ${lines[++i].trimStart()}`;
    }
    out.push(line);
  }
  return out.join("\n");
}

export function fixLegalHeadingSpaces(text) {
  return text
    .replace(/\b(In general)([A-Z])/g, "$1. $2")
    .replace(/\b(In general)(If\b)/g, "$1. $2")
    .replace(/\b(i) In general([A-Z])/gi, "$1. In general. $2")
    .replace(/\b(A) In general([A-Z])/g, "$1. In general. $2")
    .replace(/\b(For purposes of)([A-Z])/g, "$1 $2")
    .replace(/([a-z])(\(i\))/g, "$1 $2")
    .replace(/([a-z])(\([0-9]+\))/g, "$1 $2");
}

export function stripContentsIndexBlock(text) {
  let out = text;
  out = out.replace(
    /^(Preface to the ICAI Valuation Standards|Framework for the Preparation of Valuation Report)\s*\n+(?:STANDARDS BOARD|CONTENTS)[\s\S]*?\)\s*\n+/m,
    "$1\n\n"
  );
  out = out.replace(
    /\nCONTENTS\s*\n(?:PARAGRAPH\s*\n)?[\s\S]*?(?=\n\n(?:Objective|Scope|Introduction|Valuation Standard|ICAI Valuation Standard|1\.|I\.))/m,
    "\n\n"
  );
  out = out.replace(/^\d+\s*$/gm, "");
  return out;
}

export function stripNavigationBoilerplate(text) {
  return text
    .replace(/Please help us improve our site![\s\S]*?Skip to main content/gi, "")
    .replace(/Cornell Law[\s\S]*?prev\s*\|\s*next/gi, "")
    .replace(/Quick search by citation:[\s\S]*?Go!/gi, "")
    .replace(/Toggle navigation[\s\S]*?Official Directory/gi, "")
    .replace(/Copyright \d{4} ICAI[\s\S]*$/gi, "")
    .replace(/\n\s*Trace a Member[\s\S]*$/i, "")
    .replace(/\n\s*Official Directory[\s\S]*$/i, "")
    .replace(/prev\s*\|\s*next/gi, "")
    .replace(/CFR\s*Table of Popular Names/gi, "")
    .replace(/U\.S\. Code\s*Notes/gi, "");
}

export function htmlToLegalText(html) {
  let s = String(html || "");
  const footerIdx = s.search(/<footer\b/i);

  let start = s.search(/<h1\b/i);
  if (start < 0) {
    const objective = s.search(/<h2[^>]*>\s*Objective\s*<\/h2>/i);
    const indas = s.search(/Indian Accounting Standard \(Ind AS\)/i);
    start = objective >= 0 ? objective : indas >= 0 ? indas : s.search(/<h2\b/i);
  }
  if (start < 0) start = 0;

  if (footerIdx > start) s = s.slice(start, footerIdx);
  else s = s.slice(start);

  s = s
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<a[^>]*>([\s\S]*?)<\/a>/gi, "$1")
    .replace(/<h1[^>]*>/gi, "\n\n")
    .replace(/<\/h1>/gi, "\n\n")
    .replace(/<h2[^>]*>/gi, "\n\n")
    .replace(/<\/h2>/gi, "\n\n")
    .replace(/<h3[^>]*>/gi, "\n\n")
    .replace(/<\/h3>/gi, "\n\n")
    .replace(/<hr\s*\/?>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<\/tr>/gi, "\n")
    .replace(/<\/td>/gi, " ")
    .replace(/<li[^>]*>/gi, "\n")
    .replace(/<p[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&sect;/g, "Section ")
    .replace(/&mdash;/g, "-")
    .replace(/&ndash;/g, "-")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");

  return polishLegalText(s);
}

export function polishLegalText(text) {
  let out = fixEncoding(text);
  out = stripNavigationBoilerplate(out);
  out = stripContentsIndexBlock(out);
  out = joinBrokenLines(out);
  out = fixLegalHeadingSpaces(out);
  out = out
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s*#\s*$/gm, "")
    .replace(/([A-Za-z0-9\)])#\n/g, "$1\n")
    .trim();
  return out;
}

export function cleanCompendiumText(text) {
  return polishLegalText(text);
}
