#!/usr/bin/env node
/**
 * Search & chat resolution accuracy tests.
 * Run: node tests/search-accuracy.mjs
 */
import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import vm from "vm";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function createElement() {
  const el = {
    style: {},
    dataset: {},
    hidden: false,
    textContent: "",
    innerHTML: "",
    classList: {
      add() {},
      remove() {},
      toggle() {},
      contains: () => false,
    },
    addEventListener() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    setAttribute() {},
    getAttribute: () => null,
    closest: () => null,
    scrollIntoView() {},
    focus() {},
    scrollTo() {},
  };
  return el;
}

const elements = new Map();
const document = {
  createElement(tag) {
    const el = createElement();
    el.tagName = String(tag).toUpperCase();
    if (tag === "div") {
      Object.defineProperty(el, "innerHTML", {
        set(v) {
          this._html = v;
        },
        get() {
          return this._html || "";
        },
      });
      Object.defineProperty(el, "textContent", {
        set(v) {
          this._text = v;
        },
        get() {
          return this._text || "";
        },
      });
    }
    return el;
  },
  getElementById(id) {
    if (!elements.has(id)) {
      const el = createElement();
      el.id = id;
      if (id === "loading") {
        const p = createElement();
        p.tagName = "P";
        el.querySelector = (sel) => (sel === "p" ? p : null);
        el._p = p;
      }
      elements.set(id, el);
    }
    return elements.get(id);
  },
  querySelector: () => null,
  querySelectorAll: () => [],
  documentElement: { setAttribute() {}, getAttribute: () => "dark" },
  addEventListener() {},
};

const localStorage = {
  _data: {},
  getItem(k) {
    return this._data[k] ?? null;
  },
  setItem(k, v) {
    this._data[k] = String(v);
  },
  removeItem(k) {
    delete this._data[k];
  },
};

async function fetch(url) {
  const path = join(ROOT, url.replace(/^\//, ""));
  if (!existsSync(path)) {
    return { ok: false, status: 404, json: async () => ({}), text: async () => "" };
  }
  const body = readFileSync(path, "utf8");
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(body),
    text: async () => body,
  };
}

const sandbox = {
  document,
  localStorage,
  fetch,
  window: null,
  console,
  setTimeout,
  clearTimeout,
  requestAnimationFrame: (fn) => fn(),
  CSS: { escape: (s) => String(s) },
};
sandbox.window = sandbox;

const appCode = readFileSync(join(ROOT, "app.js"), "utf8").replace(
  /\ninit\(\);[\s\S]*$/,
  "\n// init stripped for tests"
);

vm.runInNewContext(appCode, sandbox);

await sandbox.loadActs();

const { searchSections, resolveChatSearch, findCompareSectionByQuery } = sandbox;

const CASES = [
  { query: "Section 9 GST reverse charge", expect: { actKey: "gst", number: 9 } },
  { query: "gst section 9", expect: { actKey: "gst", number: 9 } },
  { query: "reverse charge", expect: { actKey: "gst", number: 9 } },
  { query: "80C", expect: { actKey: "income-tax-1961", number: "80C" } },
  { query: "section 80c income tax", expect: { actKey: "income-tax-1961", number: "80C" } },
  { query: "TDS salary", expect: { actKey: "income-tax-1961", number: 192 } },
  { query: "Section 9", expectMulti: true },
  { query: "dpdp section 1", expect: { actKey: "dpdp" } },
  { query: "CIRP insolvency", expect: { actKey: "insolvency-bankruptcy" } },
  { query: "nclt", expect: { actKey: "insolvency-bankruptcy", number: 60 } },
  { query: "secion 9 gst", expect: { actKey: "gst", number: 9 }, chat: true },
  { query: "s.16 gst itc", expect: { actKey: "gst", number: 16 } },
  { query: "information technology act section 43", expect: { actKey: "it-act" } },
  { query: "income tax section 9", expect: { actKey: "income-tax-1961", number: 9 } },
  { query: "Ind AS 16", expect: { actKey: "ind-as", number: 16 } },
  { query: "ind as 12 deferred tax", expect: { actKey: "ind-as", number: 12 } },
  { query: "Ind AS 115 revenue", expect: { actKey: "ind-as", number: 115 } },
  { query: "VS 301", expect: { actKey: "icai-vs", number: 301 } },
  { query: "valuation standard 102", expect: { actKey: "icai-vs", number: 102 } },
  { query: "VS 103 approaches", expect: { actKey: "icai-vs", number: 103 } },
  { query: "409A deferred compensation", expect: { actKey: "irs-409a", number: "409A" } },
  { query: "1.409A-3 permitted payments", expect: { actKey: "irs-409a", number: "1.409A-3" } },
  { query: "treas reg 1.409A-2", expect: { actKey: "irs-409a", number: "1.409A-2" } },
];

let failures = 0;

function sectionKey(n) {
  return String(n).replace(/-/g, "").toUpperCase();
}

function checkResult(label, results, expect, expectMulti = false) {
  if (expectMulti) {
    const acts = new Set(results.map((r) => r.actKey));
    if (acts.size <= 1) {
      failures += 1;
      console.error(`FAIL: ${label} � expected multiple acts, got ${acts.size}`);
      return;
    }
    console.log(`OK: ${label} � ${acts.size} acts`);
    return;
  }
  const top = results[0];
  if (!top) {
    failures += 1;
    console.error(`FAIL: ${label} � no results`);
    return;
  }
  if (expect.actKey && top.actKey !== expect.actKey) {
    failures += 1;
    console.error(`FAIL: ${label} � act ${top.actKey}, expected ${expect.actKey}`);
    return;
  }
  if (expect.number != null && sectionKey(top.number) !== sectionKey(expect.number)) {
    failures += 1;
    console.error(`FAIL: ${label} � section ${top.number}, expected ${expect.number}`);
    return;
  }
  console.log(`OK: ${label} � ${top.actLabel} �${top.number}`);
}

for (const c of CASES) {
  if (c.chat) {
    const chat = resolveChatSearch(c.query);
    checkResult(`chat: ${c.query}`, chat.results, c.expect, c.expectMulti);
  } else {
    const results = searchSections(c.query);
    checkResult(`search: ${c.query}`, results, c.expect, c.expectMulti);
  }
}

const compareCases = [
  { query: "80C", expectAct: "income-tax-1961" },
  { query: "section 192", expectAct: "income-tax-1961" },
  { query: "123", expectAct: "income-tax-1961" },
];
for (const c of compareCases) {
  const hit = findCompareSectionByQuery(c.query);
  if (!hit || hit.actKey !== c.expectAct) {
    failures += 1;
    console.error(`FAIL: compare ${c.query} � got ${hit?.actKey}, expected ${c.expectAct}`);
  } else {
    console.log(`OK: compare ${c.query} � ${hit.actKey} �${hit.number}`);
  }
}

console.log(`\n--- ${failures} failure(s) ---`);
process.exit(failures > 0 ? 1 : 0);
