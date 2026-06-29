const state = {
  acts: {},
  currentAct: null,
  currentSection: null,
  sectionForms: null,
  formManifest: null,
  formManifestLoadPromise: null,
  actsIndex: null,
  itSectionMap: null,
  chatSessions: [],
  activeChatId: null,
  viewingChatSessionId: null,
  pendingNewChat: false,
  flatIndex: [],
  itCompare: { section1961: null, section2025: null },
};

const CHAT_SESSIONS_KEY = "ca-clouddesk-chat-sessions";
const CHAT_ACTIVE_ID_KEY = "ca-clouddesk-active-chat-id";
const CHAT_VIEWING_ID_KEY = "ca-clouddesk-viewing-chat-id";
const CHAT_LAST_VIEW_KEY = "ca-clouddesk-last-view";
const CHAT_PENDING_NEW_KEY = "ca-clouddesk-pending-new-chat";
const HOME_SEARCH_DRAFT_KEY = "ca-clouddesk-home-search-draft";
const REFRESH_TO_HOME_KEY = "ca-clouddesk-refresh-home";
const SECTION_VIEW_KEY = "ca-clouddesk-section-view";
const COMPARE_VIEW_KEY = "ca-clouddesk-compare-view";
const IT_COMPARE_ACT = "it-compare";
const COMPARE_NO_PEER = "__no_peer__";
const MAX_CHAT_SESSIONS = 30;
const CHAT_RETENTION_DAYS = 90;
const CHAT_RETENTION_MS = CHAT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_STORED_MSG_LEN = 12000;
const MAX_STORED_SESSION_TITLE = 80;
const FETCH_RETRY_COUNT = 2;
const CHAT_CONTENT_LIMIT = 2500;
const CHAT_EXPLANATION_LIMIT = 1200;

/** Fallback act list — merged with data/acts-index.json at load time (folder scan manifest). */
const ACT_CONFIG_FALLBACK = {
  "income-tax-1961": { file: "data/income-tax-1961.json", label: "Income Tax Act 1961", available: true },
  "income-tax-2025": { file: "data/income-tax-2025.json", label: "Income Tax Bill 2025", available: true },
  gst: { file: "data/gst-cgst.json", label: "GST Act 2017", available: true },
  fema: { file: "data/fema-act.json", label: "FEMA Act 1999", available: true },
  dpdp: { file: "data/dpdp-act.json", label: "DPDP Act 2023", available: true },
  "it-act": { file: "data/it-act.json", label: "IT Act 2000", available: true },
  companies: { file: "data/companies-act.json", label: "Companies Act 2013", available: true },
  llp: { file: "data/llp-act.json", label: "LLP Act 2008", available: true },
  "mca-rules": { file: "data/mca-rules.json", label: "MCA Rules 2014", available: true },
  "professional-tax": { file: "data/professional-tax-act.json", label: "Professional Tax Act 1975", available: true },
  epf: { file: "data/epf-act.json", label: "EPF & MP Act 1952", available: true },
  esi: { file: "data/esi-act.json", label: "ESI Act 1948", available: true },
  gratuity: { file: "data/gratuity-act.json", label: "Payment of Gratuity Act 1972", available: true },
  "shop-establishment": { file: "data/shop-establishment-act.json", label: "Shop & Establishment Act 2017", available: true },
  labour: { file: "data/labour-code.json", label: "Labour Codes 2019", available: true },
  pmla: { file: "data/pmla-act.json", label: "PMLA Act 2002", available: true },
  "banking-regulation": {
    file: "data/banking-regulation-act.json",
    label: "Banking Regulation Act 1949",
    available: true,
  },
  "consumer-protection": {
    file: "data/consumer-protection-act.json",
    label: "Consumer Protection Act 2019",
    available: true,
  },
  "msme-development": {
    file: "data/msme-development-act.json",
    label: "MSME Development Act 2006",
    available: true,
  },
  "insolvency-bankruptcy": {
    file: "data/insolvency-bankruptcy-code.json",
    label: "Insolvency & Bankruptcy Code 2016",
    available: true,
  },
  "ind-as": {
    file: "data/ind-as/ind-as.json",
    label: "Ind AS — Indian Accounting Standards",
    available: true,
  },
  "icai-vs": {
    file: "data/icai-vs/icai-vs.json",
    label: "ICAI Valuation Standards",
    available: true,
  },
  "irs-409a": {
    file: "data/irs-409a/irs-409a.json",
    label: "IRC Section 409A — Deferred Compensation",
    available: true,
  },
};

let ACT_CONFIG = { ...ACT_CONFIG_FALLBACK };

const DATA_PATHS = {
  actsIndex: "data/acts-index.json",
  sectionForms: "data/section-forms.json",
  incomeTaxSectionMap: "data/income-tax-section-map.json",
  formManifest: "FORM_OF_ALL_ACT/manifest.json",
};

async function loadDataIndex() {
  try {
    const res = await fetch(DATA_PATHS.actsIndex);
    if (!res.ok) return;
    const index = await res.json();
    if (index.auxiliary) {
      for (const [key, path] of Object.entries(index.auxiliary)) {
        if (path && typeof path === "string") DATA_PATHS[key] = path;
      }
    }
    const merged = { ...ACT_CONFIG_FALLBACK };
    for (const [key, entry] of Object.entries(index.acts || {})) {
      if (!entry?.file) continue;
      merged[key] = {
        file: entry.file,
        label: entry.label || ACT_CONFIG_FALLBACK[key]?.label || key,
        available: entry.available !== false,
      };
    }
    ACT_CONFIG = merged;
    state.actsIndex = index;
  } catch {
    ACT_CONFIG = { ...ACT_CONFIG_FALLBACK };
    state.actsIndex = null;
  }
}

/** Verified working official URLs (India Code /handle/ links often return 404). */
const ACT_SOURCE_LINKS = {
  "income-tax-1961": {
    url: "https://www.indiacode.nic.in/bitstream/123456789/2435/1/a1961-43.pdf",
    label: "India Code — Income Tax Act 1961",
  },
  "income-tax-2025": {
    url: "https://www.incometax.gov.in/iec/foportal/",
    label: "Income Tax e-Filing",
  },
  gst: {
    url: "https://gst.gov.in/legal/cgst",
    label: "GST Portal — CGST Act",
  },
  fema: {
    url: "https://www.rbi.org.in/Scripts/FEMA.aspx",
    label: "RBI — FEMA",
  },
  dpdp: {
    url: "https://www.meity.gov.in/data-protection-framework",
    label: "MeitY — DPDP Act",
  },
  "it-act": {
    url: "https://www.meity.gov.in/cyber-laws",
    label: "MeitY — IT Act",
  },
  companies: {
    url: "https://www.mca.gov.in/content/mca/global/en/home.html",
    label: "MCA — Companies Act",
  },
  llp: {
    url: "https://www.mca.gov.in/content/mca/global/en/mca/llp-services.html",
    label: "MCA — LLP Act",
  },
  "mca-rules": {
    url: "https://www.csr.gov.in/",
    label: "MCA — CSR Rules",
  },
  "professional-tax": {
    url: "https://mahagst.gov.in/",
    label: "MAHAGST — Profession Tax",
  },
  epf: {
    url: "https://www.epfindia.gov.in/site_en/index.php",
    label: "EPFO India",
  },
  esi: {
    url: "https://www.indiacode.nic.in/bitstream/123456789/12829/1/the_employees_state_insurance_act%2C_1948_no._34_of_1948_date_19.04.1948.pdf",
    label: "India Code — ESI Act 1948",
  },
  gratuity: {
    url: "https://www.labour.gov.in/static/uploads/2025/06/23e3be0e31de495acd1698ed85007ec1.pdf",
    label: "Ministry of Labour — Gratuity Act",
  },
  "shop-establishment": {
    url: "https://mahakamgar.maharashtra.gov.in/",
    label: "Maharashtra Labour — Shops & Establishments",
  },
  labour: {
    url: "https://labour.gov.in/",
    label: "Ministry of Labour",
  },
  pmla: {
    url: "https://fiuindia.gov.in/",
    label: "FIU-IND — PMLA",
  },
  "banking-regulation": {
    url: "https://www.indiacode.nic.in/handle/123456789/1885",
    label: "India Code - Banking Regulation Act 1949",
  },
  "consumer-protection": {
    url: "https://www.indiacode.nic.in/handle/123456789/15256",
    label: "India Code - Consumer Protection Act 2019",
  },
  "msme-development": {
    url: "https://www.indiacode.nic.in/handle/123456789/2013",
    label: "India Code - MSME Development Act 2006",
  },
  "insolvency-bankruptcy": {
    url: "https://www.indiacode.nic.in/handle/123456789/2154",
    label: "India Code - IBC 2016",
  },
  "ind-as": {
    url: "https://www.icai.org/post/compendium-of-indian-accounting-standards",
    label: "ICAI — Compendium of Ind AS",
  },
  "icai-vs": {
    url: "https://www.icai.org/post/15070",
    label: "ICAI — Valuation Standards 2018",
  },
  "irs-409a": {
    url: "https://www.irs.gov/retirement-plans/plan-sponsor/409a",
    label: "IRS — Section 409A Guidance",
  },
};

const BROKEN_SOURCE_RE = /indiacode\.nic\.in\/handle\/|ViewFileUploaded\?/i;

const SEARCH_STOP_WORDS = new Set([
  "a", "an", "the", "on", "of", "and", "for", "in", "to", "at", "is", "under", "act", "as", "by", "or",
]);

const ACT_QUERY_PATTERNS = {
  gst: [/\b(gst|cgst|igst|sgst|utgst|goods\s+and\s+services)\b/i],
  "income-tax-2025": [
    /\bincome[\s-]*tax\s+bill\b/i,
    /\bincome[\s-]*tax\s+act[,]?\s*2025\b/i,
    /\bincome\s+tax\s+2025\b/i,
    /\bitb\s*2025\b/i,
  ],
  "income-tax-1961": [/\b(income[\s-]*tax|income\s+tax\s+act|itr|tds|assesse|1961)\b/i],
  dpdp: [/\b(dpdp|digital\s+personal\s+data|data\s+protection|personal\s+data)\b/i],
  fema: [/\b(fema|foreign\s+exchange)\b/i],
  "it-act": [/\b(it\s+act|information\s+technology|cyber\s+law)\b/i],
  companies: [/\b(companies\s+act|company\s+act)\b/i],
  llp: [/\b(llp|limited\s+liability\s+partnership)\b/i],
  epf: [/\b(epf|epfo|provident\s+fund|pf\s+act)\b/i],
  esi: [/\b(esi|employees?\s+state\s+insurance)\b/i],
  gratuity: [/\b(gratuity|payment\s+of\s+gratuity)\b/i],
  labour: [/\b(labour|labor)\s*(code|law|laws)\b/i],
  pmla: [/\b(pmla|money\s+laundering|benami|black\s+money)\b/i],
  "banking-regulation": [
    /\b(banking\s+regulation|banking\s+regulation\s+act|br\s+act)\b/i,
    /\b(rbi\s+licen[cs]e|banking\s+compan(y|ies))\b/i,
  ],
  "consumer-protection": [
    /\b(consumer\s+protection|consumer\s+protection\s+act|cpa\s+2019)\b/i,
    /\b(consumer\s+commission|edaakhil|e-?daakhil|district\s+commission)\b/i,
    /\b(product\s+liab|e-?commerce\s+rules|ccpa)\b/i,
  ],
  "msme-development": [
    /\b(msme|msmed|micro[\s,]*small[\s,]*medium)\b/i,
    /\b(udyam|udyog\s+aadhaar|udyamregistration)\b/i,
    /\b(delayed\s+payment|msefc|facilitation\s+council)\b/i,
  ],
  "insolvency-bankruptcy": [
    /\b(insolvency|bankruptcy|ibc\s*2016)\b/i,
    /\b(cirp|liquidation|resolution\s+professional|nclt)\b/i,
    /\b(ibbi|insolvency\s+and\s+bankruptcy\s+code)\b/i,
  ],
  "professional-tax": [/\bprofessional\s+tax\b/i],
  "mca-rules": [/\bmca\s+rules\b/i],
  "shop-establishment": [/\b(shop\s+and\s+establishment|shop\s*&\s*establishment)\b/i],
  "ind-as": [
    /\b(ind\s*as|indas|indian\s+accounting\s+standards?)\b/i,
    /\bias\s*\d+/i,
    /\b(ind\s*as)\s*\d+/i,
  ],
  "icai-vs": [
    /\b(icai\s+)?valuation\s+standards?\b/i,
    /\bvs\s*\d+/i,
    /\bvaluation\s+standard\s*\d+/i,
  ],
  "irs-409a": [
    /\b(irc\s*)?409a\b/i,
    /\bsection\s*409a\b/i,
    /\bnonqualified\s+deferred\s+compensation\b/i,
    /\bdeferred\s+compensation\s+plan\b/i,
    /\b1\.409a-\d+\b/i,
    /\btreas(?:ury)?\.?\s*reg(?:ulation)?s?\s*§?\s*1\.409a/i,
  ],
};

function detectActHintFromQuery(query, actFilter = null) {
  const raw = query.trim().toLowerCase();
  if (!raw) return actFilter || null;

  for (const [actKey, cfg] of Object.entries(ACT_CONFIG)) {
    if (!cfg.available) continue;
    const label = cfg.label.toLowerCase();
    const keySlug = actKey.replace(/-/g, " ");
    if (raw.includes(label) || raw.includes(keySlug) || new RegExp(`\\b${actKey.replace(/-/g, "[\\s-]")}\\b`, "i").test(raw)) {
      return actKey;
    }
  }

  for (const [actKey, patterns] of Object.entries(ACT_QUERY_PATTERNS)) {
    if (!ACT_CONFIG[actKey]?.available) continue;
    if (patterns.some((re) => re.test(raw))) {
      if (actKey === "income-tax-1961" && /\b(bill|2025)\b/i.test(raw)) continue;
      return actKey;
    }
  }

  return actFilter || null;
}

function parseSectionNumberFromQuery(raw, actHint = null) {
  let secMatch = raw.match(/\b(?:section|sec\.?)\s*(\d+[a-z]*)\b/i);
  if (!secMatch) secMatch = raw.match(/\bs\.?\s*(\d+[a-z]*)\b/i);
  if (!secMatch) secMatch = raw.match(/\b(?:ind\s*as|ias)\s*(\d+[a-z]*)\b/i);
  if (!secMatch) secMatch = raw.match(/\bvs\s*(\d+[a-z]*)\b/i);
  if (secMatch) return parseSectionRef(secMatch[1]);

  if (actHint === "ind-as") {
    const indMeta = raw.match(/\b(gm|ie|bfc)\b/i);
    if (indMeta) return indMeta[1].toUpperCase();
  }

  if (actHint === "icai-vs") {
    if (/\bpreface\b/i.test(raw)) return "PREFACE";
    if (/\bframework\b/i.test(raw)) return "FRAMEWORK";
  }

  const reg409a = raw.match(/\b1\.409A-(\d+)\b/i);
  if (reg409a) return `1.409A-${reg409a[1]}`;
  if (/\b409A\b/i.test(raw) && !/\b1\.409A/i.test(raw)) return "409A";

  if (actHint) {
    const bare = raw.match(/(?:^|[\s,])(\d+[a-z]*)\s*$/i);
    if (bare) return parseSectionRef(bare[1]);
  }

  return null;
}

function findExactSectionSearch(query, actFilter = null) {
  const parsed = parseSearchQuery(query, actFilter);
  if (parsed.sectionNum == null) return null;

  if (parsed.actHint) {
    return state.flatIndex.find(
      (i) => i.actKey === parsed.actHint && sectionNumbersMatch(i.number, parsed.sectionNum)
    ) || null;
  }

  const matches = state.flatIndex.filter((i) => sectionNumbersMatch(i.number, parsed.sectionNum));
  if (matches.length === 1) return matches[0];
  return null;
}

let suppressActClickUntil = 0;
let actCloseTap = { key: null, at: 0 };
let chapterPanelCloseTimer = null;
const ACT_DOUBLE_MS = 550;
const ACT_SUPPRESS_MS = 350;
const CHAPTER_PANEL_CLOSE_MS = 200;

function canCloseChapterPanel() {
  const panel = document.getElementById("chapter-panel");
  return panel && !panel.hidden && !panel.classList.contains("is-closing");
}

function isChapterPanelVisible() {
  const panel = document.getElementById("chapter-panel");
  return panel && !panel.hidden;
}

function initActNavInteraction() {
  const nav = document.getElementById("act-nav");
  if (!nav || nav.dataset.actNavBound === "1") return;
  nav.dataset.actNavBound = "1";

  nav.addEventListener("dblclick", (e) => {
    const btn = e.target.closest(".act-link");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    actCloseTap = { key: null, at: 0 };
    if (Date.now() < suppressActClickUntil) return;
    closeFocusedActChapterPanel(btn.dataset.act);
  });

  nav.addEventListener("click", (e) => {
    const btn = e.target.closest(".act-link");
    if (!btn) return;
    const actKey = btn.dataset.act;
    if (Date.now() < suppressActClickUntil) return;

    if (actKey === IT_COMPARE_ACT) {
      if (e.detail === 2) {
        actCloseTap = { key: null, at: 0 };
        if (state.currentAct === IT_COMPARE_ACT && canCloseChapterPanel()) {
          closeFocusedActChapterPanel(IT_COMPARE_ACT);
        }
        return;
      }
      if (e.detail > 2) return;

      const now = Date.now();
      const isFocused = state.currentAct === IT_COMPARE_ACT;
      const panelOpen = canCloseChapterPanel();

      if (isFocused && panelOpen) {
        if (actCloseTap.key === IT_COMPARE_ACT && now - actCloseTap.at < ACT_DOUBLE_MS) {
          actCloseTap = { key: null, at: 0 };
          closeFocusedActChapterPanel(IT_COMPARE_ACT);
          return;
        }
        actCloseTap = { key: IT_COMPARE_ACT, at: now };
        return;
      }

      actCloseTap = { key: null, at: 0 };
      handleItCompareActClick();
      return;
    }

    const now = Date.now();
    const isFocused = state.currentAct === actKey;
    const panelOpen = canCloseChapterPanel();

    if (e.detail === 2) {
      actCloseTap = { key: null, at: 0 };
      if (isFocused && panelOpen) closeFocusedActChapterPanel(actKey);
      return;
    }
    if (e.detail > 2) return;

    if (isFocused && panelOpen) {
      if (actCloseTap.key === actKey && now - actCloseTap.at < ACT_DOUBLE_MS) {
        actCloseTap = { key: null, at: 0 };
        closeFocusedActChapterPanel(actKey);
        return;
      }
      actCloseTap = { key: actKey, at: now };
      return;
    }

    actCloseTap = { key: null, at: 0 };
    handleActClick(actKey);
  });
}

const SEARCH_PRESETS = [
  { actKey: "gst", number: 9, patterns: [/reverse\s+charge/i, /\brcm\b/i, /section\s*9.*gst/i, /gst.*section\s*9/i] },
  { actKey: "gst", number: 16, patterns: [/input\s+tax\s+credit/i, /\bitc\b/i, /section\s*16.*gst/i] },
  { actKey: "income-tax-1961", number: "80C", patterns: [/\b80c\b/i, /80\s*c\b/i, /life\s+insurance\s+premia/i] },
  { actKey: "income-tax-1961", number: 192, patterns: [/tds.*salary/i, /salary.*tds/i, /tax\s+deducted\s+at\s+source/i] },
  { actKey: "income-tax-2025", number: 123, patterns: [/\b80c\b.*2025/i, /section\s*123/i] },
  { actKey: "income-tax-2025", number: 390, patterns: [/tds.*salary/i, /salary.*tds/i, /section\s*390/i] },
  {
    actKey: "insolvency-bankruptcy",
    number: 6,
    patterns: [/\bcirp\b/i, /corporate\s+insolvency\s+resolution/i, /initiat.*corporate\s+insolvency/i],
  },
  {
    actKey: "insolvency-bankruptcy",
    number: 60,
    patterns: [/\bnclt\b/i, /national\s+company\s+law\s+tribunal/i],
  },
  { actKey: "ind-as", number: 16, patterns: [/\bind\s*as\s*16\b/i, /\bproperty\s+plant\s+equipment\b/i, /\bpp&e\b/i] },
  { actKey: "ind-as", number: 12, patterns: [/\bind\s*as\s*12\b/i, /\bdeferred\s+tax\b/i] },
  { actKey: "ind-as", number: 115, patterns: [/\bind\s*as\s*115\b/i, /\brevenue\s+recognition\b/i] },
  { actKey: "ind-as", number: 116, patterns: [/\bind\s*as\s*116\b/i, /\blease\s+accounting\b/i] },
  { actKey: "icai-vs", number: 301, patterns: [/\bvs\s*301\b/i, /\bbusiness\s+valuation\b/i] },
  { actKey: "icai-vs", number: 103, patterns: [/\bvs\s*103\b/i, /\bvaluation\s+approaches\b/i] },
  { actKey: "icai-vs", number: 302, patterns: [/\bvs\s*302\b/i, /\bintangible\s+asset\s+valuation\b/i] },
  { actKey: "irs-409a", number: "409A", patterns: [/\b409a\b/i, /\bdeferred\s+compensation\b/i] },
  { actKey: "irs-409a", number: "1.409A-3", patterns: [/\b1\.409a-3\b/i, /\bpermitted\s+payments\b/i] },
  { actKey: "irs-409a", number: "1.409A-2", patterns: [/\b1\.409a-2\b/i, /\bdeferral\s+election\b/i] },
];

async function fetchWithRetry(url, options = {}, retries = FETCH_RETRY_COUNT) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fetch(url, options);
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

async function loadActs() {
  await loadDataIndex();

  const entries = Object.entries(ACT_CONFIG).filter(([, cfg]) => cfg.available && cfg.file);
  const loadingEl = document.getElementById("loading");
  let loaded = 0;

  const results = await Promise.allSettled(entries.map(async ([key, cfg]) => {
    const res = await fetchWithRetry(cfg.file);
    if (!res.ok) {
      throw new Error(`Could not load ${cfg.file} (HTTP ${res.status})`);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error(`Could not parse ${cfg.file} as JSON`);
    }
    if (!isValidActData(data)) {
      throw new Error(`${cfg.file} is not a valid act file`);
    }
    loaded += 1;
    if (loadingEl) {
      loadingEl.querySelector("p").textContent = `Loading acts… (${loaded}/${entries.length})`;
    }
    return [key, data];
  }));

  const loadErrors = [];
  for (const result of results) {
    if (result.status === "fulfilled") {
      const [key, data] = result.value;
      state.acts[key] = data;
    } else {
      loadErrors.push(result.reason?.message || String(result.reason));
    }
  }

  if (!Object.keys(state.acts).length) {
    throw new Error(loadErrors[0] || "No act data could be loaded. Check that data/ JSON files are present.");
  }

  if (loadErrors.length) {
    console.warn("Some acts failed to load:", loadErrors);
  }

  buildFlatIndex();
  verifyActsDataIntegrity();

  try {
    const formsRes = await fetchWithRetry(DATA_PATHS.sectionForms);
    if (formsRes.ok) state.sectionForms = await formsRes.json();
  } catch {
    /* forms data optional */
  }

  prefetchFormManifest();

  try {
    const mapRes = await fetchWithRetry(DATA_PATHS.incomeTaxSectionMap);
    if (mapRes.ok) {
      state.itSectionMap = await mapRes.json();
    }
  } catch {
    /* try fallback below */
  }
  if (!state.itSectionMap) {
    state.itSectionMap = buildFallbackItSectionMap();
  }
  resetCompareSelects();
}

