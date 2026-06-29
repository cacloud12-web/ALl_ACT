# CA CloudDesk — Tests

Verification scripts only. **No files or PDFs are modified or deleted.**

## Run all checks

```bash
cd "c:\Users\Admin\Desktop\ALL ACT"
node tests/verify-data.mjs
node tests/search-accuracy.mjs
node scripts/build-indas.mjs   # rebuild Ind AS from catalog / PDFs
node scripts/build-icai-vs.mjs   # rebuild ICAI Valuation Standards
```

## What is verified

| Check | Description |
|-------|-------------|
| Core assets | `index.html`, `app.js`, `styles.css`, jsPDF, logo |
| `app.js` syntax | Node syntax check |
| Security patterns | `esc()`, `safeHref()`, chat sanitization, `textContent` for sections |
| Acts index | Section/chapter counts in `data/acts-index.json` match each act JSON |
| Section forms | `data/section-forms.json` loads |
| Form manifest | Every PDF path in `FORM_OF_ALL_ACT/manifest.json` exists on disk (skipped if folder missing) |
| Search accuracy | Preset hits, act scoping, chat typos, IT Compare jump (`tests/search-accuracy.mjs`) |

Exit code `0` = all checks passed. Exit code `1` = one or more failures.

## Manual smoke test (browser)

1. Serve locally: `python3 -m http.server 8080`
2. Open `http://localhost:8080`
3. Open an act → chapter panel → section
4. Search, chat, forms panel, IT Compare, export PDF
5. Resize to mobile width — stacked layout under 900px
