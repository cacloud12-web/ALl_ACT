import { polishLegalText } from "./legal-text-clean.mjs";

export function cleanIrsSourceText(text, startMarkers = []) {
  let out = polishLegalText(text);

  const defaults = [
    /Section\s+1\.409A-\d/i,
    /26 U\.S\. Code\s+Section\s+409A/i,
    /26 CFR\s+Section\s+1\.409A-\d/i,
    /�\s*1\.409A-\d/i,
    /�\s*409A/i,
    /\(a\)\s+Rules relating to constructive receipt/i,
    /\(a\)\s+Statutory application and effective dates/i,
    /\[Reserved\]/i,
  ];
  const markers = [...startMarkers, ...defaults];

  let best = -1;
  for (const marker of markers) {
    const m = out.match(marker);
    if (m && (best < 0 || m.index < best)) best = m.index;
  }
  if (best > 0) out = out.slice(best);

  return out
    .replace(/CHAPTER I[^]*?Section\s+1\.409A-\d/i, (m) => {
      const hit = m.match(/Section\s+1\.409A-\d/i);
      return hit ? hit[0] : m;
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