function buildFlatIndex() {
  state.flatIndex = [];
  for (const [actKey, act] of Object.entries(state.acts)) {
    if (!Array.isArray(act.chapters)) continue;
    for (const ch of act.chapters) {
      if (!Array.isArray(ch.sections)) continue;
      for (const sec of ch.sections) {
        state.flatIndex.push({
          actKey,
          actLabel: ACT_CONFIG[actKey].label,
          chapterTitle: ch.title,
          ...sec,
        });
      }
    }
  }
}

function getActStats(actKey) {
  const act = state.acts[actKey];
  if (!act || !Array.isArray(act.chapters)) return { chapters: 0, sections: 0 };
  const sections = act.chapters.reduce((n, ch) => n + (ch.sections?.length || 0), 0);
  return { chapters: act.chapters.length, sections };
}

function renderActList() {
  const nav = document.getElementById("act-nav");
  if (!nav) return;

  const actItems = Object.entries(ACT_CONFIG).map(([key, cfg]) => {
    const stats = getActStats(key);
    const isActive = state.currentAct === key;
    const soon = !cfg.available;
    return `
      <button
        class="act-link${isActive ? " active" : ""}${soon ? " act-link-soon" : ""}"
        type="button"
        data-act="${key}"
        data-available="${cfg.available ? "1" : "0"}">
        <span class="act-link-text">
          <span class="act-link-label">${esc(cfg.label)}</span>
          <span class="act-link-meta">${soon ? "Coming soon" : `${stats.chapters} ch · ${stats.sections} sec`}</span>
        </span>
        ${isActive ? '<span class="act-link-indicator" aria-hidden="true"></span>' : ""}
      </button>
    `;
  });

  const compareActive = state.currentAct === IT_COMPARE_ACT;
  const compareItem = `
    <button
      class="act-link${compareActive ? " active" : ""}"
      type="button"
      data-act="${IT_COMPARE_ACT}"
      data-available="1">
      <span class="act-link-text">
        <span class="act-link-label">IT Compare · 1961 vs 2025</span>
        <span class="act-link-meta">Side-by-side section mapping</span>
      </span>
      ${compareActive ? '<span class="act-link-indicator" aria-hidden="true"></span>' : ""}
    </button>
  `;

  const insertAt = actItems.findIndex((html) => html.includes('data-act="income-tax-2025"'));
  if (insertAt >= 0) actItems.splice(insertAt + 1, 0, compareItem);
  else actItems.push(compareItem);

  nav.innerHTML = actItems.join("");

  requestAnimationFrame(syncChapterPanelOffset);
}

function isChapterPanelOpen() {
  return canCloseChapterPanel();
}

function collapseChapterNav() {
  document.querySelectorAll("#chapter-nav .chapter-group.open").forEach((group) => {
    group.classList.remove("open");
    group.querySelector(".chapter-toggle")?.setAttribute("aria-expanded", "false");
  });
}

function closeChapterPanel() {
  const panel = document.getElementById("chapter-panel");
  if (!panel || panel.hidden || panel.classList.contains("is-closing")) return;

  closeChapterSearchResults();
  collapseChapterNav();
  panel.classList.remove("is-open");
  panel.classList.add("is-closing");

  if (chapterPanelCloseTimer) clearTimeout(chapterPanelCloseTimer);
  chapterPanelCloseTimer = setTimeout(() => {
    chapterPanelCloseTimer = null;
    panel.hidden = true;
    panel.classList.remove("is-closing");
  }, CHAPTER_PANEL_CLOSE_MS);
}

function closeFocusedActChapterPanel(actKey) {
  if (state.currentAct !== actKey || !canCloseChapterPanel()) return;
  suppressActClickUntil = Date.now() + ACT_SUPPRESS_MS;
  actCloseTap = { key: null, at: 0 };
  closeChapterPanel();
}

function handleActClick(actKey) {
  if (state.currentAct !== actKey) {
    switchAct(actKey);
    return;
  }
  if (!isChapterPanelVisible()) {
    renderChapterPanel();
    updateSearchPlaceholders();
  }
}

function openChapterPanel() {
  const panel = document.getElementById("chapter-panel");
  if (!panel) return;
  if (chapterPanelCloseTimer) {
    clearTimeout(chapterPanelCloseTimer);
    chapterPanelCloseTimer = null;
  }
  panel.classList.remove("is-closing");
  panel.hidden = false;
  requestAnimationFrame(() => panel.classList.add("is-open"));
}

function syncChapterPanelOffset() {
  const topline = document.querySelector(".chapter-panel-topline");
  if (topline) topline.style.marginTop = "0";
}

function renderChapterPanel() {
  const nav = document.getElementById("chapter-nav");
  const panel = document.getElementById("chapter-panel");
  const titleEl = document.getElementById("chapter-panel-title");
  const metaEl = document.getElementById("chapter-panel-meta");
  const cfg = ACT_CONFIG[state.currentAct];
  const act = state.acts[state.currentAct];

  if (!nav || !panel || !cfg) return;

  openChapterPanel();
  titleEl.textContent = cfg.label;
  nav.scrollTop = 0;

  if (!cfg.available || !act) {
    metaEl.textContent = "Content coming soon";
    nav.innerHTML = `<p class="chapter-panel-empty">Could not load this act. Try refreshing the page.</p>`;
    return;
  }

  const stats = getActStats(state.currentAct);
  metaEl.textContent = `${stats.chapters} chapters · ${stats.sections} sections`;

  nav.innerHTML = act.chapters.map((ch, ci) => `
    <div class="chapter-group" data-chapter="${ci}">
      <button class="chapter-toggle" type="button" aria-expanded="false">
        <span class="chapter-chevron">›</span>
        <span class="chapter-title">${esc(ch.title)}</span>
        <span class="chapter-count">${ch.sections.length}</span>
      </button>
      <ul class="section-list">
        ${ch.sections.map((sec) => {
          const omitted = isOmittedSection(sec);
          const label = omitted ? getOmittedSectionPanelTitle(sec) : sec.title;
          return `
          <li>
            <button class="section-link${omitted ? " section-link-omitted" : ""}" type="button"
              data-act="${esc(state.currentAct)}"
              data-number="${esc(String(sec.number))}"
              data-slug="${esc(sec.slug)}">
              Sec ${sec.number}. ${esc(label)}
            </button>
          </li>`;
        }).join("")}
      </ul>
    </div>
  `).join("");

  nav.querySelectorAll(".chapter-toggle").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.closest(".chapter-group");
      const open = group.classList.toggle("open");
      btn.setAttribute("aria-expanded", open);
    });
  });

  nav.querySelectorAll(".section-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      showSection(btn.dataset.act, parseSectionRef(btn.dataset.number));
    });
  });

  highlightActiveSection();
  expandActiveChapter();
  applyChapterFilter(document.getElementById("chapter-filter")?.value || "");
  updateSearchPlaceholders();
  requestAnimationFrame(syncChapterPanelOffset);
}

function expandActiveChapter() {
  const { actKey, number } = state.currentSection || {};
  if (!actKey || actKey !== state.currentAct || number == null) return;

  document.querySelectorAll("#chapter-nav .section-link").forEach((btn) => {
    if (btn.dataset.act === actKey && sectionNumbersMatch(btn.dataset.number, number)) {
      const group = btn.closest(".chapter-group");
      const toggle = group?.querySelector(".chapter-toggle");
      if (group) {
        group.classList.add("open");
        toggle?.setAttribute("aria-expanded", "true");
      }
    }
  });
}

function highlightActiveSection() {
  const { actKey, number } = state.currentSection || {};
  document.querySelectorAll(".section-link").forEach((el) => {
    el.classList.toggle("active",
      actKey && el.dataset.act === actKey && sectionNumbersMatch(el.dataset.number, number));
  });
}

function applyActFilter(query) {
  const q = query.trim().toLowerCase();
  document.querySelectorAll(".act-link").forEach((btn) => {
    const label = btn.querySelector(".act-link-label")?.textContent.toLowerCase() || "";
    btn.style.display = !q || label.includes(q) ? "" : "none";
  });
}

function isHomeViewVisible() {
  const el = document.getElementById("view-home");
  return el && window.getComputedStyle(el).display !== "none";
}

function getChapterSearchActScope() {
  if (state.currentAct === IT_COMPARE_ACT) return "income-tax-1961";
  if (state.currentAct && state.acts[state.currentAct]) return state.currentAct;
  return null;
}

function getPanelSearchActScope() {
  if (isHomeViewVisible()) return null;
  return getChapterSearchActScope();
}

function getSearchActScope() {
  return getChapterSearchActScope();
}

function resolveSearchScopeAct(query, defaultScope) {
  const parsed = parseSearchQuery(query, defaultScope);
  return parsed.actHint || defaultScope;
}

function shouldShowSearchPicker(results, query, actScope) {
  if (results.length <= 1) return false;
  const parsed = parseSearchQuery(query, actScope);
  if (parsed.sectionNum == null || parsed.actHint) return false;
  return new Set(results.map((r) => r.actKey)).size > 1;
}

function openSearchResult(result, { actScope = null, keepSearchValue = null, allowCrossAct = false } = {}) {
  if (!result) return false;
  if (actScope && result.actKey !== actScope && !allowCrossAct) return false;

  if (keepSearchValue != null) {
    const panelSearch = document.getElementById("panel-search");
    if (panelSearch) panelSearch.value = keepSearchValue;
  }

  if ((!actScope || allowCrossAct) && result.actKey !== state.currentAct) {
    switchAct(result.actKey, { keepView: true });
  }
  showSection(result.actKey, result.number);
  return true;
}

function updateSearchPlaceholders() {
  const panelActKey = getPanelSearchActScope();
  const chapterActKey = getChapterSearchActScope();
  const panelLabel = panelActKey ? ACT_CONFIG[panelActKey]?.label : null;
  const chapterLabel = chapterActKey ? ACT_CONFIG[chapterActKey]?.label : null;
  const panelSearch = document.getElementById("panel-search");
  const chapterFilter = document.getElementById("chapter-filter");
  const panelScope = document.getElementById("panel-search-scope");

  if (panelSearch) {
    panelSearch.placeholder = panelLabel ? `Search in ${panelLabel}…` : "Search all acts…";
  }
  if (chapterFilter) {
    chapterFilter.placeholder = chapterLabel ? `Search sections in ${chapterLabel}…` : "Search sections…";
  }
  if (panelScope) {
    if (panelLabel) {
      panelScope.hidden = false;
      panelScope.textContent = `Searching in ${panelLabel}`;
    } else {
      panelScope.hidden = true;
      panelScope.textContent = "";
    }
  }
  const askInput = document.getElementById("ask-input");
  if (askInput) {
    askInput.placeholder = "Ask across all acts — e.g. DPDP act sec 1, Section 9 GST";
  }
}

function applyChapterFilter(query) {
  const q = query.trim().toLowerCase();
  const compareMode = state.currentAct === IT_COMPARE_ACT;
  const actScope = getSearchActScope();
  const parsed = q ? parseSearchQuery(query, actScope) : null;
  const tokens = parsed?.tokens || [];

  document.querySelectorAll("#chapter-nav .chapter-group").forEach((g) => {
    const isCompareGroup = g.classList.contains("compare-chapter-group");
    let anyVisible = !q;
    g.querySelectorAll(".section-link").forEach((btn) => {
      const text = btn.textContent.toLowerCase();
      const show = !q
        || text.includes(q)
        || tokens.some((t) => text.includes(t))
        || (parsed?.sectionNum != null && sectionNumbersMatch(btn.dataset.number, parsed.sectionNum));
      btn.closest("li").style.display = show ? "" : "none";
      btn.classList.toggle("is-filter-match", !!q && show);
      if (show) anyVisible = true;
    });
    const chTitle = g.querySelector(".chapter-title")?.textContent.toLowerCase() || "";
    if (q && (chTitle.includes(q) || tokens.some((t) => chTitle.includes(t)))) anyVisible = true;

    const toggle = g.querySelector(".chapter-toggle");
    let emptyNote = g.querySelector(".compare-chapter-filter-empty");

    if (isCompareGroup && compareMode) {
      g.style.display = "";
      g.classList.add("open");
      toggle?.setAttribute("aria-expanded", "true");
      if (q && !anyVisible) {
        if (!emptyNote) {
          emptyNote = document.createElement("p");
          emptyNote.className = "chapter-panel-empty compare-chapter-filter-empty";
          g.appendChild(emptyNote);
        }
        emptyNote.textContent = `No sections match "${query.trim()}"`;
        emptyNote.hidden = false;
      } else if (emptyNote) {
        emptyNote.hidden = true;
      }
      return;
    }

    g.style.display = anyVisible ? "" : "none";
    if (q && anyVisible) {
      g.classList.add("open");
      toggle?.setAttribute("aria-expanded", "true");
    } else if (!q && !isCompareGroup) {
      g.classList.remove("open");
      toggle?.setAttribute("aria-expanded", "false");
    }
  });
  if (!q && state.currentAct !== IT_COMPARE_ACT) expandActiveChapter();
}

function renderSearchResultList(box, results, { showAct = true, onPick }) {
  if (!box) return;
  if (!results.length) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }
  box.hidden = false;
  box.innerHTML = results.slice(0, 8).map((item, i) => `
    <button type="button" class="panel-search-hit${i === 0 ? " is-top" : ""}" data-act="${esc(item.actKey)}" data-number="${esc(String(item.number))}">
      ${showAct ? `<span class="panel-search-hit-act">${esc(item.actLabel)}</span>` : ""}
      <span class="panel-search-hit-title">Sec ${esc(String(item.number))}. ${esc(item.title)}</span>
      ${item.searchSnippet ? `<span class="panel-search-hit-snippet">${esc(item.searchSnippet)}</span>` : ""}
    </button>
  `).join("");

  box.querySelectorAll(".panel-search-hit").forEach((btn) => {
    btn.addEventListener("click", () => {
      onPick({
        actKey: btn.dataset.act,
        number: parseSectionRef(btn.dataset.number),
      });
    });
  });
}

function renderChapterSearchResults(query) {
  const box = document.getElementById("chapter-search-results");
  const defaultAct = getChapterSearchActScope();
  const q = query.trim();

  if (!box || !defaultAct || !q) {
    if (box) {
      box.hidden = true;
      box.innerHTML = "";
    }
    return;
  }

  const results = searchSections(q, defaultAct);
  if (!results.length) {
    box.hidden = false;
    box.innerHTML = `<p class="panel-search-empty">No sections in this act for "${esc(q)}"</p>`;
    return;
  }

  renderSearchResultList(box, results, {
    showAct: false,
    onPick: (hit) => handleChapterSearch("", hit),
  });
}

function handleChapterSearch(query, directHit = null) {
  const defaultAct = getChapterSearchActScope();
  if (!defaultAct) return;

  const q = query.trim();
  let results;

  if (directHit) {
    results = [state.flatIndex.find(
      (i) => i.actKey === directHit.actKey && sectionNumbersMatch(i.number, directHit.number)
    )].filter(Boolean);
  } else {
    results = searchSections(q || (directHit ? String(directHit.number) : ""), defaultAct);
  }

  if (!results.length) {
    if (q) renderChapterSearchResults(q);
    return;
  }

  const top = results[0];
  const scopeAct = resolveSearchScopeAct(q, defaultAct);
  if (!directHit && shouldShowSearchPicker(results, q, defaultAct)) {
    renderChapterSearchResults(q);
    return;
  }
  if (top.actKey !== scopeAct && !directHit) return;

  const chapterFilter = document.getElementById("chapter-filter");
  if (chapterFilter && q) chapterFilter.value = q;

  showSection(top.actKey, top.number);

  const box = document.getElementById("chapter-search-results");
  if (box) {
    box.hidden = true;
    box.innerHTML = "";
  }
}

function renderPanelSearchResults(query) {
  const box = document.getElementById("panel-search-results");
  if (!box) return;

  const q = query.trim();
  if (!q) {
    box.hidden = true;
    box.innerHTML = "";
    return;
  }

  const actScope = getPanelSearchActScope();
  const results = searchSections(q, actScope);
  if (!results.length) {
    box.hidden = false;
    box.innerHTML = `<p class="panel-search-empty">${actScope
      ? `No sections found in ${esc(ACT_CONFIG[actScope].label)} for "${esc(q)}"`
      : `No sections found for "${esc(q)}"`}</p>`;
    return;
  }

  renderSearchResultList(box, results, {
    showAct: !actScope || shouldShowSearchPicker(results, q, actScope),
    onPick: (hit) => handlePanelSearch("", hit),
  });
}

function resolvePresetHit(query, actFilter = null) {
  const q = query.trim();
  if (!q) return null;

  const parsed = parseSearchQuery(q, actFilter);
  if (actFilter && parsed.sectionNum != null) {
    const inAct = state.flatIndex.find(
      (i) => i.actKey === actFilter && sectionNumbersMatch(i.number, parsed.sectionNum)
    );
    if (inAct) return inAct;
  }

  for (const preset of SEARCH_PRESETS) {
    if (actFilter && preset.actKey !== actFilter) continue;
    if (preset.patterns.some((re) => re.test(q))) {
      const hit = state.flatIndex.find(
        (i) => i.actKey === preset.actKey && sectionNumbersMatch(i.number, preset.number)
      );
      if (hit) return hit;
    }
  }
  return null;
}

function parseSearchQuery(query, actFilter = null) {
  const raw = query.trim().toLowerCase();
  const actHint = detectActHintFromQuery(query, actFilter);
  const sectionNum = parseSectionNumberFromQuery(raw, actHint);

  const tokens = raw
    .replace(/\b(?:section|sec\.?|s\.?)\s*\d+[a-z]*\b/gi, "")
    .replace(/\b(?:ind\s*as|ias)\s*\d+[a-z]*\b/gi, "")
    .replace(/\bvs\s*\d+[a-z]*\b/gi, "")
    .replace(/(?:^|[\s,])(\d+[a-z]*)\s*$/i, "")
    .split(/[^a-z0-9]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length > 1 && !SEARCH_STOP_WORDS.has(t));

  const phrase = tokens.join(" ");

  return { raw, actHint, sectionNum, tokens, phrase };
}

function getSearchSnippet(item, query, actFilter = null) {
  const parsed = parseSearchQuery(query, actFilter);
  const hay = `${item.title} ${item.content}`.replace(/\s+/g, " ");
  const lower = hay.toLowerCase();

  let idx = -1;
  if (parsed.phrase.length > 2) idx = lower.indexOf(parsed.phrase);
  if (idx < 0) {
    for (const token of parsed.tokens) {
      idx = lower.indexOf(token);
      if (idx >= 0) break;
    }
  }
  if (idx < 0) return item.title.slice(0, 100);

  const start = Math.max(0, idx - 40);
  const end = Math.min(hay.length, idx + 100);
  return `${start > 0 ? "…" : ""}${hay.slice(start, end).trim()}${end < hay.length ? "…" : ""}`;
}

function scoreMatch(item, query, parsed) {
  let score = 0;
  const { raw, actHint, sectionNum, tokens, phrase } = parsed;
  const title = item.title.toLowerCase();
  const content = item.content.toLowerCase();
  const body = `${title} ${content}`;

  if (sectionNum != null && sectionNumbersMatch(item.number, sectionNum)) {
    score += 500;
    if (actHint && item.actKey === actHint) score += 800;
    else if (actHint && actHint !== item.actKey) score -= 400;
  }

  if (actHint === item.actKey) score += 120;
  else if (actHint && actHint !== item.actKey) score -= 200;

  if (phrase.length > 2 && title.includes(phrase)) score += 250;
  if (phrase.length > 2 && content.includes(phrase)) score += 180;

  if (raw === String(item.number).toLowerCase()) score += 300;
  if (raw.includes(`section ${item.number}`) || raw.includes(`sec ${item.number}`)) score += 220;

  if (tokens.length) {
    const matched = tokens.filter((t) => body.includes(t));
    score += matched.length * 35;
    if (matched.length === tokens.length) score += 100;
    else if (matched.length < Math.ceil(tokens.length * 0.6)) {
      if (!(actHint === item.actKey && matched.length > 0)) return 0;
    }
  } else if (!sectionNum) {
    return 0;
  }

  if (item.actLabel.toLowerCase().includes(raw)) score += 40;

  return score;
}

