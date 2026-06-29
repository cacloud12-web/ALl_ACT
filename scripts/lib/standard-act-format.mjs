import {
  cleanCompendiumText,
  fixEncoding,
  htmlToLegalText,
  polishLegalText,
} from "./legal-text-clean.mjs";

export { cleanCompendiumText, fixEncoding, htmlToLegalText, polishLegalText };

export function sectionLabelFor(number) {
  if (number === "PREFACE" || number === "FRAMEWORK") return number;
  return `VS ${number}`;
}

export function indAsLabel(number) {
  return `Ind AS ${number}`;
}

export function formatSectionContent(chapterTitle, label, title, body) {
  const cleanChapter = fixEncoding(chapterTitle).trim();
  const cleanLabel = fixEncoding(label).trim();
  const cleanTitle = fixEncoding(title).trim();
  const cleanBody = cleanCompendiumText(body);
  const sectionLine =
    cleanLabel === "PREFACE" || cleanLabel === "FRAMEWORK"
      ? `${cleanLabel}. ${cleanTitle}.`
      : cleanLabel.startsWith("Ind AS") ||
          cleanLabel.startsWith("VS") ||
          cleanLabel.startsWith("IRC") ||
          cleanLabel.startsWith("Treas.")
        ? `${cleanLabel}. ${cleanTitle}.`
        : `Section ${cleanLabel}. ${cleanTitle}.`;

  return `${cleanChapter}\n${sectionLine}\n\n${cleanBody}`.trim();
}

export function explanationFromContent(content, maxLen = 320) {
  const lines = content.split("\n").map((l) => l.trim()).filter(Boolean);
  const skip = new Set([
    "Objective",
    "Scope",
    "Summary of requirements",
    "Definitions",
    "Effective Date",
    "CONTENTS",
  ]);
  for (const line of lines) {
    if (skip.has(line)) continue;
    if (/^\d+\./.test(line) || (line.length > 40 && !/^Appendix/i.test(line))) {
      const t = line.replace(/^\d+\.\s*/, "");
      if (t.length > maxLen) return `${t.slice(0, maxLen - 3)}...`;
      return t;
    }
  }
  return lines.find((l) => l.length > 20) || "";
}
