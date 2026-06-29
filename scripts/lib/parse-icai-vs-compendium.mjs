import { cleanCompendiumText, fixEncoding } from "./legal-text-clean.mjs";

const SECTION_MARKERS = [
  { key: "PREFACE", patterns: [/^##### Preface to the ICAI Valuation Standards/m] },
  {
    key: "FRAMEWORK",
    patterns: [/^##### Framework for the Preparation of Valuation Report/m],
  },
  { key: "101", patterns: [/^ICAI Valuation Standard-101\s/m] },
  { key: "102", patterns: [/^##### ICAI Valuation Standard 102/m] },
  { key: "103", patterns: [/^##### ICAI Valuation Standard-103/m] },
  { key: "201", patterns: [/^##### ICAI Valuation Standard 201/m] },
  { key: "202", patterns: [/^##### ICAI Valuation Standard 202/m] },
  { key: "301", patterns: [/^##### ICAI Valuation Standard- 301/m] },
  { key: "302", patterns: [/^##### ICAI Valuation Standard 302/m] },
  { key: "303", patterns: [/^##### ICAI Valuation Standard 303/m] },
];

function findMarkerIndex(text, pattern) {
  const m = text.match(pattern);
  return m ? m.index : -1;
}

function stripLeadingNoise(chunk, titleLine) {
  const idx = chunk.indexOf(titleLine);
  return idx >= 0 ? chunk.slice(idx) : chunk;
}

function stripVsIntroNoise(key, text) {
  if (key === "PREFACE") {
    return text.replace(
      /^Preface to the ICAI Valuation Standards[\s\S]*?(?=I\. Formation of the Valuation Standards Board)/m,
      "Preface to the ICAI Valuation Standards\n\n"
    );
  }
  if (key === "FRAMEWORK") {
    return text.replace(
      /^Framework for the Preparation of Valuation Report[\s\S]*?(?=^Introduction\b)/m,
      "Framework for the Preparation of Valuation Report in accordance with the ICAI Valuation Standards\n\n"
    );
  }
  if (/^\d{3}$/.test(key)) {
    return text.replace(
      /^ICAI Valuation Standard[\s\S]*?(?=(?:^Objective\b|^Scope\b|^1\.|^\(The ICAI Valuation Standard includes))/m,
      (block) => {
        const titleLine = block.match(/^ICAI Valuation Standard[^\n]*/);
        const intro = block.match(/\(The ICAI Valuation Standard includes[\s\S]*?\)/);
        const parts = [];
        if (titleLine) parts.push(titleLine[0].replace(/^#+\s*/, "").trim());
        if (intro) parts.push(intro[0]);
        return `${parts.join("\n\n")}\n\n`;
      }
    );
  }
  return text;
}

function stripVsPageFooters(text) {
  return text.replace(/\nICAI Valuation Standards 2018\n+\d+\n+/g, "\n");
}

export function parseIcaivsCompendium(rawText) {
  const text = fixEncoding(rawText);
  const slices = {};
  const positions = [];

  for (const marker of SECTION_MARKERS) {
    let best = -1;
    for (const pattern of marker.patterns) {
      const idx = findMarkerIndex(text, pattern);
      if (idx >= 0 && (best < 0 || idx < best)) best = idx;
    }
    if (best >= 0) positions.push({ key: marker.key, index: best });
  }

  positions.sort((a, b) => a.index - b.index);

  for (let i = 0; i < positions.length; i += 1) {
    const { key, index } = positions[i];
    const end = i + 1 < positions.length ? positions[i + 1].index : text.length;
    let chunk = text.slice(index, end);

    if (key === "PREFACE") {
      chunk = stripLeadingNoise(chunk, "Preface to the ICAI Valuation Standards");
    } else if (key === "FRAMEWORK") {
      chunk = stripLeadingNoise(chunk, "Framework for the Preparation of Valuation Report");
    } else if (key === "101") {
      chunk = stripLeadingNoise(chunk, "ICAI Valuation Standard-101");
    } else {
      const line = chunk.split("\n")[0].replace(/^#+\s*/, "");
      chunk = stripLeadingNoise(chunk, line);
    }

    slices[key] = stripVsPageFooters(stripVsIntroNoise(key, cleanCompendiumText(chunk)));
  }

  return slices;
}