function searchSections(query, actFilter = null) {
  const q = normalizeChatQuery(query.trim());
  if (!q) return [];

  const parsedForScope = parseSearchQuery(q, actFilter);
  const scopeAct = parsedForScope.actHint || actFilter;

  const exact = findExactSectionSearch(q, scopeAct);
  if (exact) {
    return [{ ...exact, searchSnippet: getSearchSnippet(exact, q, scopeAct) }];
  }

  const scopedPreset = resolvePresetHit(q, scopeAct);
  if (scopedPreset) {
    return [{ ...scopedPreset, searchSnippet: getSearchSnippet(scopedPreset, q, scopeAct) }];
  }

  if (scopeAct) {
    const parsed = parseSearchQuery(q, scopeAct);
    if (parsed.sectionNum != null && parsed.actHint === scopeAct) {
      const inAct = state.flatIndex.find(
        (i) => i.actKey === scopeAct && sectionNumbersMatch(i.number, parsed.sectionNum)
      );
      if (!inAct && !parsed.tokens.length) return [];
    }
    if (!parsed.tokens.length && parsed.sectionNum == null) return [];

    const results = state.flatIndex
      .filter((item) => item.actKey === scopeAct)
      .map((item) => ({ item, score: scoreMatch(item, q, parsed) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((r) => ({ ...r.item, searchSnippet: getSearchSnippet(r.item, q, scopeAct) }));

    if (parsed.sectionNum != null) {
      const match = results.find((r) => sectionNumbersMatch(r.number, parsed.sectionNum));
      if (match) return [match, ...results.filter((r) => r !== match)];
    }
    return results;
  }

  const preset = resolvePresetHit(q, null);
  if (preset) {
    return [{ ...preset, searchSnippet: getSearchSnippet(preset, q) }];
  }

  const parsed = parseSearchQuery(q);
  if (parsed.sectionNum != null && !parsed.actHint) {
    const matches = state.flatIndex.filter((i) => sectionNumbersMatch(i.number, parsed.sectionNum));
    if (matches.length > 1) {
      return matches.slice(0, 12).map((item) => ({
        ...item,
        searchSnippet: getSearchSnippet(item, q),
      }));
    }
  }

  if (!parsed.tokens.length && parsed.sectionNum == null) return [];

  const results = state.flatIndex
    .map((item) => ({ item, score: scoreMatch(item, q, parsed) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((r) => ({ ...r.item, searchSnippet: getSearchSnippet(r.item, q) }));

  if (parsed.sectionNum != null && parsed.actHint) {
    const match = results.find(
      (r) => r.actKey === parsed.actHint && sectionNumbersMatch(r.number, parsed.sectionNum)
    );
    if (match) return [match, ...results.filter((r) => r !== match)];
  }

  return results;
}

function handlePanelSearch(query, directHit = null) {
  const q = query.trim();
  if (!q && !directHit) return;

  const actScope = getPanelSearchActScope();
  let results;

  if (directHit) {
    results = [state.flatIndex.find(
      (i) => i.actKey === directHit.actKey && sectionNumbersMatch(i.number, directHit.number)
    )].filter(Boolean);
  } else if (actScope) {
    results = searchSections(q, actScope);
  } else {
    results = searchSections(q);
  }

  if (!results.length) {
    renderPanelSearchResults(q || (directHit ? String(directHit.number) : ""));
    return;
  }

  if (!directHit && shouldShowSearchPicker(results, q, actScope)) {
    renderPanelSearchResults(q);
    return;
  }

  const top = results[0];
  const opened = openSearchResult(top, {
    actScope,
    keepSearchValue: q || undefined,
    allowCrossAct: Boolean(directHit),
  });
  if (!opened) {
    renderPanelSearchResults(q);
    return;
  }

  const box = document.getElementById("panel-search-results");
  if (box) {
    box.hidden = true;
    box.innerHTML = "";
  }
}

function esc(s) {
  const d = document.createElement("div");
  d.textContent = s || "";
  return d.innerHTML;
}

function cssAttrEscape(value) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(String(value));
  }
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Allow only http(s) and same-origin relative paths in link hrefs. */
function safeHref(url) {
  if (!url || typeof url !== "string") return "#";
  const raw = url.trim();
  if (!raw || raw === "#") return "#";
  const lower = raw.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("data:") || lower.startsWith("vbscript:")) {
    return "#";
  }
  const allowedPrefixes = ["FORM_OF_ALL_ACT/", "data/", "images/", "vendor/"];
  const normalizeRelative = (value) => value.replace(/^\.\//, "");
  if (allowedPrefixes.some((prefix) => raw.startsWith(prefix))) {
    return raw;
  }
  if (raw.startsWith("./")) {
    const normalized = normalizeRelative(raw);
    if (allowedPrefixes.some((prefix) => normalized.startsWith(prefix))) {
      return normalized;
    }
    return "#";
  }
  if (raw.startsWith("/")) {
    const normalized = raw.slice(1);
    if (allowedPrefixes.some((prefix) => normalized.startsWith(prefix))) {
      return `/${normalized}`;
    }
    return "#";
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return "#";
  }
  try {
    const parsed = new URL(raw, window.location.href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
  } catch {
    /* invalid URL */
  }
  return "#";
}

function prefetchFormManifest() {
  ensureFormManifestLoaded().catch(() => {
    /* optional background load */
  });
}

async function ensureFormManifestLoaded() {
  if (state.formManifest) return state.formManifest;
  if (!state.formManifestLoadPromise) {
    state.formManifestLoadPromise = (async () => {
      try {
        const res = await fetchWithRetry(DATA_PATHS.formManifest);
        if (!res.ok) return null;
        const data = await res.json();
        state.formManifest = data;
        return data;
      } catch {
        return null;
      }
    })();
  }
  return state.formManifestLoadPromise;
}

function verifyActsDataIntegrity() {
  const indexActs = state.actsIndex?.acts;
  if (!indexActs) return [];

  const mismatches = [];
  for (const [key, entry] of Object.entries(indexActs)) {
    if (entry?.available === false || !state.acts[key]) continue;
    const stats = getActStats(key);
    if (entry.chapters != null && stats.chapters !== entry.chapters) {
      mismatches.push({ actKey: key, field: "chapters", expected: entry.chapters, actual: stats.chapters });
    }
    if (entry.sections != null && stats.sections !== entry.sections) {
      mismatches.push({ actKey: key, field: "sections", expected: entry.sections, actual: stats.sections });
    }
  }
  if (mismatches.length) {
    console.warn("Act data integrity check:", mismatches);
  }
  return mismatches;
}

function sanitizeStoredRelatedItem(item) {
  if (!item || typeof item !== "object") return null;
  const actKey = typeof item.actKey === "string" ? item.actKey.slice(0, 64) : null;
  if (!actKey || !ACT_CONFIG[actKey]) return null;
  if (item.number == null) return null;
  return {
    actKey,
    number: item.number,
    title: typeof item.title === "string" ? item.title.slice(0, 500) : "",
    actLabel: typeof item.actLabel === "string" ? item.actLabel.slice(0, 120) : (ACT_CONFIG[actKey]?.label || actKey),
  };
}

function sanitizeChatMessage(msg) {
  if (!msg || typeof msg !== "object") return null;
  const role = msg.role === "assistant" ? "assistant" : msg.role === "user" ? "user" : null;
  if (!role) return null;

  const safe = {
    role,
    text: typeof msg.text === "string" ? msg.text.slice(0, MAX_STORED_MSG_LEN) : "",
  };

  if (Array.isArray(msg.related)) {
    safe.related = msg.related.map(sanitizeStoredRelatedItem).filter(Boolean).slice(0, 10);
  }
  if (Array.isArray(msg.suggestedQueries)) {
    safe.suggestedQueries = msg.suggestedQueries
      .filter((q) => typeof q === "string")
      .map((q) => q.slice(0, 200))
      .slice(0, 5);
  }
  if (msg.sectionNotFound === true) safe.sectionNotFound = true;
  if (msg.inlineSuggestions === true) safe.inlineSuggestions = true;
  if (msg.result && typeof msg.result === "object" && typeof msg.result.actKey === "string") {
    const actKey = msg.result.actKey.slice(0, 64);
    if (ACT_CONFIG[actKey] && msg.result.number != null) {
      safe.result = { actKey, number: msg.result.number };
    }
  }
  if (typeof msg.exportQuery === "string") {
    safe.exportQuery = msg.exportQuery.slice(0, 500);
  }
  return safe;
}

function sanitizeChatSession(session) {
  if (!session || typeof session !== "object") return null;
  const id = typeof session.id === "string" && session.id.startsWith("chat-")
    ? session.id.slice(0, 80)
    : `chat-${Date.now()}`;
  const messages = Array.isArray(session.messages)
    ? session.messages.map(sanitizeChatMessage).filter(Boolean).slice(0, 200)
    : [];
  const title = typeof session.title === "string"
    ? session.title.slice(0, MAX_STORED_SESSION_TITLE)
    : "Chat";
  const updatedAt = Number.isFinite(session.updatedAt) ? session.updatedAt : Date.now();
  return { id, title, updatedAt, messages };
}

function isValidActData(data) {
  return Boolean(data?.act && Array.isArray(data.chapters) && data.chapters.length);
}

function sectionKey(number) {
  return String(number).replace(/-/g, "").toUpperCase();
}

function buildFallbackItSectionMap() {
  const act1961 = state.acts["income-tax-1961"];
  const act2025 = state.acts["income-tax-2025"];
  if (!act1961?.chapters || !act2025?.chapters) return null;

  const from1961 = {};
  const from2025 = {};
  const keys2025 = new Set();

  for (const ch of act2025.chapters) {
    for (const sec of ch.sections) keys2025.add(sectionKey(sec.number));
  }

  for (const ch of act1961.chapters) {
    for (const sec of ch.sections) {
      const key = sectionKey(sec.number);
      const omitted = isOmittedSection(sec);
      const mapTo2025 = !omitted && keys2025.has(key) ? [key] : [];
      from1961[key] = {
        number: sec.number,
        title: sec.title,
        formerTitle: sec.formerTitle || "",
        mapTo2025,
        schedule: null,
        relocated: null,
        newRef: omitted ? "Omitted" : (mapTo2025[0] || null),
        changeType: omitted ? "OMITTED" : (mapTo2025.length ? "RENUMBERED" : "UNMAPPED"),
        method: "fallback",
      };
    }
  }

  for (const ch of act2025.chapters) {
    for (const sec of ch.sections) {
      const key = sectionKey(sec.number);
      const peer = from1961[key]?.mapTo2025?.includes(key) ? [key] : [];
      from2025[key] = {
        number: sec.number,
        title: sec.title,
        mapTo1961: peer,
        method: peer.length ? "fallback" : "unmapped",
      };
    }
  }

  const c1961 = Object.keys(from1961).length;
  const c2025 = Object.keys(from2025).length;
  return {
    source: "fallback (section map file unavailable)",
    from1961,
    from2025,
    stats: { sections1961: c1961, sections2025: c2025, mapped1961: c1961, mapped2025: c2025 },
  };
}

function resetCompareSelects() {
  for (const id of ["compare-select-1961", "compare-select-2025"]) {
    const el = document.getElementById(id);
    if (!el) continue;
    delete el.dataset.ready;
    el.innerHTML = "";
  }
}

function ensureItSectionMap() {
  if (state.itSectionMap) return true;
  state.itSectionMap = buildFallbackItSectionMap();
  return !!state.itSectionMap;
}

function canShowItCompare() {
  return !!(state.acts["income-tax-1961"]?.chapters && state.acts["income-tax-2025"]?.chapters);
}

function showCompareUnavailable(message) {
  if (!canShowItCompare()) return;
  state.currentAct = IT_COMPARE_ACT;
  renderActList();
  document.getElementById("view-home").style.display = "none";
  document.getElementById("view-section").style.display = "none";
  document.getElementById("view-chat").style.display = "none";
  const view = document.getElementById("view-compare");
  if (view) view.style.display = "block";
  setAppMode("compare");
  const msg = message || "Compare data could not be loaded. Refresh the page and ensure data/ JSON files are available.";
  for (const [headingId, bodyId] of [
    ["compare-heading-1961", "compare-body-1961"],
    ["compare-heading-2025", "compare-body-2025"],
  ]) {
    const heading = document.getElementById(headingId);
    const body = document.getElementById(bodyId);
    if (heading) heading.textContent = "Compare unavailable";
    if (body) body.textContent = msg;
  }
}

function getSectionManifestEntry(actKey, number) {
  const sk = sectionKey(number);
  return state.formManifest?.acts?.[actKey]?.sections?.[sk] || null;
}

function getMcaRulesReferenceForms() {
  const refs = state.formManifest?.acts?.["mca-rules"]?.referenceForms || [];
  return refs
    .filter((r) => r.hasPdf && r.path)
    .map((r) => ({
      name: r.name,
      href: `FORM_OF_ALL_ACT/${r.path}`,
      isLocal: true,
      isOfficial: true,
      manualFill: true,
      title: `${r.name} — MCA CSR form (print & fill manually)`,
    }));
}

function portalTitle(actKey, formName) {
  if (actKey === "fema") return `${formName} — RBI portal (file online)`;
  if (actKey === "labour") return `${formName} — Shram Suvidha / India Code`;
  if (actKey === "companies") return `${formName} — MCA e-Filing portal`;
  if (actKey === "llp") return `${formName} — MCA LLP e-Filing portal`;
  if (actKey === "it-act") return `${formName} — India Code / CERT-In / MeitY portal`;
  if (actKey === "dpdp") return `${formName} — India Code / DPB / MeitY portal`;
  if (actKey === "professional-tax") return `${formName} — MAHAGST portal (PTRC / PTEC e-Filing)`;
  if (actKey === "epf") return `${formName} — EPFO portal (epfindia.gov.in / Unified Portal)`;
  if (actKey === "esi") return `${formName} — ESIC portal (esic.gov.in / portal.esic.gov.in)`;
  if (actKey === "gratuity") return `${formName} — MoLE / Shram Suvidha (labour.gov.in)`;
  if (actKey === "shop-establishment") return `${formName} — Maharashtra LMS (lms.mahaonline.gov.in)`;
  if (actKey === "pmla") return `${formName} — FIU-IND / FINGate (fiuindia.gov.in)`;
  if (actKey === "banking-regulation") {
    return `${formName} — RBI / India Code (Banking Regulation Act 1949)`;
  }
  if (actKey === "consumer-protection") {
    return `${formName} — E-Daakhil / India Code (Consumer Protection Act 2019)`;
  }
  if (actKey === "msme-development") {
    return `${formName} — Udyam / MSME Ministry (MSMED Act 2006)`;
  }
  if (actKey === "insolvency-bankruptcy") {
    return `${formName} — IBBI / NCLT (IBC 2016)`;
  }
  return `${formName} — government portal (download or e-File utility)`;
}

function mergeOfficialWithPortal(official, portal) {
  if (!official.length) return [];
  const seen = new Set(official.map((f) => f.name));
  for (const p of portal) {
    if (!seen.has(p.name)) official.push(p);
  }
  return official;
}

function buildDefaultPortalLink(actKey, defaultForm) {
  if (!defaultForm?.url) return null;
  return {
    name: defaultForm.name,
    href: defaultForm.url,
    isLocal: false,
    isPortal: true,
    default: true,
    title: portalTitle(actKey, defaultForm.name),
  };
}

/** Drop empty index PDF; show section default portal when no named/local forms exist. */
function finishSectionForms(result, actKey, forms) {
  if (result.some((f) => f.isLocal)) return result;
  const named = result.filter((f) => f.name !== "Section forms (PDF)" && !f.default);
  if (named.length) return result;
  const portal = buildDefaultPortalLink(actKey, forms.find((f) => f.default));
  return portal ? [portal] : [];
}

function getManifestLocalPdfLinks(manifestEntry) {
  if (!manifestEntry) return [];
  const links = [];
  const seen = new Set();
  const push = (name, path, extra = {}) => {
    if (!name || !path || seen.has(name)) return;
    seen.add(name);
    links.push({ name, href: `FORM_OF_ALL_ACT/${path}`, isLocal: true, ...extra });
  };
  if (manifestEntry.sectionPdf?.hasPdf && manifestEntry.sectionPdf.path) {
    push("Section forms (PDF)", manifestEntry.sectionPdf.path);
  }
  for (const form of manifestEntry.forms || []) {
    if (form.hasPdf && form.path) {
      push(form.name, form.path, { isOfficial: Boolean(form.official) });
    }
  }
  return links;
}

/** Named official PDFs first; otherwise portal links (Form 16, ITR portal, etc.). */
function resolveCuratedFormLinks(official, portal) {
  const merged = mergeOfficialWithPortal(official, portal);
  return merged.length ? merged : portal;
}

const CURATED_DEDUPE_ACTS = new Set([
  "income-tax-1961",
  "income-tax-2025",
  "banking-regulation",
  "consumer-protection",
  "msme-development",
  "insolvency-bankruptcy",
]);

function finishCuratedSectionForms(out, actKey, forms, official, portal, dedupe = false) {
  const links = resolveCuratedFormLinks(official, portal);
  let merged = links.length ? [...out, ...links] : out;
  if (dedupe) {
    const seen = new Set();
    merged = merged.filter((f) => {
      if (seen.has(f.name)) return false;
      seen.add(f.name);
      return true;
    });
  }
  return finishSectionForms(merged, actKey, forms);
}

function getFormsForSection(actKey, number) {
  const forms = state.sectionForms?.sections?.[actKey]?.[sectionKey(number)];
  if (!Array.isArray(forms)) return [];

  const namedFormDefs = forms.filter((f) => !f.default);
  const itIncomeTax = actKey === "income-tax-2025" || actKey === "income-tax-1961";
  const gstAct = actKey === "gst";
  const femaAct = actKey === "fema";
  const labourAct = actKey === "labour";
  const companiesAct = actKey === "companies";
  const llpAct = actKey === "llp";
  const itActAct = actKey === "it-act";
  const dpdpAct = actKey === "dpdp";
  const ptAct = actKey === "professional-tax";
  const epfAct = actKey === "epf";
  const esiAct = actKey === "esi";
  const gratuityAct = actKey === "gratuity";
  const seAct = actKey === "shop-establishment";
  const pmlaAct = actKey === "pmla";
  const bankingRegulationAct = actKey === "banking-regulation";
  const consumerProtectionAct = actKey === "consumer-protection";
  const msmeDevelopmentAct = actKey === "msme-development";
  const insolvencyBankruptcyAct = actKey === "insolvency-bankruptcy";
  const mcaRulesAct = actKey === "mca-rules";
  const curatedAct = itIncomeTax || femaAct || labourAct || companiesAct || llpAct || itActAct || dpdpAct || ptAct || epfAct || esiAct || gratuityAct || seAct || pmlaAct || bankingRegulationAct || consumerProtectionAct || msmeDevelopmentAct || insolvencyBankruptcyAct;

  const manifestEntry = getSectionManifestEntry(actKey, number);
  const out = [];

  if ((itIncomeTax || gstAct || bankingRegulationAct || consumerProtectionAct || msmeDevelopmentAct || insolvencyBankruptcyAct) && manifestEntry) {
    for (const link of getManifestLocalPdfLinks(manifestEntry)) {
      const enriched =
        gstAct && link.name !== "Section forms (PDF)"
          ? {
              ...link,
              manualFill: true,
              isOfficial: true,
              title: `${link.name} — fillable GST specimen (click fields, save, file on gst.gov.in)`,
            }
          : bankingRegulationAct && link.name !== "Section forms (PDF)"
            ? {
                ...link,
                manualFill: true,
                isOfficial: true,
                title: `${link.name} — RBI Banking Regulation form (click fields, print, file with RBI)`,
              }
            : consumerProtectionAct && link.name !== "Section forms (PDF)"
              ? {
                  ...link,
                  manualFill: true,
                  isOfficial: true,
                  title: `${link.name} — Consumer Commission form (click fields, file on edaakhil.nic.in)`,
                }
              : msmeDevelopmentAct && link.name !== "Section forms (PDF)"
                ? {
                    ...link,
                    manualFill: true,
                    isOfficial: true,
                    title: `${link.name} — MSME form (click fields, file on udyamregistration.gov.in)`,
                  }
                : insolvencyBankruptcyAct && link.name !== "Section forms (PDF)"
                  ? {
                      ...link,
                      manualFill: true,
                      isOfficial: true,
                      title: `${link.name} — IBBI form (click fields, file on NCLT / IBBI portal)`,
                    }
                  : link;
      if (!out.some((f) => f.name === enriched.name)) out.push(enriched);
    }
  } else if (namedFormDefs.length && manifestEntry?.sectionPdf?.hasPdf && manifestEntry.sectionPdf.path) {
    out.push({
      name: "Section forms (PDF)",
      href: `FORM_OF_ALL_ACT/${manifestEntry.sectionPdf.path}`,
      isLocal: true,
    });
  }

  const official = [];
  const portal = [];

  for (const form of namedFormDefs) {
    const link = resolveFormLink(actKey, number, form);
    if (!link) continue;
    if (curatedAct) {
      if (link.isLocal) {
        official.push({ ...link, manualFill: true });
      } else if (link.isOfficial) {
        official.push({ ...link, manualFill: true });
      } else if (link.href && link.href !== "#") {
        portal.push({ ...link, isPortal: true, title: portalTitle(actKey, form.name) });
      }
      continue;
    }
    if (mcaRulesAct) {
      if (link.isLocal && manifestEntry?.forms?.find((f) => f.name === form.name)?.official) {
        official.push({
          ...link,
          isOfficial: true,
          manualFill: true,
          title: `${form.name} — MCA CSR form (print & fill manually)`,
        });
      } else if (link.href && link.href !== "#") {
        out.push(link);
      }
      continue;
    }
    out.push(link);
  }

  if (gstAct) {
    return finishSectionForms(out, actKey, forms);
  }
  if (mcaRulesAct) {
    if (official.length) return finishSectionForms([...out, ...official], actKey, forms);
    if (!out.some((f) => f.isOfficial)) {
      for (const ref of getMcaRulesReferenceForms()) {
        if (!out.some((f) => f.name === ref.name)) out.push(ref);
      }
    }
    return finishSectionForms(out, actKey, forms);
  }
  if (curatedAct) {
    return finishCuratedSectionForms(out, actKey, forms, official, portal, CURATED_DEDUPE_ACTS.has(actKey));
  }

  for (const form of namedFormDefs) {
    const link = resolveFormLink(actKey, number, form);
    if (link && !out.some((f) => f.name === link.name)) out.push(link);
  }
  return finishSectionForms(out, actKey, forms);
}

function resolveFormLink(actKey, number, form) {
  if (form.default) {
    return { ...form, href: form.url, isLocal: false };
  }
  const sk = sectionKey(number);
  const manifestForms = state.formManifest?.acts?.[actKey]?.sections?.[sk]?.forms;
  const local = manifestForms?.find((f) => f.name === form.name);
  if (local?.hasPdf && local.path) {
    return {
      ...form,
      href: `FORM_OF_ALL_ACT/${local.path}`,
      isLocal: true,
      isOfficial: Boolean(local.official),
    };
  }
  return { ...form, href: form.url || "#", isLocal: false };
}

function getFormsPanelContext() {
  if (state.currentSection) {
    const { actKey, number } = state.currentSection;
    const actLabel = ACT_CONFIG[actKey]?.label || actKey;
    const forms = getFormsForSection(actKey, number);
    let hint = "";
    const hasNamedForms = forms.some((f) => f.name !== "Section forms (PDF)" && !f.default);
    const hasLocalPdfs = forms.some((f) => f.isLocal);
    if (actKey === "income-tax-2025" && String(number) === "192") {
      hint = "Bill 2025 §192 is block-assessment (not salary TDS). For Form 16 / Form 24Q open §392 (Salary) or §390 (TDS). For ITR open §263 (Return of income) or §123 (deductions).";
    } else if (actKey === "income-tax-2025" && !hasNamedForms && !hasLocalPdfs) {
      hint = "No section-specific form. For ITR try §263–§267; for Form 16 try §392 or §390; for 80C/ITR-1 try §123.";
    } else if (actKey === "income-tax-1961" && !hasNamedForms && !hasLocalPdfs) {
      hint = "No section-specific form. For ITR try §139; for Form 16/24Q try §192; for 26AS try §143; for 80C try §80C.";
    } else if (actKey === "income-tax-2025" && !forms.length) {
      hint = "No government printable form for this section (law provision only). Open a return/TDS section for ITR or Form 16 PDFs.";
    } else if (actKey === "mca-rules" && forms.some((f) => f.isOfficial)) {
      hint = "CSR forms from MCA / India Code — print, fill manually, file on MCA e-Filing or include in Board's Report.";
    } else if (actKey === "fema" && forms.some((f) => f.isOfficial || f.manualFill)) {
      hint = "RBI FEMA forms — print, fill manually, file with AD bank / RBI portal as applicable.";
    } else if (actKey === "labour" && forms.some((f) => f.isOfficial)) {
      hint = "Official India Code labour forms — print & fill manually, file on Shram Suvidha portal.";
    } else if ((actKey === "companies" || actKey === "llp") && forms.some((f) => f.isOfficial)) {
      hint = "MCA forms from India Code — print, fill manually, file on MCA e-Filing with DSC.";
    } else if ((actKey === "it-act" || actKey === "dpdp") && forms.some((f) => f.isOfficial)) {
      hint = "Forms from India Code / MeitY rules — print, fill manually, file with prescribed authority.";
    } else if (actKey === "gst" && forms.some((f) => f.isLocal)) {
      hint = "Fillable GST return specimens (portal table layout) — open PDF, click fields to type amounts, save/print, then file on gst.gov.in.";
    } else if (actKey === "professional-tax" && forms.some((f) => f.isOfficial)) {
      hint = "Official MAHAGST Profession Tax forms — print, fill manually, file on mahagst.gov.in (PTRC/PTEC).";
    } else if (actKey === "epf" && forms.some((f) => f.isOfficial)) {
      hint = "Official EPFO forms from epfindia.gov.in — print, fill manually, file on Unified Portal or with employer.";
    } else if (actKey === "esi" && forms.some((f) => f.isOfficial)) {
      hint = "Official ESIC forms from esic.gov.in — print, fill manually, file on portal.esic.gov.in or with branch office.";
    } else if (actKey === "gratuity" && forms.some((f) => f.isOfficial)) {
      hint = "Official Gratuity forms (Central Rules 1972) from labour.gov.in — print, fill manually, submit to employer or Controlling Authority.";
    } else if (actKey === "shop-establishment" && forms.some((f) => f.isOfficial)) {
      hint = "Official Maharashtra S&E forms (Rules 2018) — print, fill manually, file on lms.mahaonline.gov.in.";
    } else if (actKey === "pmla" && forms.some((f) => f.isOfficial)) {
      hint = "Official PMLA forms from FIU-IND — print & fill manually; file CTR/STR/CCR on FINGate (fingate.gov.in).";
    } else if (actKey === "banking-regulation" && forms.some((f) => f.isLocal || f.isOfficial)) {
      hint = "RBI Banking Regulation forms - open PDF, click fields to type, save/print, submit to RBI as applicable.";
    } else if (actKey === "banking-regulation") {
      hint = "Open Section forms (PDF) for the form index, or India Code for the full Act text.";
    } else if (actKey === "consumer-protection" && forms.some((f) => f.isLocal || f.isOfficial)) {
      hint = "Consumer Commission forms - open PDF, type in fields, save/print, file on edaakhil.nic.in or before the Commission.";
    } else if (actKey === "consumer-protection") {
      hint = "Open Section forms (PDF) for the form index, or India Code for the full Act text.";
    } else if (actKey === "msme-development" && forms.some((f) => f.isLocal || f.isOfficial)) {
      hint = "MSME Ministry forms - open PDF, type in fields, save/print, file on udyamregistration.gov.in or with DIC / MSEFC.";
    } else if (actKey === "msme-development") {
      hint = "Open Section forms (PDF) for the form index, or India Code for the full Act text.";
    } else if (actKey === "insolvency-bankruptcy" && forms.some((f) => f.isLocal || f.isOfficial)) {
      hint = "IBBI forms - open PDF, type in fields, save/print, file on NCLT / IBBI portal (ibbi.gov.in).";
    } else if (actKey === "insolvency-bankruptcy") {
      hint = "Open Section forms (PDF) for the form index, or India Code for the full Code text.";
    }
    return {
      context: `${actLabel} — Section ${number}`,
      hint,
      forms,
    };
  }
  if (state.currentAct) {
    const portal = state.sectionForms?.actPortals?.[state.currentAct];
    return {
      context: ACT_CONFIG[state.currentAct]?.label || state.currentAct,
      hint: "Open a section for section-specific forms.",
      forms: portal
        ? [{ name: portal.name, href: portal.url, url: portal.url, default: true, isPortal: true }]
        : [],
    };
  }
  return {
    context: "All acts",
    hint: "Select an act and open a section to see linked government forms.",
    forms: [],
  };
}

const IT_COMPARE_ACTS = new Set(["income-tax-1961", "income-tax-2025"]);

function getItComparePeerAct(actKey) {
  if (actKey === "income-tax-1961") return "income-tax-2025";
  if (actKey === "income-tax-2025") return "income-tax-1961";
  return null;
}

function getItCompareEntry(actKey, number) {
  if (!state.itSectionMap || !IT_COMPARE_ACTS.has(actKey)) return null;
  const key = sectionKey(number);
  if (actKey === "income-tax-1961") return state.itSectionMap.from1961?.[key] || null;
  return state.itSectionMap.from2025?.[key] || null;
}

function isItCompareOmittedEntry(entry, section) {
  if (!entry) return false;
  if (entry.changeType === "OMITTED" || /^omitted$/i.test(entry.newRef || "")) return true;
  return isOmittedSection(section || { title: entry.title });
}

function getItCompareFormerTitle(entry, section) {
  if (section?.formerTitle) return String(section.formerTitle).trim();
  if (!entry) return "";
  if (entry.formerTitle) return entry.formerTitle;
  if (entry.title && !isOmittedSection({ title: entry.title })) return entry.title;
  return "";
}

function formatItCompareNote(entry) {
  if (!entry) return "";
  if (entry.changeType === "OMITTED") return "Omitted in Bill 2025";
  if (entry.changeType === "REDUNDANT") return "Redundant / consolidated in Bill 2025";
  if (entry.schedule) return `Moved to ${entry.schedule}`;
  if (entry.relocated) return entry.relocated;
  if (entry.changeType) return entry.changeType.replace(/_/g, " ");
  return "";
}

function buildItCompareLinks(actKey, number) {
  const peerAct = getItComparePeerAct(actKey);
  if (!peerAct || !state.itSectionMap) return [];

  const entry = getItCompareEntry(actKey, number);
  if (!entry) return [];

  const peerLabel = ACT_CONFIG[peerAct]?.label || peerAct;
  const links = [];
  const peerKeys = actKey === "income-tax-1961"
    ? (entry.mapTo2025 || [])
    : (entry.mapTo1961 || []);

  for (const peerKey of getValidMapPeers(actKey, peerKeys)) {
    const found = findSectionInAct(peerAct, peerKey);
    if (!found) continue;
    links.push({
      actKey: peerAct,
      actLabel: peerLabel,
      number: found.section.number,
      title: found.section.title,
      note: formatItCompareNote(entry),
    });
  }

  if (!links.length && (entry.schedule || entry.relocated || entry.changeType === "OMITTED" || entry.changeType === "REDUNDANT")) {
    links.push({
      actKey: peerAct,
      actLabel: peerLabel,
      number: null,
      title: formatItCompareNote(entry) || "No direct section in Bill 2025",
      note: entry.schedule || entry.newRef || "",
      static: true,
    });
  }

  return links;
}

function isOmittedSection(sec) {
  const title = (sec?.title || "").trim().toLowerCase().replace(/\s+/g, "");
  if (
    title === "omitted." ||
    title === "omitted" ||
    title === "[omitted.]" ||
    title === "[omitted.]." ||
    title === "[omitted]." ||
    title === "[repealed.]" ||
    title === "[repealed.]." ||
    title === "[repealed]."
  ) {
    return true;
  }
  const content = (sec?.content || "").trim();
  return /^\[?(?:Omitted|Repealed)\.?\]?\s*\.?$/i.test(content.replace(/^Section\s+[\w.]+\.\s*/i, "").trim());
}

function hasSubstantiveOmittedContent(section) {
  const raw = (section?.content || "").trim();
  if (raw.length < 200) return false;
  const body = pdfStripDuplicateSectionHeaders(raw, section, section.chapterTitle || "");
  return body.length > 150;
}

function isThinSectionContent(section) {
  if (!section || isOmittedSection(section)) return false;
  const raw = (section.content || "").trim();
  if (raw.length >= 200) return false;
  const body = pdfStripDuplicateSectionHeaders(raw, section, section.chapterTitle || "");
  return body.length < 120;
}

function cleanOmittedLabel(text) {
  return (text || "")
    .replace(/^\[+/, "")
    .replace(/\]\.+$/g, "")
    .replace(/\]+$/g, "")
    .replace(/^omitted\.?$/i, "Omitted")
    .replace(/^repealed\.?$/i, "Repealed")
    .trim();
}

function getOmittedSectionPanelTitle(sec, mapEntry) {
  const fromMap = getItCompareFormerTitle(mapEntry, sec);
  if (fromMap) return fromMap;
  const content = sec?.content || "";
  const match = content.match(/\[([^\]]+)\]\s*Omitted by/i);
  if (match && !/^(?:Omitted|Repealed)/i.test(match[1])) return cleanOmittedLabel(match[1]);
  const bracket = content.match(/\[([^\]]+)\][.—\-–\s]*(?:Omitted|Repealed)/i);
  if (bracket && !/^(?:Omitted|Repealed)/i.test(bracket[1])) return cleanOmittedLabel(bracket[1]);
  if (isOmittedSection(sec)) {
    const title = (sec?.title || "").toLowerCase();
    if (title.includes("repealed")) return "Repealed";
    return "Omitted";
  }
  return cleanOmittedLabel(sec?.title) || "Omitted";
}

function formatOmittedSectionBody(sec, mapEntry) {
  const content = (sec?.content || "").trim();
  const match = content.match(/\[([^\]]+)\]\s*(Omitted by[\s\S]+)/i);
  if (match) return `${cleanOmittedLabel(match[1])}\n\n${match[2].trim()}`;
  const repealedMatch = content.match(/\[Repealed by[\s\S]+/i);
  if (repealedMatch) return repealedMatch[0].replace(/^\[|\]$/g, "").trim();
  const omittedLine = content.split("\n").map((line) => line.trim()).find((line) => /Omitted by/i.test(line));
  if (omittedLine) return omittedLine;
  if (isOmittedSection(sec)) {
    const label = getOmittedSectionPanelTitle(sec, mapEntry).toLowerCase();
    const mapTitle = getItCompareFormerTitle(mapEntry, sec)
      || (mapEntry?.title && !isOmittedSection({ title: mapEntry.title }) ? mapEntry.title : "");
    const lines = [];
    if (mapTitle) lines.push(`Former heading: ${mapTitle}`);
    if (label === "repealed") {
      lines.push(`Section ${sec.number} has been repealed and is not operative in the Income Tax Act, 1961.`);
    } else {
      lines.push(`Section ${sec.number} is omitted and has no operative text in the Income Tax Act, 1961.`);
    }
    if (mapEntry?.changeType === "OMITTED" || /^omitted$/i.test(mapEntry?.newRef || "")) {
      lines.push("This section was also omitted in the Income Tax Bill, 2025.");
    }
    return lines.join("\n\n");
  }
  return content.replace(/\[Omitted\.\]\.?/gi, "Omitted.").trim();
}

function getSectionDisplayTitle(section, mapEntry) {
  return isOmittedSection(section)
    ? getOmittedSectionPanelTitle(section, mapEntry)
    : section.title;
}

function getSectionDisplayContent(section, chapterTitle, mapEntry) {
  if (isOmittedSection(section)) {
    if (hasSubstantiveOmittedContent(section)) {
      const raw = (section.content || "").trim();
      const body = pdfStripDuplicateSectionHeaders(raw, section, chapterTitle) || raw;
      const former = getItCompareFormerTitle(mapEntry, section);
      const lines = ["This section is omitted in the Income Tax Act, 1961. Historical text is preserved below."];
      if (former) lines.unshift(`Former heading: ${former}`);
      return `${lines.join("\n\n")}\n\n${body}`;
    }
    return formatOmittedSectionBody(section, mapEntry);
  }
  const raw = (section.content || "").trim();
  const stripped = pdfStripDuplicateSectionHeaders(raw, section, chapterTitle);
  const body = stripped || raw;
  if (isThinSectionContent(section) && mapEntry?.mapTo2025?.length) {
    const peers = mapEntry.mapTo2025.join(", ");
    return `${body}\n\n[Note: Full section text could not be loaded from the 1961 PDF import. See Bill 2025 Section ${peers} on the right for the updated law.]`;
  }
  if (!stripped && raw.length > 60) return raw;
  return body;
}

function sectionNumbersMatch(a, b) {
  return sectionKey(a) === sectionKey(b);
}

function parseSectionRef(value) {
  const raw = String(value).trim();
  if (/^\d+$/.test(raw)) return parseInt(raw, 10);
  return raw;
}

function compareSectionNumber(a, b) {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

function getOrderedSections(actKey) {
  const act = state.acts[actKey];
  if (!act?.chapters) return [];
  const sections = [];
  for (const ch of act.chapters) {
    for (const sec of ch.sections) sections.push(sec);
  }
  return sections.sort((a, b) => compareSectionNumber(a.number, b.number));
}

function findSectionInAct(actKey, number) {
  for (const ch of state.acts[actKey].chapters) {
    const sec = ch.sections.find((s) => sectionNumbersMatch(s.number, number));
    if (sec) return { section: sec, chapterTitle: ch.title };
  }
  return null;
}

function getRelatedSections(actKey, currentNumber) {
  const found = findSectionInAct(actKey, currentNumber);
  if (!found) return [];

  const { section } = found;
  const validNumbers = new Set(getOrderedSections(actKey).map((s) => sectionKey(s.number)));
  const text = `${section.content} ${section.explanation || ""}`;
  const refs = new Set();
  const patterns = [/\bsection\s*[-]?\s*(\d+[A-Z]?)\b/gi, /\bsec\.?\s*(\d+[A-Z]?)\b/gi];

  for (const re of patterns) {
    let m;
    while ((m = re.exec(text))) {
      const ref = parseSectionRef(m[1]);
      if (!sectionNumbersMatch(ref, currentNumber) && validNumbers.has(sectionKey(ref))) {
        refs.add(sectionKey(ref));
      }
    }
  }

  return [...refs]
    .map((key) => getOrderedSections(actKey).find((s) => sectionKey(s.number) === key))
    .filter(Boolean)
    .slice(0, 10);
}

function renderSectionNav(actKey, number) {
  const ordered = getOrderedSections(actKey);
  const idx = ordered.findIndex((s) => sectionNumbersMatch(s.number, number));
  const prev = idx > 0 ? ordered[idx - 1] : null;
  const next = idx >= 0 && idx < ordered.length - 1 ? ordered[idx + 1] : null;
  const related = getRelatedSections(actKey, number);

  const prevBtn = document.getElementById("section-prev");
  const nextBtn = document.getElementById("section-next");
  const relatedBtn = document.getElementById("section-related-btn");
  const relatedPanel = document.getElementById("section-related-panel");

  prevBtn.disabled = !prev;
  prevBtn.querySelector(".section-nav-title").textContent = prev ? `Section ${prev.number}` : "";
  prevBtn.onclick = prev ? () => showSection(actKey, prev.number) : null;

  nextBtn.disabled = !next;
  nextBtn.querySelector(".section-nav-title").textContent = next ? `Section ${next.number}` : "";
  nextBtn.onclick = next ? () => showSection(actKey, next.number) : null;

  relatedPanel.hidden = true;
  relatedPanel.innerHTML = "";

  if (related.length) {
    relatedBtn.disabled = false;
    relatedBtn.querySelector(".section-nav-related-title").textContent =
      `${related.length} section${related.length > 1 ? "s" : ""}`;
    relatedPanel.innerHTML = related.map((s) => `
      <button type="button" class="section-related-link" data-number="${esc(String(s.number))}">
        Sec ${s.number}. ${esc(s.title)}
      </button>
    `).join("");
    relatedBtn.onclick = () => {
      relatedPanel.hidden = !relatedPanel.hidden;
    };
    relatedPanel.querySelectorAll(".section-related-link").forEach((btn) => {
      btn.addEventListener("click", () => {
        showSection(actKey, parseSectionRef(btn.dataset.number));
      });
    });
  } else {
    relatedBtn.disabled = true;
    relatedBtn.querySelector(".section-nav-related-title").textContent = "";
    relatedBtn.onclick = null;
  }

}

function handleItCompareActClick() {
  if (!canShowItCompare()) {
    showCompareUnavailable("Income Tax 1961 and 2025 data must load before compare works. Check that data/*.json files are present.");
    return;
  }
  if (!ensureItSectionMap()) {
    showCompareUnavailable();
    return;
  }
  if (state.currentAct !== IT_COMPARE_ACT) {
    enterItCompareMode();
    return;
  }
  if (!isChapterPanelVisible()) {
    renderItCompareChapterPanel();
  }
  showCompare({ number1961: state.itCompare.section1961 ?? 1 });
}

function enterItCompareMode(number1961) {
  if (!canShowItCompare() || !ensureItSectionMap()) {
    showCompareUnavailable();
    return;
  }
  state.currentAct = IT_COMPARE_ACT;
  state.currentSection = null;
  const chapterFilter = document.getElementById("chapter-filter");
  if (chapterFilter) chapterFilter.value = "";
  closeChapterSearchResults();
  renderActList();
  renderItCompareChapterPanel();
  const start = number1961 ?? state.itCompare.section1961 ?? 1;
  showCompare({ number1961: start });
}

function renderItCompareChapterPanel() {
  const nav = document.getElementById("chapter-nav");
  const panel = document.getElementById("chapter-panel");
  const titleEl = document.getElementById("chapter-panel-title");
  const metaEl = document.getElementById("chapter-panel-meta");
  if (!nav || !panel || !titleEl || !metaEl) return;

  const chapterFilter = document.getElementById("chapter-filter");
  if (chapterFilter) chapterFilter.value = "";
  closeChapterSearchResults();
  updateSearchPlaceholders();

  openChapterPanel();
  titleEl.textContent = "IT Compare · 1961 vs 2025";
  const stats = state.itSectionMap?.stats;
  metaEl.textContent = stats
    ? `${stats.sections1961} sections (1961) mapped to ${stats.sections2025} (2025)`
    : "Choose a 1961 section to compare";
  nav.scrollTop = 0;

  const ordered = getOrderedSections("income-tax-1961");
  if (!ordered.length) {
    metaEl.textContent = "Could not load 1961 sections — check data/income-tax-1961.json";
    nav.innerHTML = `<p class="chapter-panel-empty">Section list unavailable. Refresh the page and check data/income-tax-1961.json is present.</p>`;
    return;
  }

  nav.innerHTML = `
    <div class="chapter-group open compare-chapter-group">
      <button class="chapter-toggle" type="button" aria-expanded="true">
        <span class="chapter-chevron">›</span>
        <span class="chapter-title">Income Tax Act 1961</span>
        <span class="chapter-count">${ordered.length}</span>
      </button>
      <ul class="section-list">
        ${ordered.map((sec) => {
          const entry = getItCompareEntry("income-tax-1961", sec.number);
          const peerLabel = formatCompareChapterPeer(entry, sec.number);
          const omitted = isOmittedSection(sec);
      const former = getItCompareFormerTitle(entry, sec);
          const label = omitted
            ? (former || getOmittedSectionPanelTitle(sec, entry))
            : sec.title;
          const active = state.itCompare.section1961 != null
            && sectionNumbersMatch(state.itCompare.section1961, sec.number);
          return `
            <li>
              <button class="section-link compare-section-link${active ? " active" : ""}${omitted ? " section-link-omitted" : ""}"
                type="button"
                data-number="${esc(String(sec.number))}">
                <span class="compare-section-link-main">Sec ${esc(String(sec.number))}. ${esc(label)}</span>
                <span class="compare-section-link-peer">${esc(peerLabel)}</span>
              </button>
            </li>`;
        }).join("")}
      </ul>
    </div>
  `;

  nav.querySelectorAll(".compare-section-link").forEach((btn) => {
    btn.addEventListener("click", () => {
      showCompare({ number1961: parseSectionRef(btn.dataset.number) });
    });
  });

  applyChapterFilter(document.getElementById("chapter-filter")?.value || "");
  requestAnimationFrame(syncChapterPanelOffset);
}

function describeCompareGap(actKey, section1961) {
  const entry = getItCompareEntry("income-tax-1961", section1961);
  const secLabel = `Section ${section1961}`;

  if (!entry) {
    return {
      heading: "No mapping recorded",
      body: `${secLabel} has no mapping entry in the CBDT comparison chart.`,
    };
  }

  if (entry.changeType === "OMITTED" || /^omitted$/i.test(entry.newRef || "")) {
    const sec1961 = findSectionInAct("income-tax-1961", section1961)?.section;
    const former = getItCompareFormerTitle(entry, sec1961);
    const formerLine = former ? ` Former heading: ${former}.` : "";
    return {
      heading: "Omitted in Bill 2025",
      body: `${secLabel} of the Income Tax Act, 1961 was omitted in the Income Tax Bill, 2025. There is no corresponding section in the new law.${formerLine} Use the Bill 2025 dropdown to browse other sections independently.`,
      empty: true,
    };
  }

  if (entry.changeType === "REDUNDANT" || /^redundant$/i.test(entry.newRef || "")) {
    return {
      heading: "Redundant / consolidated",
      body: `${secLabel} was made redundant or consolidated in the Bill 2025. ${entry.title && !isOmittedSection({ title: entry.title }) ? `Original heading: ${entry.title}` : ""}`.trim(),
      empty: true,
    };
  }

  if (entry.schedule) {
    return {
      heading: `Moved to ${entry.schedule}`,
      body: `${secLabel} was relocated to ${entry.schedule} in the Bill 2025 rather than a numbered section.`,
      empty: true,
    };
  }

  if (entry.relocated) {
    return {
      heading: "Relocated in Bill 2025",
      body: `${secLabel} maps to: ${entry.relocated}`,
      empty: true,
    };
  }

  if (actKey === "income-tax-2025") {
    return {
      heading: "No counterpart section",
      body: `${secLabel} has no direct Bill 2025 section. Choose a Bill 2025 section from the dropdown to browse independently.`,
      empty: true,
    };
  }

  return {
    heading: "No mapping available",
    body: `${secLabel} could not be linked to a Bill 2025 section.`,
    empty: true,
  };
}

function formatCompareChapterPeer(entry, sectionNumber) {
  if (isItCompareOmittedEntry(entry)) {
    const sec1961 = findSectionInAct("income-tax-1961", sectionNumber)?.section;
    const former = getItCompareFormerTitle(entry, sec1961);
    if (former) return `→ Omitted · ${former.length > 42 ? `${former.slice(0, 40)}…` : former}`;
    return "→ No section in Bill 2025";
  }
  const peers = getValidMapPeers("income-tax-1961", entry?.mapTo2025);
  if (peers.length) return `→ ${peers.join(", ")}`;
  if (entry?.changeType === "REDUNDANT" || /^redundant$/i.test(entry?.newRef || "")) return "→ Redundant";
  if (entry?.schedule) return `→ ${entry.schedule}`;
  if (entry?.relocated) return `→ ${entry.relocated}`;
  return "—";
}

function getValidMapPeers(fromActKey, peerKeys) {
  const peerAct = getItComparePeerAct(fromActKey);
  if (!peerAct) return [];
  return (peerKeys || []).filter((key) => findSectionInAct(peerAct, key));
}

function resolveCompareNumbers({ number1961, number2025, fromAct, number } = {}) {
  const explicit2025 = number2025 !== undefined;

  if (fromAct && number != null && IT_COMPARE_ACTS.has(fromAct)) {
    const entry = getItCompareEntry(fromAct, number);
    if (fromAct === "income-tax-1961") {
      number1961 = number;
      number2025 = getValidMapPeers(fromAct, entry?.mapTo2025)[0] ?? null;
    } else {
      number2025 = number;
      number1961 = getValidMapPeers(fromAct, entry?.mapTo1961)[0] ?? null;
    }
  }

  if (number1961 == null && number2025 != null) {
    const entry = getItCompareEntry("income-tax-2025", number2025);
    number1961 = getValidMapPeers("income-tax-2025", entry?.mapTo1961)[0] ?? null;
  }
  if (number2025 == null && number1961 != null && !explicit2025) {
    const entry = getItCompareEntry("income-tax-1961", number1961);
    number2025 = getValidMapPeers("income-tax-1961", entry?.mapTo2025)[0] ?? null;
  }
  if (number1961 == null) number1961 = 1;
  if (number2025 == null && !explicit2025) {
    const entry = getItCompareEntry("income-tax-1961", number1961);
    number2025 = getValidMapPeers("income-tax-1961", entry?.mapTo2025)[0] ?? null;
  }

  if (!explicit2025) {
    const entry1961 = getItCompareEntry("income-tax-1961", number1961);
    const sec1961 = findSectionInAct("income-tax-1961", number1961)?.section;
    if (isItCompareOmittedEntry(entry1961, sec1961)) {
      number2025 = null;
    }
  }

  return { number1961, number2025 };
}

function ensureCompareSelects() {
  const sel1961 = document.getElementById("compare-select-1961");
  const sel2025 = document.getElementById("compare-select-2025");
  if (!sel1961 || !sel2025) return;

  const secs1961 = getOrderedSections("income-tax-1961");
  const secs2025 = getOrderedSections("income-tax-2025");
  if (!secs1961.length || !secs2025.length) return;

  if (!sel1961.dataset.ready || sel1961.options.length === 0) {
    delete sel1961.dataset.ready;
    sel1961.innerHTML = secs1961.map((sec) => {
      const entry = getItCompareEntry("income-tax-1961", sec.number);
      const label = isOmittedSection(sec) ? getOmittedSectionPanelTitle(sec, entry) : sec.title;
      return `<option value="${esc(String(sec.number))}">Sec ${esc(String(sec.number))}. ${esc(label)}</option>`;
    }).join("");
    sel1961.dataset.ready = "1";
    if (!sel1961.dataset.bound) {
      sel1961.dataset.bound = "1";
      sel1961.addEventListener("change", () => {
        showCompare({ number1961: parseSectionRef(sel1961.value) });
      });
    }
  }

  if (!sel2025.dataset.ready || sel2025.options.length === 0) {
    delete sel2025.dataset.ready;
    sel2025.innerHTML = `<option value="${COMPARE_NO_PEER}">— No counterpart in Bill 2025 —</option>`
      + secs2025.map((sec) => {
        const label = isOmittedSection(sec) ? getOmittedSectionPanelTitle(sec) : sec.title;
        return `<option value="${esc(String(sec.number))}">Sec ${esc(String(sec.number))}. ${esc(label)}</option>`;
      }).join("");
    sel2025.dataset.ready = "1";
    if (!sel2025.dataset.bound) {
      sel2025.dataset.bound = "1";
      sel2025.addEventListener("change", () => {
        if (sel2025.value === COMPARE_NO_PEER) {
          showCompare({ number1961: state.itCompare.section1961, number2025: null });
          return;
        }
        showCompare({ number2025: parseSectionRef(sel2025.value) });
      });
    }
  }
}

function renderCompareColumn(actKey, number, headingId, bodyId, explanationId) {
  const headingEl = document.getElementById(headingId);
  const bodyEl = document.getElementById(bodyId);
  const expWrap = document.getElementById(explanationId);
  const colEl = bodyEl?.closest(".compare-col");
  if (!headingEl || !bodyEl) return;

  if (number == null) {
    const gap = describeCompareGap(actKey, state.itCompare.section1961);
    headingEl.textContent = gap.heading;
    bodyEl.textContent = gap.body;
    colEl?.classList.toggle("compare-col-empty", !!gap.empty);
    if (expWrap) expWrap.hidden = true;
    return;
  }

  colEl?.classList.remove("compare-col-empty");

  const found = findSectionInAct(actKey, number);
  if (!found) {
    const entry = getItCompareEntry(actKey, number);
    headingEl.textContent = entry?.title && !isOmittedSection({ title: entry.title })
      ? `Section ${number}: ${entry.title}`
      : `Section ${number} not found`;
    bodyEl.textContent = entry
      ? `Section ${number} is listed in the mapping but text is not available in the imported ${ACT_CONFIG[actKey]?.label || "act"} data.`
      : "";
    if (expWrap) expWrap.hidden = true;
    return;
  }

  const { section, chapterTitle } = found;
  const mapEntry = actKey === "income-tax-1961"
    ? getItCompareEntry("income-tax-1961", section.number)
    : null;
  const displayTitle = getSectionDisplayTitle(section, mapEntry);
  headingEl.textContent = `Section ${section.number}: ${displayTitle}`;
  bodyEl.textContent = getSectionDisplayContent(section, chapterTitle, mapEntry);
  if (expWrap) {
    if (section.explanation) {
      expWrap.hidden = false;
      expWrap.querySelector(".compare-explanation-text").textContent = section.explanation;
    } else {
      expWrap.hidden = true;
    }
  }
}

function renderCompareView() {
  ensureCompareSelects();
  const { section1961, section2025 } = state.itCompare;

  const sel1961 = document.getElementById("compare-select-1961");
  const sel2025 = document.getElementById("compare-select-2025");
  if (sel1961) sel1961.value = String(section1961);
  if (sel2025) {
    sel2025.value = section2025 != null ? String(section2025) : COMPARE_NO_PEER;
    sel2025.disabled = false;
  }

  renderCompareColumn(
    "income-tax-1961", section1961,
    "compare-heading-1961", "compare-body-1961", "compare-explanation-1961"
  );
  renderCompareColumn(
    "income-tax-2025", section2025,
    "compare-heading-2025", "compare-body-2025", "compare-explanation-2025"
  );

  const ordered = getOrderedSections("income-tax-1961");
  const idx = ordered.findIndex((s) => sectionNumbersMatch(s.number, section1961));
  const prevBtn = document.getElementById("compare-prev");
  const nextBtn = document.getElementById("compare-next");
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx < 0 || idx >= ordered.length - 1;

  if (state.currentAct === IT_COMPARE_ACT) {
    document.querySelectorAll(".compare-section-link").forEach((btn) => {
      btn.classList.toggle("active", sectionNumbersMatch(btn.dataset.number, section1961));
    });
    const activeLink = document.querySelector(
      `.compare-section-link[data-number="${cssAttrEscape(String(section1961))}"]`
    );
    activeLink?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

function showCompare(options = {}) {
  if (!canShowItCompare()) {
    showCompareUnavailable();
    return;
  }
  if (!ensureItSectionMap()) {
    showCompareUnavailable();
    return;
  }

  const resolved = resolveCompareNumbers(options);
  state.itCompare = {
    section1961: resolved.number1961,
    section2025: resolved.number2025,
  };

  const enteringCompare = state.currentAct !== IT_COMPARE_ACT;
  const compareNavEmpty = !document.querySelector("#chapter-nav .compare-section-link");
  if (enteringCompare) {
    state.currentAct = IT_COMPARE_ACT;
    state.currentSection = null;
    renderActList();
    renderItCompareChapterPanel();
  } else if (compareNavEmpty && getOrderedSections("income-tax-1961").length > 0) {
    renderItCompareChapterPanel();
  }

  document.getElementById("view-home").style.display = "none";
  document.getElementById("view-section").style.display = "none";
  document.getElementById("view-chat").style.display = "none";
  document.getElementById("view-compare").style.display = "block";
  setAppMode("compare");
  highlightActiveSection();

  renderCompareView();
  document.getElementById("view-compare")?.scrollTo({ top: 0, behavior: "smooth" });

  try {
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "compare");
    localStorage.setItem(COMPARE_VIEW_KEY, JSON.stringify(state.itCompare));
    localStorage.removeItem(CHAT_PENDING_NEW_KEY);
    localStorage.removeItem(SECTION_VIEW_KEY);
  } catch {
    /* storage unavailable */
  }
}

function compareNav1961(delta) {
  const ordered = getOrderedSections("income-tax-1961");
  const idx = ordered.findIndex((s) => sectionNumbersMatch(s.number, state.itCompare.section1961));
  const next = ordered[idx + delta];
  if (next) showCompare({ number1961: next.number });
}

function findCompareSectionByQuery(query) {
  const q = normalizeChatQuery(query.trim());
  if (!q) return null;

  for (const actKey of IT_COMPARE_ACTS) {
    const parsed = parseSearchQuery(q, actKey);
    if (parsed.sectionNum != null) {
      const found = findSectionInAct(actKey, parsed.sectionNum);
      if (found) return { actKey, number: found.section.number };
    }
  }

  const exact = state.flatIndex.find((item) => {
    if (!IT_COMPARE_ACTS.has(item.actKey)) return false;
    return sectionNumbersMatch(item.number, q);
  });
  if (exact) return { actKey: exact.actKey, number: exact.number };

  const qLower = q.toLowerCase();
  const tokens = qLower.split(/\s+/).filter((t) => t.length > 1 && !SEARCH_STOP_WORDS.has(t));
  let best = null;
  let bestScore = 0;

  for (const item of state.flatIndex) {
    if (!IT_COMPARE_ACTS.has(item.actKey)) continue;
    const title = (isOmittedSection(item) ? getOmittedSectionPanelTitle(item) : item.title).toLowerCase();
    const hay = `${title} ${(item.content || "").toLowerCase()}`;
    let score = 0;
    if (title.includes(qLower) || hay.includes(qLower)) score += 10;
    if (tokens.length && tokens.every((t) => hay.includes(t))) score += tokens.length * 3;
    if (score > bestScore) {
      bestScore = score;
      best = { actKey: item.actKey, number: item.number };
    }
  }

  return bestScore > 0 ? best : null;
}

function jumpCompareSection(query) {
  const q = query.trim();
  if (!q) return;

  const match = findCompareSectionByQuery(q);
  if (match) {
    if (match.actKey === "income-tax-1961") {
      showCompare({ number1961: match.number });
    } else {
      showCompare({ number2025: match.number });
    }
  }
}

function initCompareView() {
  document.getElementById("compare-prev")?.addEventListener("click", () => compareNav1961(-1));
  document.getElementById("compare-next")?.addEventListener("click", () => compareNav1961(1));

  const jump = document.getElementById("compare-jump");
  if (jump) {
    jump.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        jumpCompareSection(jump.value);
        jump.blur();
      }
    });
  }
}

function setAppMode(mode) {
  const app = document.getElementById("app-ready");
  if (!app) return;
  app.classList.toggle("mode-home", mode === "home");
  app.classList.toggle("mode-chat", mode === "chat");
  app.classList.toggle("mode-section", mode === "section");
  app.classList.toggle("mode-compare", mode === "compare");
}

function prepareRefreshToHome() {
  try {
    localStorage.setItem(REFRESH_TO_HOME_KEY, "1");
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "home");
    localStorage.removeItem(CHAT_PENDING_NEW_KEY);
    const panelSearch = document.getElementById("panel-search");
    if (panelSearch) {
      localStorage.setItem(HOME_SEARCH_DRAFT_KEY, panelSearch.value || "");
    }
    state.pendingNewChat = false;
  } catch {
    /* storage unavailable */
  }
}

function saveHomeSearchDraft(value) {
  try {
    const draft = value ?? document.getElementById("panel-search")?.value ?? "";
    localStorage.setItem(HOME_SEARCH_DRAFT_KEY, draft);
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "home");
    localStorage.removeItem(CHAT_PENDING_NEW_KEY);
    state.pendingNewChat = false;
  } catch {
    /* storage unavailable */
  }
}

function restoreHomeSearchDraft() {
  try {
    const draft = localStorage.getItem(HOME_SEARCH_DRAFT_KEY);
    const panelSearch = document.getElementById("panel-search");
    if (panelSearch && draft != null) panelSearch.value = draft;
  } catch {
    /* storage unavailable */
  }
}

function showHome() {
  state.currentSection = null;
  state.pendingNewChat = false;
  document.getElementById("view-home").style.display = "flex";
  document.getElementById("view-section").style.display = "none";
  document.getElementById("view-chat").style.display = "none";
  document.getElementById("view-compare").style.display = "none";
  document.getElementById("section-source-link")?.setAttribute("hidden", "");
  highlightActiveSection();
  setAppMode("home");
  updateSearchPlaceholders();
  restoreHomeSearchDraft();
  try {
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "home");
    localStorage.removeItem(CHAT_PENDING_NEW_KEY);
    localStorage.removeItem(SECTION_VIEW_KEY);
    localStorage.removeItem(COMPARE_VIEW_KEY);
  } catch {
    /* storage unavailable */
  }
}

function getActSourceInfo(actKey) {
  const curated = ACT_SOURCE_LINKS[actKey];
  if (curated?.url) return curated;

  const source = state.acts[actKey]?.source;
  if (!source || typeof source !== "string") return null;
  const url = source.trim();
  if (!url.startsWith("http") || BROKEN_SOURCE_RE.test(url)) return null;

  let label = "Official act source";
  if (/indiacode\.nic\.in/i.test(url)) label = "India Code";
  else if (/incometax\.gov\.in/i.test(url)) label = "Income Tax e-Filing";
  else if (/jamku\.app\/incometax/i.test(url)) label = "Income Tax Bill 2025 source";
  else if (/gst\.gov\.in|jamku\.app\/gst|cbic\.gov\.in/i.test(url)) label = "GST Act source";
  else if (/labour\.gov\.in/i.test(url)) label = "Ministry of Labour";
  else if (/fiuindia\.gov\.in/i.test(url)) label = "FIU-IND";
  else if (/rbi\.org\.in/i.test(url)) label = "Reserve Bank of India";
  else if (/mca\.gov\.in/i.test(url)) label = "MCA";
  else if (/meity\.gov\.in|dpb\.gov\.in/i.test(url)) label = "MeitY / DPB";

  return { url, label };
}

function updateSectionSourceIcon(actKey) {
  const link = document.getElementById("section-source-link");
  if (!link) return;

  const info = getActSourceInfo(actKey);
  if (!info) {
    link.hidden = true;
    link.removeAttribute("href");
    return;
  }

  link.href = safeHref(info.url);
  link.title = `${info.label} — open official source`;
  link.setAttribute("aria-label", `Act source: ${info.label}`);
  link.hidden = false;
}

function showSection(actKey, number) {
  if (actKey !== state.currentAct) switchAct(actKey, { keepView: true });

  const found = findSectionInAct(actKey, number);
  if (!found) return;

  const { section, chapterTitle } = found;
  state.currentSection = { actKey, number: section.number };
  document.getElementById("view-home").style.display = "none";
  document.getElementById("view-chat").style.display = "none";
  document.getElementById("view-compare").style.display = "none";
  document.getElementById("view-section").style.display = "block";
  setAppMode("section");

  document.getElementById("section-act-label").textContent = ACT_CONFIG[actKey].label;
  document.getElementById("section-heading").textContent =
    `Section ${section.number}: ${getSectionDisplayTitle(section)}`;
  document.getElementById("section-body").textContent =
    getSectionDisplayContent(section, chapterTitle);
  const exp = document.getElementById("section-explanation");
  if (section.explanation) {
    exp.style.display = "block";
    exp.querySelector(".explanation-text").textContent = section.explanation;
  } else {
    exp.style.display = "none";
  }

  highlightActiveSection();
  expandActiveChapter();

  const activeLink = document.querySelector(
    `.section-link[data-act="${cssAttrEscape(actKey)}"][data-number="${cssAttrEscape(String(section.number))}"]`
  );
  activeLink?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  document.getElementById("view-section")?.scrollTo({ top: 0, behavior: "smooth" });
  renderSectionNav(actKey, section.number);
  updateSectionSourceIcon(actKey);
  if (!document.getElementById("sidebar-forms-panel")?.hidden) renderFormsPanel();
  try {
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "section");
    localStorage.setItem(SECTION_VIEW_KEY, JSON.stringify({ actKey, number: section.number }));
    localStorage.removeItem(CHAT_PENDING_NEW_KEY);
  } catch {
    /* storage unavailable */
  }
}

function normalizeChatQuery(query) {
  return query
    .replace(/\bsecion\b/gi, "section")
    .replace(/\bsecton\b/gi, "section")
    .replace(/\bsectio\b/gi, "section")
    .replace(/\bseciton\b/gi, "section")
    .replace(/\b(\d+)\s+([a-z])\b/gi, (_, num, letter) => `${num}${letter.toUpperCase()}`)
    .replace(/\brev(erse)?\s*charg\w*/gi, "reverse charge")
    .replace(/\bcirp\b/gi, "corporate insolvency resolution")
    .replace(/\bnclt\b/gi, "national company law tribunal")
    .replace(/\s+/g, " ")
    .trim();
}

function actShortLabel(actKey) {
  const short = {
    gst: "GST",
    "income-tax-1961": "Income Tax 1961",
    "income-tax-2025": "Income Tax 2025",
    "insolvency-bankruptcy": "IBC",
    companies: "Companies Act",
    llp: "LLP Act",
    epf: "EPF Act",
    pmla: "PMLA",
    gratuity: "Gratuity Act",
    "ind-as": "Ind AS",
    "icai-vs": "ICAI VS",
  };
  return short[actKey] || ACT_CONFIG[actKey]?.label?.split(/[—,]/)[0]?.trim() || actKey;
}

function buildSuggestedQueries(suggestions) {
  return suggestions.slice(0, 3).map((r) => `Section ${r.number} ${actShortLabel(r.actKey)}`);
}

function getFallbackKeywordSuggestions(query) {
  const normalized = normalizeChatQuery(query);
  const preset = resolvePresetHit(normalized);
  if (preset) {
    return [{
      ...preset,
      actLabel: ACT_CONFIG[preset.actKey]?.label || preset.actKey,
    }];
  }

  const direct = searchSections(normalized);
  if (direct.length) return direct.slice(0, 6);

  const parsed = parseSearchQuery(normalized);
  for (const token of parsed.tokens) {
    const hits = searchSections(token);
    if (hits.length) return hits.slice(0, 6);
  }

  const topicHints = [
    { q: "reverse charge GST", label: "Section 9 GST reverse charge" },
    { q: "TDS salary", label: "TDS on salary" },
    { q: "80C deduction", label: "Section 80C deduction" },
    { q: "CIRP insolvency", label: "CIRP under IBC" },
    { q: "gratuity payment", label: "Gratuity payment rules" },
  ];
  for (const hint of topicHints) {
    const hits = searchSections(hint.q);
    if (hits.length) return hits.slice(0, 4);
  }

  return [];
}

function buildChatRelatedList(top, searchAlternates) {
  const related = [];
  const seen = new Set();

  const add = (item) => {
    if (!item?.actKey || item.number == null) return;
    const key = `${item.actKey}::${sectionKey(item.number)}`;
    if (seen.has(key)) return;
    seen.add(key);
    related.push({
      actKey: item.actKey,
      number: item.number,
      title: item.title,
      actLabel: item.actLabel || ACT_CONFIG[item.actKey]?.label || item.actKey,
    });
  };

  getRelatedSections(top.actKey, top.number).forEach((s) => {
    add({ ...s, actKey: top.actKey, actLabel: top.actLabel });
  });
  searchAlternates.forEach(add);
  return related.slice(0, 10);
}

function getSectionSuggestions(parsed, keywordResults) {
  const suggestions = [];
  const actKey = parsed.actHint || keywordResults[0]?.actKey || state.currentAct;
  const requested = parsed.sectionNum;

  if (requested != null) {
    const sameNumElsewhere = state.flatIndex.filter(
      (i) => sectionNumbersMatch(i.number, requested) && i.actKey !== actKey
    );
    sameNumElsewhere.slice(0, 3).forEach((s) => {
      suggestions.push({
        ...s,
        actKey: s.actKey,
        actLabel: ACT_CONFIG[s.actKey]?.label || s.actKey,
      });
    });
  }

  if (requested != null && actKey && state.acts[actKey]) {
    const ordered = getOrderedSections(actKey);
    const reqNum = parseInt(String(requested), 10);
    if (!Number.isNaN(reqNum)) {
      const ranked = ordered
        .filter((s) => /^\d+$/.test(String(s.number)))
        .map((s) => ({ s, dist: Math.abs(parseInt(s.number, 10) - reqNum) }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 5)
        .map(({ s }) => s);
      ranked.forEach((s) => {
        suggestions.push({
          ...s,
          actKey,
          actLabel: ACT_CONFIG[actKey].label,
        });
      });
    }
  }

  for (const r of keywordResults) {
    if (suggestions.length >= 10) break;
    if (!suggestions.some(
      (s) => s.actKey === r.actKey && sectionNumbersMatch(s.number, r.number)
    )) {
      suggestions.push(r);
    }
  }
  return suggestions.slice(0, 10);
}

function resolveChatSearch(query) {
  const raw = query.trim();
  const q = normalizeChatQuery(raw);
  const parsed = parseSearchQuery(q);

  const exact = findExactSectionSearch(q);
  if (exact) {
    const alternates = searchSections(q).filter(
      (r) => !(r.actKey === exact.actKey && sectionNumbersMatch(r.number, exact.number))
    );
    return {
      results: [exact],
      related: buildChatRelatedList(exact, alternates),
      sectionNotFound: false,
      normalizedQuery: q !== raw ? q : null,
    };
  }

  let results = searchSections(q);
  let sectionNotFound = false;

  if (parsed.sectionNum != null) {
    const scoped = parsed.actHint
      ? results.find((r) => r.actKey === parsed.actHint && sectionNumbersMatch(r.number, parsed.sectionNum))
      : results.find((r) => sectionNumbersMatch(r.number, parsed.sectionNum));

    if (scoped) {
      results = [scoped, ...results.filter((r) => r !== scoped)];
    } else {
      sectionNotFound = true;
      const withoutSec = q.replace(/\b(?:section|sec\.?|s\.?)\s*\d+[a-z]*\b/gi, "").trim();
      const fallback = withoutSec && withoutSec !== q ? searchSections(withoutSec) : results;
      const related = getSectionSuggestions(parsed, fallback.length ? fallback : getFallbackKeywordSuggestions(q));
      return {
        results: [],
        related,
        sectionNotFound: true,
        requestedSection: parsed.sectionNum,
        actHint: parsed.actHint,
        suggestedQueries: buildSuggestedQueries(related),
        inlineSuggestions: related.length > 0,
        normalizedQuery: q !== raw ? q : null,
      };
    }
  }

  if (!results.length) {
    const related = getSectionSuggestions(parsed, getFallbackKeywordSuggestions(q));
    return {
      results: [],
      related,
      sectionNotFound: false,
      noMatch: true,
      suggestedQueries: buildSuggestedQueries(related),
      inlineSuggestions: related.length > 0,
      normalizedQuery: q !== raw ? q : null,
    };
  }

  const top = results[0];
  const related = buildChatRelatedList(top, results.slice(1));
  return { results, related, sectionNotFound: false, normalizedQuery: q !== raw ? q : null };
}

function buildAnswer(query, results, options = {}) {
  const suggestions = Array.isArray(options.related) ? options.related : [];
  const typoNote = options.normalizedQuery && options.normalizedQuery !== query.trim()
    ? `\n\nInterpreted your question as: "${options.normalizedQuery}"`
    : "";

  if (options.sectionNotFound) {
    const actLabel = options.actHint ? ACT_CONFIG[options.actHint]?.label : null;
    const where = actLabel ? ` in ${actLabel}` : "";
    let answer = `**Section ${options.requestedSection} not found**${where}.${typoNote}\n\n`;
    if (suggestions.length) {
      answer += "**Did you mean one of these sections?**\n";
      suggestions.slice(0, 5).forEach((r, i) => {
        answer += `${i + 1}. ${r.actLabel} — Section ${r.number}: ${r.title}\n`;
      });
      answer += "\nTap a suggestion below, or try rephrasing your question.";
    } else {
      answer += 'Try a keyword like "TDS", "reverse charge", "CIRP", or "Section 9 GST".';
    }
    return answer.trim();
  }

  if (!results.length) {
    let answer = `I couldn't find a matching section for **"${query}"**.${typoNote}\n\n`;
    if (suggestions.length) {
      answer += "**These sections may be what you're looking for:**\n";
      suggestions.slice(0, 5).forEach((r, i) => {
        answer += `${i + 1}. ${r.actLabel} — Section ${r.number}: ${r.title}\n`;
      });
      answer += "\nTap a suggestion below, or try one of the suggested questions.";
    } else {
      answer += 'Try searching by section number (e.g. "Section 9 GST") or keywords like "TDS", "gratuity", or "reverse charge".';
    }
    return answer.trim();
  }

  const top = results[0];
  const displayContent = getSectionDisplayContent(top, top.chapterTitle || "");
  const displayTitle = getSectionDisplayTitle(top);
  let answer = `**${top.actLabel} — Section ${top.number}: ${displayTitle}**\n\n`;
  answer += displayContent.slice(0, CHAT_CONTENT_LIMIT);
  if (displayContent.length > CHAT_CONTENT_LIMIT) answer += "…";

  if (top.explanation) {
    answer += `\n\n**Explanation:**\n${top.explanation.slice(0, CHAT_EXPLANATION_LIMIT)}`;
    if (top.explanation.length > CHAT_EXPLANATION_LIMIT) answer += "…";
  }

  return answer;
}

function openRelatedSectionInChat(actKey, number) {
  const found = findSectionInAct(actKey, number);
  if (!found) return;

  const { section } = found;
  const top = state.flatIndex.find(
    (i) => i.actKey === actKey && sectionNumbersMatch(i.number, number)
  ) || {
    actKey,
    actLabel: ACT_CONFIG[actKey]?.label || actKey,
    number: section.number,
    title: section.title,
    content: section.content,
    explanation: section.explanation,
  };

  if (actKey !== state.currentAct) switchAct(actKey, { keepView: true });

  const alternates = searchSections(String(number), null)
    .filter((r) => !(r.actKey === actKey && sectionNumbersMatch(r.number, number)));

  const answer = buildAnswer(`Section ${number}`, [top]);
  const meta = {
    related: buildChatRelatedList(top, alternates),
    result: { actKey, number: section.number },
    exportQuery: `Related section — ${ACT_CONFIG[actKey]?.label || actKey}, Section ${section.number}: ${getSectionDisplayTitle(section)}`,
  };

  if (state.pendingNewChat) {
    state.pendingNewChat = false;
    state.activeChatId = null;
    state.viewingChatSessionId = null;
  }
  ensureActiveChatSession();
  syncChatViewSession(state.activeChatId);
  showChat();
  appendMessage("assistant", answer, meta);
  addMessageToActiveSession("assistant", answer, meta);
  bumpActiveSessionToTop();
  saveChatSessionsToStorage();
}

function showChat() {
  document.getElementById("view-home").style.display = "none";
  document.getElementById("view-section").style.display = "none";
  document.getElementById("view-compare").style.display = "none";
  document.getElementById("view-chat").style.display = "flex";
  setAppMode("chat");
  persistChatViewState();
}

function persistChatViewState() {
  try {
    localStorage.setItem(CHAT_LAST_VIEW_KEY, "chat");
    if (state.pendingNewChat) {
      localStorage.setItem(CHAT_PENDING_NEW_KEY, "1");
    } else {
      localStorage.removeItem(CHAT_PENDING_NEW_KEY);
    }
  } catch {
    /* storage unavailable */
  }
}

function scrollChatToBottom() {
  const container = document.getElementById("view-chat");
  if (container) container.scrollTop = container.scrollHeight;
}

function formatAssistantHtml(text) {
  return text.split("\n").map((line) => {
        if (line.startsWith("**") && line.endsWith("**")) return `<strong>${esc(line.slice(2, -2))}</strong>`;
        return esc(line);
      }).join("<br>");
}

function bindChatSuggestedQueries(container, queries) {
  container.querySelectorAll(".chat-suggest-query-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = btn.dataset.query;
      if (q) handleAsk(q);
    });
  });
}

function appendInlineChatSuggestions(body, related, options = {}) {
  if (!related.length) return;

  const label = document.createElement("p");
  label.style.cssText = "margin:10px 0 6px;font-size:12px;opacity:0.85;";
  label.textContent = options.sectionNotFound ? "Did you mean:" : "Related sections:";
  body.appendChild(label);

  const chips = document.createElement("div");
  chips.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px;";
  related.slice(0, 5).forEach((r) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "section-related-link";
    btn.style.cssText = "position:static;flex:1 1 auto;min-width:min(100%,220px);text-align:left;cursor:pointer;";
    btn.innerHTML = `<span class="section-related-link-act">${esc(r.actLabel)}</span>Sec ${esc(String(r.number))}: ${esc(r.title)}`;
    btn.addEventListener("click", () => openRelatedSectionInChat(r.actKey, r.number));
    chips.appendChild(btn);
  });
  body.appendChild(chips);
}

function appendSuggestedQueryChips(body, queries) {
  if (!queries.length) return;

  const label = document.createElement("p");
  label.style.cssText = "margin:10px 0 6px;font-size:12px;opacity:0.85;";
  label.textContent = "Try asking:";
  body.appendChild(label);

  const row = document.createElement("div");
  row.className = "chat-suggest-queries";
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:4px;";
  queries.forEach((q) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chat-suggest-query-btn section-related-link";
    btn.dataset.query = q;
    btn.style.cssText = "position:static;flex:0 1 auto;cursor:pointer;font-size:12px;padding:8px 12px;";
    btn.textContent = q;
    row.appendChild(btn);
  });
  body.appendChild(row);
  bindChatSuggestedQueries(body, queries);
}

function bindChatRelatedPanel(wrap) {
  const btn = wrap.querySelector(".chat-msg-related-btn");
  const panel = wrap.querySelector(".chat-msg-related-panel");
  if (!btn || !panel) return;

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".chat-msg-related-panel").forEach((p) => {
      if (p !== panel) p.hidden = true;
    });
    panel.hidden = !panel.hidden;
  });

  panel.querySelectorAll(".section-related-link").forEach((link) => {
    link.addEventListener("click", () => {
      openRelatedSectionInChat(link.dataset.act, parseSectionRef(link.dataset.number));
      panel.hidden = true;
    });
  });
}

function createChatMessageElement(role, text, meta = {}) {
  const div = document.createElement("div");
  div.className = `chat-msg chat-msg-${role}`;

  if (role === "user") {
    div.textContent = text;
    return div;
  }

  const body = document.createElement("div");
  body.className = "chat-msg-body";
  body.innerHTML = formatAssistantHtml(text);
  div.appendChild(body);

  const related = Array.isArray(meta.related) ? meta.related : [];
  const inlineSuggestions = meta.inlineSuggestions && related.length;

  if (inlineSuggestions) {
    appendInlineChatSuggestions(body, related, {
      sectionNotFound: meta.sectionNotFound,
    });
  }

  appendSuggestedQueryChips(body, Array.isArray(meta.suggestedQueries) ? meta.suggestedQueries : []);

  if (related.length && !inlineSuggestions) {
    const actions = document.createElement("div");
    actions.className = "chat-msg-actions";
    const wrap = document.createElement("div");
    wrap.className = "section-nav-related-wrap chat-msg-related-wrap";
    wrap.innerHTML = `
      <button type="button" class="section-nav-card section-nav-related chat-msg-related-btn">
        <span class="section-nav-label">Related</span>
        <span class="section-nav-title section-nav-related-title">${related.length} section${related.length > 1 ? "s" : ""}</span>
      </button>
      <div class="section-related-panel chat-msg-related-panel" hidden>
        ${related.map((r) => `
          <button type="button" class="section-related-link" data-act="${esc(r.actKey)}" data-number="${esc(String(r.number))}">
            <span class="section-related-link-act">${esc(r.actLabel)}</span>
            Sec ${esc(String(r.number))}: ${esc(r.title)}
          </button>
        `).join("")}
      </div>
    `;
    bindChatRelatedPanel(wrap);
    actions.appendChild(wrap);
    div.appendChild(actions);
  }

  return div;
}

function renderMessagesToDom(messages, sessionId = state.viewingChatSessionId) {
  const container = document.getElementById("chat-messages");
  if (!container) return;
  container.innerHTML = "";
  const frag = document.createDocumentFragment();
  messages.forEach((m) => frag.appendChild(createChatMessageElement(m.role, m.text, m)));
  container.appendChild(frag);
  if (sessionId) syncChatViewSession(sessionId);
  requestAnimationFrame(scrollChatToBottom);
}

function isChatViewVisible() {
  const viewChat = document.getElementById("view-chat");
  if (!viewChat) return false;
  return window.getComputedStyle(viewChat).display !== "none";
}

function isCompareViewVisible() {
  const viewCompare = document.getElementById("view-compare");
  if (!viewCompare) return false;
  return window.getComputedStyle(viewCompare).display !== "none";
}

function syncChatViewSession(sessionId) {
  state.viewingChatSessionId = sessionId || null;
  const viewChat = document.getElementById("view-chat");
  const container = document.getElementById("chat-messages");
  if (sessionId) {
    if (viewChat) viewChat.dataset.chatSessionId = sessionId;
    if (container) container.dataset.sessionId = sessionId;
  } else {
    if (viewChat) delete viewChat.dataset.chatSessionId;
    if (container) delete container.dataset.sessionId;
  }
}

function getDomChatMessageCount() {
  return document.querySelectorAll("#chat-messages .chat-msg").length;
}

function readDomChatSnapshot() {
  return [...document.querySelectorAll("#chat-messages .chat-msg")].map((node) => {
    if (node.classList.contains("chat-msg-user")) {
      return { role: "user", text: node.textContent.trim() };
    }
    const body = node.querySelector(".chat-msg-body");
    return { role: "assistant", text: (body?.innerText || node.textContent || "").trim() };
  });
}

function normalizeChatTextForCompare(text) {
  return stripMarkdownForPdf(text || "")
    .replace(/\s+/g, " ")
    .trim();
}

function chatSnapshotEntryMatches(storedMsg, domEntry) {
  if (storedMsg.role !== domEntry.role) return false;
  const stored = normalizeChatTextForCompare(storedMsg.text);
  const dom = normalizeChatTextForCompare(domEntry.text);
  if (!stored || !dom) return stored === dom;
  if (stored === dom) return true;
  if (storedMsg.role === "assistant") {
    return stored.startsWith(dom.slice(0, 120)) || dom.startsWith(stored.slice(0, 120));
  }
  return false;
}

function findSessionByDomSnapshot() {
  const snapshot = readDomChatSnapshot();
  if (!snapshot.length) return null;

  const stampedId = document.getElementById("chat-messages")?.dataset?.sessionId;
  const orderedSessions = stampedId
    ? [
        state.chatSessions.find((s) => s.id === stampedId),
        ...state.chatSessions.filter((s) => s.id !== stampedId),
      ].filter(Boolean)
    : state.chatSessions;

  return orderedSessions.find((session) => {
    const msgs = getSessionMessages(session);
    if (msgs.length !== snapshot.length) return false;
    return msgs.every((msg, i) => chatSnapshotEntryMatches(msg, snapshot[i]));
  }) || null;
}

function getStampedChatSessionId() {
  return (
    document.getElementById("chat-messages")?.dataset?.sessionId ||
    state.viewingChatSessionId ||
    state.activeChatId ||
    null
  );
}

function getChatSessionForExport() {
  if (!isChatViewVisible()) return null;
  if (state.pendingNewChat) return null;
  if (!getDomChatMessageCount()) return null;

  let session = findSessionByDomSnapshot();

  if (!session) {
    const sessionId = getStampedChatSessionId();
    if (sessionId) {
      session = state.chatSessions.find((s) => s.id === sessionId) || null;
    }
  }

  if (!session || !getSessionMessages(session).length) return null;

  state.activeChatId = session.id;
  state.viewingChatSessionId = session.id;
  state.pendingNewChat = false;
  syncChatViewSession(session.id);
  saveChatSessionsToStorage();
  return session;
}

function appendMessageToDom(role, text, meta = {}) {
  const container = document.getElementById("chat-messages");
  if (!container) return;
  container.appendChild(createChatMessageElement(role, text, meta));
  if (state.activeChatId) {
    syncChatViewSession(state.activeChatId);
  }
  scrollChatToBottom();
}

function getSessionMessages(session) {
  return Array.isArray(session?.messages) ? session.messages : [];
}

function findRestorableChatSession() {
  if (state.viewingChatSessionId) {
    const viewing = state.chatSessions.find((s) => s.id === state.viewingChatSessionId);
    if (viewing && getSessionMessages(viewing).length) return viewing;
  }
  if (state.activeChatId) {
    const active = state.chatSessions.find((s) => s.id === state.activeChatId);
    if (active && getSessionMessages(active).length) return active;
  }
  return state.chatSessions.find((s) => getSessionMessages(s).length > 0) || null;
}

function loadChatSessionsFromStorage() {
  try {
    const raw = localStorage.getItem(CHAT_SESSIONS_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (Array.isArray(data)) {
        state.chatSessions = data
          .map(sanitizeChatSession)
          .filter(Boolean)
          .slice(0, MAX_CHAT_SESSIONS);
      }
    }
    purgeExpiredChatSessions();
    const viewingId = localStorage.getItem(CHAT_VIEWING_ID_KEY);
    const activeId = localStorage.getItem(CHAT_ACTIVE_ID_KEY);
    if (viewingId && state.chatSessions.some((s) => s.id === viewingId)) {
      state.viewingChatSessionId = viewingId;
      state.activeChatId = viewingId;
    } else if (activeId && state.chatSessions.some((s) => s.id === activeId)) {
      state.activeChatId = activeId;
      state.viewingChatSessionId = activeId;
    }
    state.pendingNewChat = localStorage.getItem(CHAT_PENDING_NEW_KEY) === "1";
    if (state.pendingNewChat) {
      state.activeChatId = null;
      state.viewingChatSessionId = null;
    }
  } catch {
    state.chatSessions = [];
    state.activeChatId = null;
    state.viewingChatSessionId = null;
    state.pendingNewChat = false;
  }
}

function saveChatSessionsToStorage() {
  try {
    const sanitized = state.chatSessions
      .map(sanitizeChatSession)
      .filter(Boolean)
      .slice(0, MAX_CHAT_SESSIONS);
    localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(sanitized));
    if (state.viewingChatSessionId) {
      localStorage.setItem(CHAT_VIEWING_ID_KEY, state.viewingChatSessionId);
    } else {
      localStorage.removeItem(CHAT_VIEWING_ID_KEY);
    }
    if (state.activeChatId) {
      localStorage.setItem(CHAT_ACTIVE_ID_KEY, state.activeChatId);
    } else {
      localStorage.removeItem(CHAT_ACTIVE_ID_KEY);
    }
  } catch {
    try {
      const trimmed = state.chatSessions
        .slice(0, 10)
        .map(sanitizeChatSession)
        .filter(Boolean)
        .map((s) => ({
          ...s,
          messages: s.messages.slice(-20),
        }));
      localStorage.setItem(CHAT_SESSIONS_KEY, JSON.stringify(trimmed));
    } catch {
      /* storage full or unavailable */
    }
  }
}

function renderActiveChatView() {
  const session = findRestorableChatSession();
  if (!session) return false;
  state.activeChatId = session.id;
  state.viewingChatSessionId = session.id;
  state.pendingNewChat = false;
  syncChatViewSession(session.id);
  const container = document.getElementById("chat-messages");
  if (container) container.innerHTML = "";
  renderMessagesToDom(getSessionMessages(session), session.id);
  showChat();
  return true;
}

function restoreViewAfterLoad() {
  try {
    if (localStorage.getItem(REFRESH_TO_HOME_KEY) === "1") {
      localStorage.removeItem(REFRESH_TO_HOME_KEY);
      showHome();
      return;
    }
  } catch {
    /* storage unavailable */
  }

  let lastView = "home";
  try {
    lastView = localStorage.getItem(CHAT_LAST_VIEW_KEY) || "home";
  } catch {
    lastView = "home";
  }

  if (lastView === "compare" && canShowItCompare()) {
    try {
      const raw = localStorage.getItem(COMPARE_VIEW_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (ensureItSectionMap()) {
          showCompare({
            number1961: saved?.section1961 ?? 1,
            number2025: saved?.section2025 ?? null,
          });
          return;
        }
      }
    } catch {
      /* invalid saved compare */
    }
  }

  if (lastView === "section") {
    try {
      const raw = localStorage.getItem(SECTION_VIEW_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        const actKey = saved?.actKey === "income-tax" ? "income-tax-2025" : saved?.actKey;
        if (actKey && saved.number != null && state.acts[actKey]) {
          const found = findSectionInAct(actKey, saved.number);
          if (found) {
            if (actKey !== state.currentAct) switchAct(actKey, { keepView: true });
            showSection(actKey, saved.number);
            return;
          }
        }
      }
    } catch {
      /* invalid saved section */
    }
    showHome();
    return;
  }

  if (lastView !== "chat") {
    showHome();
    return;
  }

  const hasChatMessages = state.chatSessions.some((s) => getSessionMessages(s).length > 0);
  if (!hasChatMessages && !state.pendingNewChat) {
    showHome();
    return;
  }

  if (state.pendingNewChat) {
    const container = document.getElementById("chat-messages");
    if (container) container.innerHTML = "";
    state.viewingChatSessionId = null;
    syncChatViewSession(null);
    showChat();
    return;
  }

  if (!renderActiveChatView()) {
    showHome();
  }
}

function trimChatSessions() {
  if (state.chatSessions.length > MAX_CHAT_SESSIONS) {
    state.chatSessions.length = MAX_CHAT_SESSIONS;
  }
}

function ensureActiveChatSession() {
  if (state.activeChatId) {
    const existing = state.chatSessions.find((s) => s.id === state.activeChatId);
    if (existing) return existing;
  }
  const session = {
    id: `chat-${Date.now()}`,
    title: "New chat",
    updatedAt: Date.now(),
    messages: [],
  };
  state.chatSessions.unshift(session);
  state.activeChatId = session.id;
  state.viewingChatSessionId = session.id;
  trimChatSessions();
  return session;
}

function addMessageToActiveSession(role, text, meta = {}) {
  const session = state.chatSessions.find((s) => s.id === state.activeChatId);
  if (!session) return;
  if (!Array.isArray(session.messages)) session.messages = [];
  const safe = sanitizeChatMessage({ role, text, ...meta });
  if (!safe) return;
  session.messages.push(safe);
  session.updatedAt = Date.now();
  if (role === "user" && session.title === "New chat") {
    session.title = text.trim().slice(0, 50) || "Chat";
  }
}

function bumpActiveSessionToTop() {
  const idx = state.chatSessions.findIndex((s) => s.id === state.activeChatId);
  if (idx > 0) {
    const [session] = state.chatSessions.splice(idx, 1);
    state.chatSessions.unshift(session);
  }
}

function appendMessage(role, text, meta = {}) {
  appendMessageToDom(role, text, meta);
}

function handleAsk(query) {
  if (!query.trim()) return;
  if (state.pendingNewChat) {
    state.pendingNewChat = false;
    state.activeChatId = null;
    state.viewingChatSessionId = null;
  }
  ensureActiveChatSession();
  syncChatViewSession(state.activeChatId);
  showChat();
  appendMessage("user", query);
  addMessageToActiveSession("user", query);
  const search = resolveChatSearch(query);
  const answer = buildAnswer(query, search.results, search);
  const meta = {
    related: search.related,
    sectionNotFound: search.sectionNotFound || false,
    inlineSuggestions: search.inlineSuggestions || false,
    suggestedQueries: search.suggestedQueries || [],
    result: search.results[0]
      ? { actKey: search.results[0].actKey, number: search.results[0].number }
      : null,
  };
  appendMessage("assistant", answer, meta);
  addMessageToActiveSession("assistant", answer, meta);
  bumpActiveSessionToTop();
  saveChatSessionsToStorage();
}

function openChatSession(sessionId) {
  const session = state.chatSessions.find((s) => s.id === sessionId);
  if (!session) return;
  state.pendingNewChat = false;
  state.activeChatId = session.id;
  state.viewingChatSessionId = session.id;
  syncChatViewSession(session.id);
  renderMessagesToDom(getSessionMessages(session), session.id);
  showChat();
  closeChatHistoryPanel();
  saveChatSessionsToStorage();
}

function startNewChat() {
  state.pendingNewChat = true;
  state.activeChatId = null;
  state.viewingChatSessionId = null;
  syncChatViewSession(null);
  const container = document.getElementById("chat-messages");
  if (container) container.innerHTML = "";
  closeFormsPanel();
  showChat();
  closeChatHistoryPanel();
  saveChatSessionsToStorage();
  document.getElementById("ask-input")?.focus();
}

function createFormIconSvg(type) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");

  const addPath = (d) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", d);
    svg.appendChild(path);
  };

  if (type === "pdf") {
    addPath("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z");
    addPath("M14 2v6h6");
    addPath("M16 13H8");
    addPath("M16 17H8");
    addPath("M10 9H8");
  } else {
    addPath("M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71");
    addPath("M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71");
  }
  return svg;
}

function buildFormListItem(form) {
  const li = document.createElement("li");
  const link = document.createElement("a");
  const isLocal = Boolean(form.isLocal);
  link.className = [
    "sidebar-forms-item",
    form.default ? "sidebar-forms-item-default" : "",
    isLocal ? "sidebar-forms-item-local" : "",
  ].filter(Boolean).join(" ");
  link.href = safeHref(form.href || form.url || "#");
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.title = form.title || form.name;
  link.setAttribute("aria-label", form.name);

  const icon = document.createElement("span");
  icon.className = "sidebar-forms-item-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.appendChild(createFormIconSvg(isLocal ? "pdf" : "external"));
  link.appendChild(icon);
  li.appendChild(link);
  return li;
}

function renderFormsPanel() {
  const list = document.getElementById("sidebar-forms-list");
  const contextEl = document.getElementById("sidebar-forms-context");
  if (!list) return;

  const { context, hint, forms } = getFormsPanelContext();
  if (contextEl) {
    contextEl.textContent = hint ? `${context}. ${hint}` : context;
  }

  list.replaceChildren();
  if (!state.sectionForms) {
    const empty = document.createElement("li");
    empty.className = "sidebar-forms-empty";
    empty.textContent = "Forms data not loaded";
    list.appendChild(empty);
    return;
  }
  if (!forms.length) {
    const empty = document.createElement("li");
    empty.className = "sidebar-forms-empty";
    empty.textContent = "No forms for this view";
    list.appendChild(empty);
    return;
  }
  for (const form of forms) {
    list.appendChild(buildFormListItem(form));
  }
}

function isSidebarPanelOpen(id) {
  const panel = document.getElementById(id);
  return Boolean(panel && !panel.hidden);
}

function ensureDefaultSidebarPanel() {
  if (!document.getElementById("sidebar-acts-panel")) return;
  if (!isSidebarPanelOpen("sidebar-forms-panel") && !isSidebarPanelOpen("sidebar-chat-history-panel")) {
    showActsPanel();
  }
}

function showActsPanel() {
  closeFormsPanel({ restoreDefault: false });
  closeChatHistoryPanel({ restoreDefault: false });
  const panel = document.getElementById("sidebar-acts-panel");
  const btn = document.getElementById("sidebar-acts");
  if (panel) panel.hidden = false;
  btn?.classList.add("is-active");
}

function closeActsPanel() {
  const panel = document.getElementById("sidebar-acts-panel");
  const btn = document.getElementById("sidebar-acts");
  if (panel) panel.hidden = true;
  btn?.classList.remove("is-active");
}

function toggleActsPanel() {
  const panel = document.getElementById("sidebar-acts-panel");
  if (!panel) return;
  if (!panel.hidden) {
    closeActsPanel();
    return;
  }
  showActsPanel();
}

function toggleFormsPanel() {
  const panel = document.getElementById("sidebar-forms-panel");
  const btn = document.getElementById("sidebar-forms");
  if (!panel) return;
  const open = panel.hidden;
  if (open) {
    closeActsPanel();
    closeChatHistoryPanel({ restoreDefault: false });
  }
  panel.hidden = !open;
  btn?.classList.toggle("is-active", open);
  document.getElementById("sidebar-acts")?.classList.toggle("is-active", !open);
  if (open) {
    renderFormsPanel();
    ensureFormManifestLoaded().then(() => {
      if (!panel.hidden) renderFormsPanel();
    });
  } else {
    ensureDefaultSidebarPanel();
  }
}

function closeFormsPanel(options = {}) {
  const panel = document.getElementById("sidebar-forms-panel");
  const btn = document.getElementById("sidebar-forms");
  if (panel) panel.hidden = true;
  btn?.classList.remove("is-active");
  if (options.restoreDefault !== false) ensureDefaultSidebarPanel();
}

function renderChatHistoryPanel() {
  const list = document.getElementById("sidebar-chat-history-list");
  if (!list) return;

  if (!state.chatSessions.length) {
    list.innerHTML = '<li class="sidebar-chat-history-empty">No chat history yet</li>';
    return;
  }

  list.innerHTML = state.chatSessions.map((session) => `
    <li>
      <button type="button" class="sidebar-chat-history-item${session.id === state.viewingChatSessionId && !state.pendingNewChat ? " is-active" : ""}" data-session-id="${esc(session.id)}">
        <span class="sidebar-chat-history-item-title">${esc(session.title)}</span>
        <span class="sidebar-chat-history-item-meta">${getSessionMessages(session).length} message${getSessionMessages(session).length === 1 ? "" : "s"}</span>
      </button>
    </li>
  `).join("");
}

function initChatHistoryPanel() {
  const list = document.getElementById("sidebar-chat-history-list");
  if (!list || list.dataset.bound === "1") return;
  list.dataset.bound = "1";
  list.addEventListener("click", (e) => {
    const btn = e.target.closest(".sidebar-chat-history-item");
    if (!btn?.dataset.sessionId) return;
    openChatSession(btn.dataset.sessionId);
  });
}

function toggleChatHistoryPanel() {
  const panel = document.getElementById("sidebar-chat-history-panel");
  const btn = document.getElementById("sidebar-chat-history");
  if (!panel) return;
  const open = panel.hidden;
  if (open) {
    closeActsPanel();
    closeFormsPanel({ restoreDefault: false });
  }
  panel.hidden = !open;
  btn?.classList.toggle("is-active", open);
  document.getElementById("sidebar-acts")?.classList.toggle("is-active", !open);
  if (open) renderChatHistoryPanel();
  else ensureDefaultSidebarPanel();
}

function closeChatHistoryPanel(options = {}) {
  const panel = document.getElementById("sidebar-chat-history-panel");
  const btn = document.getElementById("sidebar-chat-history");
  if (panel) panel.hidden = true;
  btn?.classList.remove("is-active");
  if (options.restoreDefault !== false) ensureDefaultSidebarPanel();
}

function purgeExpiredChatSessions() {
  const cutoff = Date.now() - CHAT_RETENTION_MS;
  const before = state.chatSessions.length;
  state.chatSessions = state.chatSessions.filter((session) => {
    const updatedAt = Number.isFinite(session?.updatedAt) ? session.updatedAt : 0;
    return updatedAt >= cutoff;
  });
  if (state.chatSessions.length !== before) {
    if (state.activeChatId && !state.chatSessions.some((s) => s.id === state.activeChatId)) {
      state.activeChatId = null;
    }
    if (state.viewingChatSessionId && !state.chatSessions.some((s) => s.id === state.viewingChatSessionId)) {
      state.viewingChatSessionId = null;
    }
    saveChatSessionsToStorage();
  }
}

function switchAct(actKey, options = {}) {
  actCloseTap = { key: null, at: 0 };
  if (actKey === IT_COMPARE_ACT) {
    enterItCompareMode(options.number1961);
    return;
  }
  state.currentAct = actKey;
  const chapterFilter = document.getElementById("chapter-filter");
  if (chapterFilter) chapterFilter.value = "";
  closeChapterSearchResults();
  renderActList();
  renderChapterPanel();
  updateSearchPlaceholders();
  if (!options.keepView) showHome();
}

function closeChapterSearchResults() {
  const box = document.getElementById("chapter-search-results");
  if (box) {
    box.hidden = true;
    box.innerHTML = "";
  }
}

function closeTransientPanels() {
  const searchBox = document.getElementById("panel-search-results");
  if (searchBox) {
    searchBox.hidden = true;
    searchBox.innerHTML = "";
  }
  closeChapterSearchResults();
  closeChatHistoryPanel();
  closeFormsPanel();
  document.querySelectorAll(".chat-msg-related-panel").forEach((p) => { p.hidden = true; });
  const relatedPanel = document.getElementById("section-related-panel");
  if (relatedPanel) relatedPanel.hidden = true;
}

const PDF_MARGIN_X = 56;
const PDF_MARGIN_TOP = 72;
const PDF_MARGIN_BOTTOM = 64;
const PDF_BODY_SIZE = 10;
const PDF_BODY_LINE = 12;
const PDF_PARA_GAP = 6;
const PDF_TITLE_SIZE = 12;
const PDF_CHAPTER_SIZE = 11;
const PDF_HEADING_SIZE = 11;
const PDF_CHAT_EXPLANATION_MAX = 900;
const PDF_FONT = "times";

function pdfSetFont(doc, style = "normal", size = PDF_BODY_SIZE) {
  const safeStyle = style === "italic" ? "normal" : style;
  doc.setFont(PDF_FONT, safeStyle);
  doc.setFontSize(size);
  doc.setTextColor(0, 0, 0);
}

function pdfInitDocument(doc) {
  pdfSetFont(doc, "normal", PDF_BODY_SIZE);
}

function pdfSanitizeText(text) {
  return (text || "")
    .replace(/\u20B9/g, "Rs. ")
    .replace(/\u2026/g, "...")
    .replace(/[\u2014\u2013]/g, "-")
    .replace(/\u2192/g, " to ")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function pdfCleanImportArtifacts(text) {
  return (text || "")
    .replace(/\d+\[([^\]]+)\]/g, "$1")
    .replace(/\*{3,}/g, "")
    .replace(/\s*\]\s*$/gm, "")
    .replace(/\.-\s*/g, ". ")
    .replace(/\]\s+CHAPTER\s+[IVXLC\d]+[^\n]*/gi, "");
}

function pdfNormalizeContent(text) {
  return pdfCleanImportArtifacts(pdfSanitizeText(text || ""))
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function pdfSplitActContentLines(content) {
  let text = pdfNormalizeContent(content);
  text = text
    .replace(/([;.)])\s+(?=\([a-z]\)\s)/g, "$1\n")
    .replace(/([;.)])\s+(?=\([A-Z]\)\s)/g, "$1\n")
    .replace(/([;.)])\s+(?=\([IVXLC]+\)\s)/gi, "$1\n")
    .replace(/([;.)])\s+(?=\d+\(\d+[a-z]?\)\s)/g, "$1\n")
    .replace(/\s+--\s+/g, "\n-- ")
    .replace(/;\s+(?=[""])/g, ";\n")
    .replace(/([.!?])\s+(?=[A-Z][a-z])/g, "$1\n");
  return text.split("\n");
}

function pdfEnsureSpace(doc, y, needed) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - PDF_MARGIN_X * 2;
  if (y + needed > pageHeight - PDF_MARGIN_BOTTOM) {
    doc.addPage();
    pdfSetFont(doc, "normal", PDF_BODY_SIZE);
    let newY = PDF_MARGIN_TOP;
    const header = doc.__pdfRunningHeader;
    if (header) {
      newY = pdfWriteBlock(doc, header, PDF_MARGIN_X, newY, maxWidth, {
        style: "normal",
        size: 9,
        align: "left",
        gapAfter: 4,
      });
      newY = pdfDrawDivider(doc, newY, 180);
    }
    return newY;
  }
  return y;
}

function pdfClassifyLine(line) {
  const text = line.trim();
  if (!text) return "blank";
  if (/^\([a-z]+\)\s/.test(text)) return "lettered";
  if (/^\([A-Z]\)\s/.test(text)) return "upperletter";
  if (/^\([IVXLC]+\)\s/.test(text)) return "roman";
  if (/^CHAPTER\s+[IVXLCDM\d]+/i.test(text)) return "chapter";
  if (/^section\s+\d+\s*\(/i.test(text)) return "subclause";
  if (/^Section\s+\d+/i.test(text)) return "section";
  if (/^\d+\(\d+[a-z]?\)/.test(text)) return "clause";
  if (/^--\s/.test(text)) return "body";
  if (/^[A-Z][A-Za-z0-9\s,&()-]{2,80}:$/.test(text)) return "subheading";
  if (/^["“]/.test(text)) return "definition";
  if (text.length < 56 && text === text.toUpperCase() && /[A-Z]/.test(text) && !text.includes(":")) {
    return "chapter";
  }
  return "body";
}

function pdfWriteClauseBlock(doc, text, x, cursorY, maxWidth, indent) {
  return pdfWriteBlock(doc, text, x, cursorY, maxWidth, {
    style: "normal",
    size: PDF_BODY_SIZE,
    align: "justify",
    indent,
    gapAfter: PDF_PARA_GAP,
  });
}

function pdfMergeFollowingBodyLines(lines, startIndex) {
  let clauseText = lines[startIndex].trim();
  let i = startIndex + 1;
  while (i < lines.length && lines[i].trim()) {
    const nextKind = pdfClassifyLine(lines[i]);
    if (nextKind === "body" || nextKind === "definition") {
      clauseText += ` ${lines[i].trim()}`;
      i += 1;
    } else {
      break;
    }
  }
  return { clauseText, nextIndex: i };
}

function pdfWriteBlock(doc, text, x, y, maxWidth, options = {}) {
  const {
    lineHeight = PDF_BODY_LINE,
    align = "left",
    style = "normal",
    size = PDF_BODY_SIZE,
    indent = 0,
    gapAfter = 0,
  } = options;

  pdfSetFont(doc, style, size);

  const wrapWidth = maxWidth - indent;
  const wrapped = doc.splitTextToSize(pdfSanitizeText(text).trim(), wrapWidth);
  const blockHeight = wrapped.length * lineHeight + gapAfter;
  let cursorY = pdfEnsureSpace(doc, y, blockHeight);

  if (align === "center") {
    const pageWidth = doc.internal.pageSize.getWidth();
    wrapped.forEach((line) => {
      const lineWidth = doc.getTextWidth(line);
      doc.text(line, (pageWidth - lineWidth) / 2, cursorY);
      cursorY += lineHeight;
    });
  } else if (align === "justify") {
    pdfSetFont(doc, style, size);
    doc.text(wrapped, x + indent, cursorY, { align: "justify", maxWidth: wrapWidth });
    cursorY += wrapped.length * lineHeight;
  } else {
    wrapped.forEach((line) => {
      doc.text(line, x + indent, cursorY);
      cursorY += lineHeight;
    });
  }

  return cursorY + gapAfter;
}

function pdfWriteContent(doc, content, x, y, maxWidth) {
  const lines = pdfSplitActContentLines(content);
  let cursorY = y;
  let i = 0;

  pdfSetFont(doc, "normal", PDF_BODY_SIZE);

  while (i < lines.length) {
    const raw = lines[i];

    if (!raw.trim()) {
      cursorY = pdfEnsureSpace(doc, cursorY, PDF_PARA_GAP);
      cursorY += PDF_PARA_GAP;
      i += 1;
      continue;
    }

    const kind = pdfClassifyLine(raw);

    if (kind === "chapter") {
      cursorY = pdfWriteBlock(doc, raw, x, cursorY, maxWidth, {
        style: "bold",
        size: PDF_CHAPTER_SIZE,
        align: "center",
        gapAfter: 6,
      });
      i += 1;
      continue;
    }

    if (kind === "subclause" || kind === "clause" || kind === "lettered" || kind === "upperletter" || kind === "roman") {
      const merged = pdfMergeFollowingBodyLines(lines, i);
      const indent = kind === "roman" || kind === "upperletter" ? 28 : kind === "lettered" ? 20 : 16;
      cursorY = pdfWriteClauseBlock(doc, merged.clauseText, x, cursorY, maxWidth, indent);
      i = merged.nextIndex;
      continue;
    }

    if (kind === "section") {
      cursorY = pdfWriteBlock(doc, raw, x, cursorY, maxWidth, {
        style: "bold",
        size: PDF_BODY_SIZE,
        align: "left",
        gapAfter: 6,
      });
      i += 1;
      continue;
    }

    if (kind === "subheading") {
      cursorY = pdfWriteBlock(doc, raw, x, cursorY, maxWidth, {
        style: "bold",
        size: PDF_BODY_SIZE,
        align: "left",
        gapAfter: 4,
      });
      i += 1;
      continue;
    }

    const paragraph = [];
    while (i < lines.length && lines[i].trim()) {
      const lineKind = pdfClassifyLine(lines[i]);
      if (lineKind === "body" || lineKind === "definition") {
        paragraph.push(lines[i].trim());
        i += 1;
      } else {
        break;
      }
    }

    if (!paragraph.length) continue;

    const text = paragraph.join(" ");
    const isDefinition = paragraph.length === 1 && /^["“]/.test(paragraph[0]);

    cursorY = pdfWriteBlock(doc, text, x, cursorY, maxWidth, {
      style: "normal",
      size: PDF_BODY_SIZE,
      indent: isDefinition ? 20 : 0,
      align: "justify",
      gapAfter: PDF_PARA_GAP,
    });
  }

  pdfSetFont(doc, "normal", PDF_BODY_SIZE);
  return cursorY;
}

function copySection() {
  if (!state.currentSection) return;

  const { actKey, number } = state.currentSection;
  const found = findSectionInAct(actKey, number);
  if (!found) return;

  const { section } = found;

  const heading = document.getElementById("section-heading")?.textContent?.trim() || "";
  const body = document.getElementById("section-body")?.textContent?.trim() || "";
  const explanationEl = document.querySelector("#section-explanation .explanation-text");
  const explanation = explanationEl?.textContent?.trim() || "";

  let text = heading;
  if (body) text += `\n\n${body}`;
  if (explanation) text += `\n\nExplanation\n${explanation}`;

  navigator.clipboard.writeText(text).then(() => {
    flashActionButtons(".js-copy-section", "Copied!");
  }).catch(() => {
    alert("Could not copy to clipboard.");
  });
}

function flashActionLabel(btnId, text, ms = 1500) {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  flashActionButtons(`#${btnId}`, text, ms);
}

function flashActionButtons(selector, text, ms = 1500) {
  document.querySelectorAll(selector).forEach((btn) => {
    const original = btn.getAttribute("aria-label") || "";
    btn.setAttribute("aria-label", text);
    btn.classList.add("is-active");
    setTimeout(() => {
      btn.setAttribute("aria-label", original);
      btn.classList.remove("is-active");
    }, ms);
  });
}

function handleHeaderExport() {
  if (isCompareViewVisible()) {
    exportCompareSection();
    return;
  }
  if (isChatViewVisible()) {
    exportChat();
    return;
  }
  const viewSection = document.getElementById("view-section");
  if (viewSection && window.getComputedStyle(viewSection).display !== "none") {
    exportCurrent();
    return;
  }
  alert("Nothing to export. Open a section or start a chat first.");
}

function pdfStripDuplicateSectionHeaders(content, section, chapterTitle) {
  const lines = pdfNormalizeContent(content).split("\n");
  let i = 0;

  while (i < lines.length && !lines[i].trim()) i += 1;

  while (i < lines.length && lines[i].trim()) {
    const kind = pdfClassifyLine(lines[i]);
    if (kind === "chapter" || pdfLineMatchesChapter(lines[i], chapterTitle)) {
      i += 1;
      while (i < lines.length && !lines[i].trim()) i += 1;
      continue;
    }
      break;
    }

  while (i < lines.length && lines[i].trim()) {
    if (pdfLineMatchesSection(lines[i], section) || pdfLineMatchesSectionTitle(lines[i], section)) {
      i += 1;
      while (i < lines.length && !lines[i].trim()) i += 1;
      if (i < lines.length && pdfLineMatchesSectionTitle(lines[i], section)) {
        i += 1;
        while (i < lines.length && !lines[i].trim()) i += 1;
      }
      continue;
    }

    const bareRemainder = pdfStripBareSectionLine(lines[i], section);
    if (bareRemainder !== null) {
      if (bareRemainder) lines[i] = bareRemainder;
      else i += 1;
      if (bareRemainder) break;
      continue;
    }
    break;
  }

  return lines.slice(i).join("\n").trim();
}

function pdfLineMatchesBareSection(line, section) {
  const text = line.trim();
  if (!text) return false;
  const num = String(section.number).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^(?:\\d+\\[)?${num}\\.\\s*`, "i").test(text);
}

function pdfStripBareSectionLine(line, section) {
  const text = line.trim();
  if (!text || !pdfLineMatchesBareSection(text, section)) return null;

  const num = String(section.number).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let remainder = text.replace(new RegExp(`^(?:\\d+\\[)?${num}\\.\\s*`, "i"), "");
  const title = (section.title || "").trim().replace(/\.$/, "");
  if (title && remainder.toLowerCase().startsWith(title.toLowerCase())) {
    remainder = remainder.slice(title.length).replace(/^[\s.:—-]+/, "");
  }
  remainder = remainder.trim();
  return remainder || "";
}

function pdfShouldIncludeExplanation(bodyText, explanation) {
  if (!explanation?.trim()) return false;
  const bodyNorm = pdfNormalizeContent(bodyText).replace(/\s+/g, " ").toLowerCase();
  const expNorm = pdfNormalizeContent(explanation).replace(/\s+/g, " ").toLowerCase();
  if (!expNorm || expNorm.length < 30) return false;
  if (bodyNorm.includes(expNorm) || expNorm.includes(bodyNorm.slice(0, Math.min(600, bodyNorm.length)))) {
    return false;
  }
  const bodyStart = bodyNorm.slice(0, 220);
  const expStart = expNorm.slice(0, 220);
  if (bodyStart && expStart && bodyStart.slice(0, 120) === expStart.slice(0, 120)) return false;
  return true;
}

function getChatExportQueryLabel(msg, userQuery, resolved) {
  if (userQuery?.trim()) return userQuery.trim();
  if (msg.exportQuery?.trim()) return msg.exportQuery.trim();
  if (resolved) {
    const actLabel = ACT_CONFIG[resolved.actKey]?.label || resolved.actKey;
    return `Related section — ${actLabel}, Section ${resolved.section.number}: ${getSectionDisplayTitle(resolved.section)}`;
  }
  return null;
}

function pdfNormalizeHeaderLine(text) {
  return (text || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[:.]+$/g, "")
    .toUpperCase();
}

function pdfLineMatchesChapter(line, chapterTitle) {
  if (!chapterTitle) return false;
  const a = pdfNormalizeHeaderLine(line);
  const b = pdfNormalizeHeaderLine(chapterTitle);
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function pdfLineMatchesSection(line, section) {
  const text = line.trim();
  if (!text || /^\d+\(/.test(text)) return false;
  const num = String(section.number).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^Section\\s+${num}\\b\\.?`, "i").test(text);
}

function pdfLineMatchesSectionTitle(line, section) {
  const text = line.trim().replace(/\.$/, "");
  const title = (section.title || "").trim().replace(/\.$/, "");
  if (!title) return false;
  return text.toLowerCase() === title.toLowerCase();
}

function stripMarkdownForPdf(text) {
  return (text || "").replace(/\*\*/g, "");
}

function findActKeyByLabel(label) {
  if (!label) return null;
  const needle = label.trim().toLowerCase();
  let bestPartial = null;
  let bestPartialScore = 0;

  for (const [key, cfg] of Object.entries(ACT_CONFIG)) {
    if (!cfg.available) continue;
    const actLabel = cfg.label.toLowerCase();
    if (actLabel === needle) return key;
    if (actLabel.includes(needle) || needle.includes(actLabel)) {
      const score = Math.min(actLabel.length, needle.length);
      if (score > bestPartialScore) {
        bestPartialScore = score;
        bestPartial = key;
      }
    }
  }

  return bestPartial;
}

function parseSectionFromAssistantText(text) {
  const line = stripMarkdownForPdf((text || "").split("\n")[0]).trim();
  const match = line.match(/^(.+?)\s*(?:—|-)\s*Section\s+(\d+[A-Za-z]*)\s*:\s*(.+)$/i);
  if (!match) return null;

  const actKey = findActKeyByLabel(match[1].trim());
  if (!actKey) return null;

  return { actKey, number: parseSectionRef(match[2]) };
}

function resolveChatSectionForExport(msg, pendingQuery) {
  if (msg.role !== "assistant") return null;

  const tryLookup = (actKey, number) => {
    if (!actKey || number == null || !state.acts[actKey]) return null;
    const found = findSectionInAct(actKey, number);
    return found ? { actKey, section: found.section, chapterTitle: found.chapterTitle } : null;
  };

  if (msg.result?.actKey && msg.result?.number != null) {
    const hit = tryLookup(msg.result.actKey, msg.result.number);
    if (hit) return hit;
  }

  const parsed = parseSectionFromAssistantText(msg.text);
  if (parsed) {
    const hit = tryLookup(parsed.actKey, parsed.number);
    if (hit) return hit;
  }

  if (pendingQuery) {
    const search = resolveChatSearch(pendingQuery);
    const top = search.results[0];
    if (top) {
      const hit = tryLookup(top.actKey, top.number);
      if (hit) return hit;
    }
  }

  return null;
}

function pdfDrawDivider(doc, y, color = 120) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const cursorY = pdfEnsureSpace(doc, y, 12);
  doc.setDrawColor(color, color, color);
  doc.setLineWidth(0.5);
  doc.line(PDF_MARGIN_X, cursorY, pageWidth - PDF_MARGIN_X, cursorY);
  return cursorY + PDF_BODY_LINE * 0.8;
}

function pdfRenderChatQueryBlock(doc, startY, maxWidth, queryText, label = "YOUR QUESTION") {
  let cursorY = pdfWriteBlock(doc, label, PDF_MARGIN_X, startY, maxWidth, {
    style: "bold",
    size: 10,
    align: "left",
    gapAfter: 4,
  });
  cursorY = pdfWriteBlock(doc, queryText, PDF_MARGIN_X, cursorY, maxWidth, {
    style: "normal",
    size: PDF_BODY_SIZE,
    align: "justify",
    gapAfter: 8,
  });
  return pdfDrawDivider(doc, cursorY);
}

function pdfRenderActSection(doc, actKey, section, chapterTitle, options = {}) {
  const { queryText = null, chatExport = false } = options;
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - PDF_MARGIN_X * 2;
  let cursorY = PDF_MARGIN_TOP;

  const displayTitle = getSectionDisplayTitle(section);
  const runningHeader = `${ACT_CONFIG[actKey].label} — Section ${section.number}: ${displayTitle}`;
  if (chatExport) {
    doc.__pdfRunningHeader = runningHeader;
  }

  if (queryText) {
    cursorY = pdfRenderChatQueryBlock(doc, cursorY, maxWidth, queryText);
  }

  cursorY = pdfEnsureSpace(doc, cursorY, PDF_BODY_LINE * 4);
  cursorY = pdfWriteBlock(doc, ACT_CONFIG[actKey].label.toUpperCase(), PDF_MARGIN_X, cursorY, maxWidth, {
    style: "bold",
    size: PDF_TITLE_SIZE,
    align: "center",
    gapAfter: PDF_BODY_LINE * 0.6,
  });

  if (chapterTitle) {
    cursorY = pdfWriteBlock(doc, chapterTitle, PDF_MARGIN_X, cursorY, maxWidth, {
      style: "bold",
      size: PDF_CHAPTER_SIZE,
      align: "center",
      gapAfter: PDF_BODY_LINE * 0.6,
    });
  }

  cursorY = pdfDrawDivider(doc, cursorY);

  const heading = `Section ${section.number}: ${displayTitle}`;
  cursorY = pdfWriteBlock(doc, heading, PDF_MARGIN_X, cursorY, maxWidth, {
    style: "bold",
    size: PDF_HEADING_SIZE,
    align: "left",
    gapAfter: PDF_PARA_GAP,
  });

  if (chatExport) {
    cursorY = pdfWriteBlock(doc, "STATUTE TEXT", PDF_MARGIN_X, cursorY, maxWidth, {
      style: "bold",
      size: 10,
      align: "left",
      gapAfter: 6,
    });
  }

  const bodyContent = getSectionDisplayContent(section, chapterTitle);
  cursorY = pdfWriteContent(doc, bodyContent, PDF_MARGIN_X, cursorY, maxWidth);

  const explanation = section.explanation || "";
  const includeExplanation = chatExport
    ? pdfShouldIncludeExplanation(bodyContent, explanation)
    : Boolean(explanation?.trim());

  if (includeExplanation) {
    let expText = pdfNormalizeContent(explanation);
    if (chatExport && expText.length > PDF_CHAT_EXPLANATION_MAX) {
      expText = `${expText.slice(0, PDF_CHAT_EXPLANATION_MAX)}...`;
    }
    cursorY += PDF_PARA_GAP;
    cursorY = pdfEnsureSpace(doc, cursorY, PDF_BODY_LINE * 2);
    cursorY = pdfDrawDivider(doc, cursorY, 180);
    cursorY = pdfWriteBlock(
      doc,
      chatExport ? "SUMMARY / EXPLANATION" : "EXPLANATION",
      PDF_MARGIN_X,
      cursorY,
      maxWidth,
      { style: "bold", size: PDF_HEADING_SIZE, align: "left", gapAfter: 6 }
    );
    cursorY = pdfWriteContent(doc, expText, PDF_MARGIN_X, cursorY, maxWidth);
  }

  if (chatExport) {
    delete doc.__pdfRunningHeader;
  }
}

function pdfRenderChatNotePage(doc, body, queryText) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - PDF_MARGIN_X * 2;
  let cursorY = PDF_MARGIN_TOP;

  doc.__pdfRunningHeader = "Chat response (no section match)";

  if (queryText) {
    cursorY = pdfRenderChatQueryBlock(doc, cursorY, maxWidth, queryText);
  }

  cursorY = pdfWriteBlock(doc, "RESPONSE", PDF_MARGIN_X, cursorY, maxWidth, {
    style: "bold",
    size: PDF_HEADING_SIZE,
    align: "left",
    gapAfter: 6,
  });

  const normalized = pdfNormalizeContent(stripMarkdownForPdf(body));
  const paragraphs = normalized.split(/\n{2,}/).filter((p) => p.trim());
  const blocks = paragraphs.length ? paragraphs : [normalized];

  for (const para of blocks) {
    cursorY = pdfWriteBlock(doc, para.trim(), PDF_MARGIN_X, cursorY, maxWidth, {
      style: "normal",
      size: PDF_BODY_SIZE,
      align: "justify",
      gapAfter: PDF_PARA_GAP,
    });
  }

  delete doc.__pdfRunningHeader;
}

function buildChatExportItems(messages) {
  const items = [];
  let pendingQuery = null;

  messages.forEach((msg) => {
    if (msg.role === "user") {
      pendingQuery = stripMarkdownForPdf(msg.text).trim() || null;
      return;
    }

    const queryForMsg = pendingQuery;
    pendingQuery = null;
    const resolved = resolveChatSectionForExport(msg, queryForMsg);
    const queryLabel = getChatExportQueryLabel(msg, queryForMsg, resolved) || "Chat response";

    if (resolved) {
      items.push({
        type: "section",
        query: queryForMsg,
        queryLabel,
        actKey: resolved.actKey,
        section: resolved.section,
        chapterTitle: resolved.chapterTitle,
        label: `${ACT_CONFIG[resolved.actKey].label} - Section ${resolved.section.number}: ${getSectionDisplayTitle(resolved.section)}`,
      });
      return;
    }

    items.push({
      type: "note",
      query: queryForMsg,
      queryLabel,
      body: stripMarkdownForPdf(msg.text),
    });
  });

  return items;
}

function pdfRenderChatCoverPage(doc, session, items) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - PDF_MARGIN_X * 2;
  let cursorY = PDF_MARGIN_TOP;

  cursorY = pdfWriteBlock(doc, "CA CLOUDDESK - CHAT EXPORT INDEX", PDF_MARGIN_X, cursorY, maxWidth, {
    style: "bold",
    size: PDF_TITLE_SIZE,
    align: "center",
    gapAfter: PDF_BODY_LINE * 0.6,
  });

  const sessionTitle = session?.title || "Chat";
  cursorY = pdfWriteBlock(doc, `Session: ${sessionTitle}`, PDF_MARGIN_X, cursorY, maxWidth, {
    style: "normal",
    size: PDF_BODY_SIZE,
    align: "center",
    gapAfter: PDF_BODY_LINE * 0.4,
  });

  const dateStr = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  cursorY = pdfWriteBlock(doc, `Exported on ${dateStr}`, PDF_MARGIN_X, cursorY, maxWidth, {
    style: "normal",
    size: PDF_BODY_SIZE,
    align: "center",
    gapAfter: PDF_BODY_LINE * 0.6,
  });

  cursorY = pdfEnsureSpace(doc, cursorY, 12);
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.5);
  doc.line(PDF_MARGIN_X, cursorY, pageWidth - PDF_MARGIN_X, cursorY);
  cursorY += PDF_BODY_LINE * 1.4;

  if (items.length) {
    cursorY = pdfWriteBlock(doc, "CONTENTS", PDF_MARGIN_X, cursorY, maxWidth, {
      style: "bold",
      size: PDF_HEADING_SIZE,
      align: "left",
      gapAfter: 4,
    });

    cursorY = pdfWriteBlock(
      doc,
      "Each item below starts on its own page in this PDF.",
      PDF_MARGIN_X,
      cursorY,
      maxWidth,
      { style: "normal", size: PDF_BODY_SIZE, align: "left", gapAfter: PDF_PARA_GAP }
    );

    items.forEach((item, idx) => {
      const pageNum = idx + 2;
      const queryLine = `${idx + 1}. ${item.queryLabel}  (Page ${pageNum})`;
      cursorY = pdfWriteBlock(doc, queryLine, PDF_MARGIN_X, cursorY, maxWidth, {
        style: "normal",
        size: PDF_BODY_SIZE,
        align: "left",
        gapAfter: 2,
      });

      if (item.type === "section") {
        cursorY = pdfWriteBlock(
          doc,
          `${ACT_CONFIG[item.actKey].label} — Section ${item.section.number}: ${getSectionDisplayTitle(item.section)}`,
          PDF_MARGIN_X,
          cursorY,
          maxWidth,
          { style: "bold", size: PDF_BODY_SIZE, align: "left", indent: 16, gapAfter: PDF_PARA_GAP }
        );
        return;
      }

      const preview = item.body.split("\n")[0].slice(0, 120);
      cursorY = pdfWriteBlock(doc, preview, PDF_MARGIN_X, cursorY, maxWidth, {
        style: "normal",
        size: PDF_BODY_SIZE,
        align: "left",
        indent: 16,
        gapAfter: PDF_PARA_GAP,
      });
    });
  }
}

function pdfAddPageFooters(doc, sessionTitle) {
  const total = doc.internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const footerTitle = pdfSanitizeText(sessionTitle || "Chat").slice(0, 48);

  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    pdfSetFont(doc, "normal", 9);
    doc.setTextColor(80, 80, 80);
    doc.text(`CA CloudDesk — ${footerTitle}`, PDF_MARGIN_X, pageHeight - 36);
    doc.text(`Page ${i} of ${total}`, pageWidth - PDF_MARGIN_X, pageHeight - 36, { align: "right" });
    doc.setTextColor(0, 0, 0);
  }
}

function pdfFilenameFromChatTitle(title) {
  const safe = pdfSanitizeText(title || "chat")
    .trim()
    .slice(0, 60)
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  return `${safe || "chat"}.pdf`;
}

function pdfTruncateForCell(text, maxChars = 1800) {
  const t = pdfSanitizeText(text || "").trim();
  if (!t) return "—";
  if (t.length <= maxChars) return t;
  return `${t.slice(0, maxChars)}\n\n[Truncated for PDF table. Use IT Compare in the app for the full section text.]`;
}

function pdfWrapCellText(doc, text, maxWidth, size = PDF_BODY_SIZE) {
  pdfSetFont(doc, "normal", size);
  const clean = pdfSanitizeText(text || "").trim();
  return doc.splitTextToSize(clean || "—", maxWidth);
}

function pdfDrawCompareTableRow(doc, y, layout, cells, { header = false } = {}) {
  const { x0, col1W, col2W, col3W, pad, tableWidth } = layout;
  const x1 = x0 + col1W;
  const x2 = x1 + col2W;
  const style = header ? "bold" : "normal";
  const size = PDF_BODY_SIZE;
  const lineH = PDF_BODY_LINE;

  const lines1 = pdfWrapCellText(doc, cells[0], col1W - pad * 2, size);
  const lines2 = pdfWrapCellText(doc, cells[1], col2W - pad * 2, size);
  const lines3 = pdfWrapCellText(doc, cells[2], col3W - pad * 2, size);
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxRowH = pageHeight - PDF_MARGIN_TOP - PDF_MARGIN_BOTTOM - 8;
  const maxLines = Math.max(4, Math.floor((maxRowH - pad * 2) / lineH));
  const cap = (lines) => (lines.length > maxLines ? lines.slice(0, maxLines) : lines);
  const capped1 = cap(lines1);
  const capped2 = cap(lines2);
  const capped3 = cap(lines3);
  const rowH = Math.max(capped1.length, capped2.length, capped3.length) * lineH + pad * 2;

  let cursorY = pdfEnsureSpace(doc, y, rowH);
  doc.setDrawColor(70, 70, 70);
  doc.setLineWidth(0.5);
  doc.rect(x0, cursorY, col1W, rowH);
  doc.rect(x1, cursorY, col2W, rowH);
  doc.rect(x2, cursorY, col3W, rowH);

  pdfSetFont(doc, style, size);
  const textY = cursorY + pad + lineH * 0.85;
  doc.text(capped1, x0 + pad, textY);
  doc.text(capped2, x1 + pad, textY);
  doc.text(capped3, x2 + pad, textY);
  return cursorY + rowH;
}

function pdfDrawCompareTable(doc, startY, rows) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const tableWidth = pageWidth - PDF_MARGIN_X * 2;
  const col1W = tableWidth * 0.17;
  const col2W = (tableWidth - col1W) / 2;
  const col3W = col2W;
  const layout = { x0: PDF_MARGIN_X, col1W, col2W, col3W, pad: 6, tableWidth };

  let cursorY = pdfDrawCompareTableRow(
    doc,
    startY,
    layout,
    ["Item", "Income Tax Act, 1961", "Income Tax Bill, 2025"],
    { header: true }
  );
  for (const row of rows) {
    cursorY = pdfDrawCompareTableRow(doc, cursorY, layout, row);
  }
  return cursorY;
}

function buildCompareExportTableRows(section1961, section2025) {
  const entry = getItCompareEntry("income-tax-1961", section1961);
  const found1961 = findSectionInAct("income-tax-1961", section1961);
  const peers = getValidMapPeers("income-tax-1961", entry?.mapTo2025);
  const title1961 = found1961
    ? getSectionDisplayTitle(found1961.section, entry)
    : (entry?.title || "—");

  let sec2025Label = "No counterpart";
  let title2025 = "—";
  let text2025 = describeCompareGap("income-tax-2025", section1961).body;

  if (peers.length) {
    sec2025Label = peers.map((p) => `Sec ${p}`).join(", ");
    const titleParts = [];
    const textParts = [];
    for (const peerNum of peers) {
      const found2025 = findSectionInAct("income-tax-2025", peerNum);
      if (found2025) {
        titleParts.push(`Sec ${peerNum}: ${found2025.section.title}`);
        textParts.push(
          `Section ${peerNum}: ${found2025.section.title}\n\n`
          + getSectionDisplayContent(found2025.section, found2025.chapterTitle, null)
        );
      } else {
        titleParts.push(`Sec ${peerNum}: not in imported data`);
        textParts.push(`Section ${peerNum} is listed in the mapping but text is not available.`);
      }
    }
    title2025 = titleParts.join("\n");
    text2025 = textParts.join("\n\n—\n\n");
  } else if (section2025 != null) {
    sec2025Label = `Sec ${section2025}`;
    const found2025 = findSectionInAct("income-tax-2025", section2025);
    if (found2025) {
      title2025 = found2025.section.title;
      text2025 = getSectionDisplayContent(found2025.section, found2025.chapterTitle, null);
    }
  }

  const text1961 = found1961
    ? getSectionDisplayContent(found1961.section, found1961.chapterTitle, entry)
    : (entry ? `Section ${section1961} is in the mapping but text is not available in imported 1961 data.` : "—");

  const rows = [
    ["Section", `Sec ${section1961}`, sec2025Label],
    ["Title / heading", title1961, title2025],
    ["Change type", entry?.changeType?.replace(/_/g, " ") || "—", "—"],
  ];

  const former = getItCompareFormerTitle(entry, found1961?.section);
  if (former) rows.push(["Former heading", former, "—"]);

  const note = formatItCompareNote(entry);
  if (note) rows.push(["Status / note", note, "—"]);

  if (entry?.schedule) rows.push(["Relocation", "—", entry.schedule]);
  if (entry?.relocated) rows.push(["Relocation detail", "—", entry.relocated]);

  const exportedOn = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  rows.push(["Exported on", exportedOn, "—"]);
  rows.push(["Statute text", pdfTruncateForCell(text1961), pdfTruncateForCell(text2025)]);

  return rows;
}

function pdfRenderCompareExport(doc, section1961, section2025) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const maxWidth = pageWidth - PDF_MARGIN_X * 2;
  let cursorY = PDF_MARGIN_TOP;

  doc.__pdfRunningHeader = `IT Compare - 1961 Sec ${section1961}`;

  cursorY = pdfWriteBlock(
    doc,
    "INCOME TAX ACT, 1961 vs INCOME TAX BILL, 2025",
    PDF_MARGIN_X,
    cursorY,
    maxWidth,
    { style: "bold", size: PDF_TITLE_SIZE, align: "center", gapAfter: PDF_BODY_LINE * 0.4 }
  );
  cursorY = pdfWriteBlock(doc, "SECTION COMPARISON TABLE", PDF_MARGIN_X, cursorY, maxWidth, {
    style: "bold",
    size: PDF_CHAPTER_SIZE,
    align: "center",
    gapAfter: PDF_BODY_LINE * 0.6,
  });
  cursorY = pdfDrawDivider(doc, cursorY);

  const rows = buildCompareExportTableRows(section1961, section2025);
  pdfDrawCompareTable(doc, cursorY, rows);

  delete doc.__pdfRunningHeader;
}

function exportCompareSection() {
  if (!canShowItCompare() || !ensureItSectionMap()) {
    alert("Compare data is not loaded. Refresh the page.");
    return;
  }

  const { section1961, section2025 } = state.itCompare;
  if (section1961 == null) {
    alert("Open a section in IT Compare first.");
    return;
  }

  if (!window.jspdf?.jsPDF) {
    alert("PDF library failed to load. Please refresh the page.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  pdfInitDocument(doc);
  pdfRenderCompareExport(doc, section1961, section2025);

  const entry = getItCompareEntry("income-tax-1961", section1961);
  const peers = getValidMapPeers("income-tax-1961", entry?.mapTo2025);
  const peerPart = peers.length
    ? `vs-${peers.map((p) => String(p).replace(/[^\w]/g, "")).join("-")}-2025`
    : "vs-no-2025-peer";
  const safe1961 = String(section1961).replace(/[^\w]/g, "");
  pdfAddPageFooters(doc, `Compare Sec ${section1961}`);
  doc.save(`compare-${safe1961}-1961-${peerPart}.pdf`);
  flashActionLabel("export-btn", "Exported!");
}

function exportChat() {
  const session = getChatSessionForExport();
  if (!session) {
    if (state.pendingNewChat || !getDomChatMessageCount()) {
      alert("Nothing to export. Send a message in this chat first.");
      return;
    }
    alert("Could not match this chat for export. Open it again from chat history and retry.");
    return;
  }

  const messages = getSessionMessages(session);

  const items = buildChatExportItems(messages);
  if (!items.length) {
    alert("No exportable chat responses found.");
    return;
  }

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("PDF library failed to load. Please refresh the page.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  pdfInitDocument(doc);

  pdfRenderChatCoverPage(doc, session, items);

  items.forEach((item) => {
      doc.addPage();
    if (item.type === "section") {
      pdfRenderActSection(doc, item.actKey, item.section, item.chapterTitle, {
        queryText: item.queryLabel,
        chatExport: true,
      });
      return;
    }
    pdfRenderChatNotePage(doc, item.body, item.queryLabel);
  });

  pdfAddPageFooters(doc, session.title);
  doc.save(pdfFilenameFromChatTitle(session.title));
}

function exportCurrent() {
  if (!state.currentSection) {
    alert("Please open a section first, then click Export.");
    return;
  }

  const { actKey, number } = state.currentSection;
  const found = findSectionInAct(actKey, number);
  if (!found) return;

  const { section, chapterTitle } = found;

  if (!window.jspdf || !window.jspdf.jsPDF) {
    alert("PDF library failed to load. Please refresh the page.");
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  pdfInitDocument(doc);

  pdfRenderActSection(doc, actKey, section, chapterTitle);

  const safeTitle = getSectionDisplayTitle(section).slice(0, 40).replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-");
  const filename = `section-${section.number}${safeTitle ? `-${safeTitle}` : ""}.pdf`;
  doc.save(filename);
  flashActionButtons(".js-export-section", "Exported!");
}

function debounce(fn, ms = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function bindSearchDropdownKeys(input, resultsId, onSubmit) {
  input?.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeTransientPanels();
      return;
    }
    const box = document.getElementById(resultsId);
    const hits = box ? [...box.querySelectorAll(".panel-search-hit")] : [];
    if (!hits.length || box.hidden) {
      if (e.key === "Enter") {
        e.preventDefault();
        onSubmit(input.value);
      }
      return;
    }

    const active = hits.findIndex((el) => el.classList.contains("is-active"));
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = active < hits.length - 1 ? active + 1 : 0;
      hits.forEach((el, i) => el.classList.toggle("is-active", i === next));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = active > 0 ? active - 1 : hits.length - 1;
      hits.forEach((el, i) => el.classList.toggle("is-active", i === prev));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const pick = hits[active >= 0 ? active : 0];
      if (pick) pick.click();
      else onSubmit(input.value);
    }
  });
}

function initKeyboard() {
  document.addEventListener("keydown", (e) => {
    const tag = e.target.tagName;
    const inField = tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable;

    if (e.key === "Escape") {
      closeTransientPanels();
      return;
    }

    if (!inField && e.key === "/") {
      e.preventDefault();
      if (getSearchActScope()) {
        document.getElementById("chapter-filter")?.focus();
      } else {
        document.getElementById("panel-search")?.focus();
      }
      return;
    }

    if (document.getElementById("view-section")?.style.display === "none") return;

    if (e.key === "ArrowLeft" && !inField) {
      const prev = document.getElementById("section-prev");
      if (prev && !prev.disabled) {
        e.preventDefault();
        prev.click();
      }
    }

    if (e.key === "ArrowRight" && !inField) {
      const next = document.getElementById("section-next");
      if (next && !next.disabled) {
        e.preventDefault();
        next.click();
      }
    }
  });

  document.querySelector(".logo-brand")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      showHome();
    }
  });
}

function initFilters() {
  const actFilter = document.getElementById("act-filter");
  actFilter?.addEventListener("input", (e) => {
    applyActFilter(e.target.value);
  });

  document.getElementById("act-filter-refresh")?.addEventListener("click", () => {
    prepareRefreshToHome();
    window.location.reload();
  });

  const chapterFilter = document.getElementById("chapter-filter");
  chapterFilter?.addEventListener("input", debounce((e) => {
    const q = e.target.value;
    applyChapterFilter(q);
    renderChapterSearchResults(q);
  }));

  bindSearchDropdownKeys(chapterFilter, "chapter-search-results", (q) => handleChapterSearch(q));

  const panelSearch = document.getElementById("panel-search");
  const panelForm = document.getElementById("panel-search-form");

  const renderPanelDebounced = debounce((q) => renderPanelSearchResults(q), 150);
  panelSearch?.addEventListener("input", (e) => {
    const q = e.target.value;
    saveHomeSearchDraft(q);
    renderPanelDebounced(q);
  });

  panelSearch?.addEventListener("focus", () => {
    saveHomeSearchDraft();
  });

  bindSearchDropdownKeys(panelSearch, "panel-search-results", (q) => handlePanelSearch(q));

  panelForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    handlePanelSearch(panelSearch?.value || "");
  });

  document.addEventListener("click", (e) => {
    const panelBox = document.getElementById("panel-search-results");
    if (panelBox && !panelBox.hidden && !e.target.closest(".panel-search-wrap")) {
      panelBox.hidden = true;
    }
    const chapterBox = document.getElementById("chapter-search-results");
    if (chapterBox && !chapterBox.hidden && !e.target.closest(".chapter-panel-search")) {
      chapterBox.hidden = true;
    }
    const historyPanel = document.getElementById("sidebar-chat-history-panel");
    if (historyPanel && !historyPanel.hidden
      && !e.target.closest("#sidebar-chat-history-panel")
      && !e.target.closest("#sidebar-chat-history")) {
      closeChatHistoryPanel();
    }
    const formsPanel = document.getElementById("sidebar-forms-panel");
    if (formsPanel && !formsPanel.hidden
      && !e.target.closest("#sidebar-forms-panel")
      && !e.target.closest("#sidebar-forms")) {
      closeFormsPanel();
    }
    const chapterPanelEl = document.getElementById("chapter-panel");
    if (chapterPanelEl && isChapterPanelVisible()
      && !e.target.closest("#chapter-panel")
      && !e.target.closest("#act-nav")) {
      closeChapterPanel();
    }
    if (!e.target.closest(".chat-msg-related-wrap")) {
      document.querySelectorAll(".chat-msg-related-panel").forEach((p) => { p.hidden = true; });
    }
  });
}

function initSidebarFooter() {
  initChatHistoryPanel();
  showActsPanel();
  document.getElementById("sidebar-forms")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleFormsPanel();
  });
  document.getElementById("sidebar-acts")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleActsPanel();
  });
  document.getElementById("sidebar-chat-history")?.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleChatHistoryPanel();
  });

  document.getElementById("sidebar-theme")?.addEventListener("click", () => {
    window.toggleAppTheme?.();
  });
}

function init() {
  loadChatSessionsFromStorage();
  document.getElementById("ask-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("ask-input");
    handleAsk(input.value);
    input.value = "";
  });

  document.getElementById("export-btn").addEventListener("click", handleHeaderExport);
  document.querySelectorAll(".js-copy-section").forEach((btn) => btn.addEventListener("click", copySection));
  document.querySelectorAll(".js-export-section").forEach((btn) => btn.addEventListener("click", exportCurrent));
  document.querySelector(".logo-brand")?.addEventListener("click", showHome);
  initActNavInteraction();
  initFilters();
  initSidebarFooter();
  initCompareView();
  initKeyboard();
  window.addEventListener("resize", syncChapterPanelOffset);
  window.addEventListener("beforeunload", () => {
    const viewHome = document.getElementById("view-home");
    const viewSection = document.getElementById("view-section");
    const viewChat = document.getElementById("view-chat");
    if (viewHome?.style.display !== "none") {
      saveHomeSearchDraft();
    } else if (viewSection && window.getComputedStyle(viewSection).display !== "none") {
      /* section view state already saved in showSection */
    } else if (viewChat?.style.display === "none") {
      try {
        localStorage.setItem(CHAT_LAST_VIEW_KEY, "home");
        localStorage.removeItem(CHAT_PENDING_NEW_KEY);
        localStorage.removeItem(SECTION_VIEW_KEY);
      } catch {
        /* storage unavailable */
      }
    }
    saveChatSessionsToStorage();
  });

  loadActs()
    .then(() => {
      renderActList();
      document.getElementById("loading").style.display = "none";
      document.getElementById("app-ready").style.display = "flex";
      updateSearchPlaceholders();
      restoreViewAfterLoad();
    })
    .catch((err) => {
      document.getElementById("loading").innerHTML =
        `<p class="error">${esc(err.message)}</p><p>Open this folder with a local web server (not file://) so <code>data/</code> and <code>FORM_OF_ALL_ACT/</code> can load.</p>`;
    });
}

init();
window.showHome = showHome;
window.startNewChat = startNewChat;
