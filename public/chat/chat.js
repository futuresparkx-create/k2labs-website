// Ask K2Labs — 2027 AI-state contract:
//  - specific progress text (never a vague "Thinking..." spinner alone)
//  - answer first: 2-3 sentence chunk, "More" on demand
//  - Refine / Retry actions next to every answer
//  - named-button confirmation card before the enrollment jump
//  - error with a next step (retry, or browse courses)
//  - non-AI fallback: answers served from the site knowledge base alone
const widget = document.querySelector(".chat-widget");
if (!widget) throw new Error("chat widget missing");

const locale = widget.dataset.locale || "en";
const BASE = widget.dataset.base || "";
const ENROLL_URL = widget.dataset.enrollUrl || `${BASE}/enroll/`;
const isTa = locale === "ta";

const toggle = widget.querySelector(".chat-toggle");
const panel = widget.querySelector(".chat-panel");
const log = widget.querySelector(".chat-log");
const statusEl = widget.querySelector(".chat-status");
const form = widget.querySelector(".chat-form");
const input = form.querySelector("input");
const send = form.querySelector("button");

const L = isTa
  ? {
      hello: "K2Labs தமிழ் உதவி — தளத் தகவல்களில் இருந்து பதில்கள்.",
      stKB: "தளத் தகவல் தளத்தைப் படிக்கிறது…",
      stLoad: "உள்ளூர் மாதிரி ஏற்றப்படுகிறது (~57 MB, முதல் கேள்வி மட்டும்)…",
      stAnswer: "உள்ளூர் மாதிரி பதிலளிக்கிறது…",
      stKBdone: "தளத் தகவல்களில் இருந்து பதில் — மாதிரி தேவையில்லை.",
      stReady: "தயார்.",
      stErr: "மாதிரி கிடைக்கவில்லை — தளத் தகவல்களில் இருந்து பதில்.",
      more: "மேலும்",
      less: "சுருக்கு",
      min: "சிறிதாக்கு",
      unmin: "விரிவாக்கு",
      retry: "மீண்டும் முயற்சி",
      refine: "வேறுவிதமாகக் கேளுங்கள்",
      errTitle: "பதில் தரவில்லை.",
      errNext: "அடுத்த படி: மீண்டும் முயற்சிக்கவும் அல்லது பாடங்கள் பக்கத்தைப் பாருங்கள்.",
      confirmTitle: "K2Labs-இல் பதிவு",
      confirmDetail:
        "Track A — AI Business Toolkit (2 வாரங்கள்) அல்லது Track B — AI-Native Software Engineering (4 வாரங்கள்). படிவம் உங்கள் விவரங்களையும் டிராக் தேர்வையும் கேக்கும்.",
      confirmPrimary: "பதிவு படிவத்தைத் திற ↗",
      confirmSecondary: "பாட விவரங்கள்",
      fallbackTa: "இந்தத் தகவலை தளத்தின் தமிழ் உள்ளடக்கத்தில் கண்டுபிடிக்க முடியவில்லை. ஆங்கிலத்தில் கேளுங்கள் — உள்ளூர் மாதிரி ஆங்கிலத்தில் பதிலளிக்கும்.",
    }
  : {
      hello: "K2Labs assistant — answers from the site knowledge base; a local model handles open questions.",
      stKB: "Reading the K2Labs knowledge base…",
      stLoad: "Loading the local model (~57 MB, first question only)…",
      stAnswer: "Answering from the local model…",
      stKBdone: "Answered from the site knowledge base — no model needed.",
      stReady: "Ready.",
      stErr: "Model unavailable — answered from the knowledge base.",
      more: "More",
      less: "Less",
      min: "Minimize",
      unmin: "Expand",
      retry: "Retry",
      refine: "Ask differently",
      errTitle: "No answer this time.",
      errNext: "Next step: retry, or browse the Courses page.",
      confirmTitle: "Enroll at K2Labs",
      confirmDetail:
        "Track A — AI Business Toolkit (2 weeks) or Track B — AI-Native Software Engineering (4 weeks). The form asks for your details and track choice.",
      confirmPrimary: "Open enrollment form ↗",
      confirmSecondary: "Course details",
      fallbackTa: null,
    };

const ENROLL_RE = /(enrol|enroll|join|apply|application|form|signup|sign up|பதிவு|சேர)/i;

// ---------- knowledge base (lazy, IndexedDB-cached via K2Cache) ----------
let KB = null;
const KB_URL = `${BASE}/data/kb.json?v=2`;
async function loadKB() {
  if (KB) return KB;
  const all = window.K2Cache
    ? await window.K2Cache.fetchJson(KB_URL)
    : await (await fetch(KB_URL)).json();
  KB = { en: all.en, ta: all.ta };
  return KB;
}

// ---------- message rendering ----------
function setStatus(text) {
  statusEl.textContent = text;
}

function scrollBottom() {
  log.scrollTop = log.scrollHeight;
}

// Answer-first: show the opening chunk, offer "More" for the rest.
function addAssistantMessage(text, query) {
  const el = document.createElement("div");
  el.className = "chat-msg assistant";

  const sentences = text.match(/[^.!?।]+[.!?।]*\s*/g) || [text];
  const leadCount = Math.min(2, sentences.length);
  const lead = sentences.slice(0, leadCount).join("").trim();
  const rest = sentences.slice(leadCount).join("").trim();

  const p = document.createElement("p");
  p.textContent = lead;
  el.appendChild(p);

  if (rest) {
    const more = document.createElement("p");
    more.className = "chat-more-body";
    more.hidden = true;
    more.textContent = rest;
    el.appendChild(more);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chat-action chat-more-btn";
    btn.setAttribute("aria-expanded", "false");
    btn.textContent = L.more;
    btn.addEventListener("click", () => {
      const open = more.hidden;
      more.hidden = !open;
      btn.textContent = open ? L.less : L.more;
      btn.setAttribute("aria-expanded", String(open));
      scrollBottom();
    });
    el.appendChild(btn);
  }

  // Refine / Retry actions next to the result.
  if (query) {
    const actions = document.createElement("div");
    actions.className = "chat-actions";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "chat-action";
    retry.textContent = `↻ ${L.retry}`;
    retry.addEventListener("click", () => ask(query));

    const refine = document.createElement("button");
    refine.type = "button";
    refine.className = "chat-action";
    refine.textContent = `✎ ${L.refine}`;
    refine.addEventListener("click", () => {
      input.value = query;
      input.focus();
      input.select();
    });

    actions.append(retry, refine);
    el.appendChild(actions);
  }

  log.appendChild(el);
  scrollBottom();
  return el;
}

function addMessage(role, text) {
  const el = document.createElement("div");
  el.className = `chat-msg ${role}`;
  el.textContent = text;
  log.appendChild(el);
  scrollBottom();
  return el;
}

// Confirmation card before the (semi-)irreversible enrollment jump:
// exact details echoed, named primary button (not "OK"), < 400pt tall.
function addEnrollCard() {
  const card = document.createElement("div");
  card.className = "chat-confirm";
  card.setAttribute("role", "group");
  card.setAttribute("aria-label", L.confirmTitle);

  const title = document.createElement("p");
  title.className = "chat-confirm-title";
  title.textContent = L.confirmTitle;

  const detail = document.createElement("p");
  detail.className = "chat-confirm-detail";
  detail.textContent = L.confirmDetail;

  const actions = document.createElement("div");
  actions.className = "chat-confirm-actions";

  const primary = document.createElement("a");
  primary.className = "chat-confirm-primary";
  primary.href = ENROLL_URL;
  primary.target = "_blank";
  primary.rel = "noopener";
  primary.textContent = L.confirmPrimary;

  const secondary = document.createElement("a");
  secondary.className = "chat-confirm-secondary";
  secondary.href = `${BASE}/enroll/`;
  secondary.textContent = L.confirmSecondary;

  actions.append(primary, secondary);
  card.append(title, detail, actions);
  log.appendChild(card);
  scrollBottom();
}

function addErrorCard(message, query) {
  const el = document.createElement("div");
  el.className = "chat-msg system chat-error";
  const t = document.createElement("p");
  t.textContent = message;
  const next = document.createElement("p");
  next.className = "chat-error-next";
  next.textContent = L.errNext;
  el.append(t, next);
  if (query) {
    const actions = document.createElement("div");
    actions.className = "chat-actions";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "chat-action";
    retry.textContent = `↻ ${L.retry}`;
    retry.addEventListener("click", () => ask(query));
    actions.appendChild(retry);
    el.appendChild(actions);
  }
  log.appendChild(el);
  scrollBottom();
}

// ---------- retrieval + model ----------
function retrieve(query, kb) {
  const q = query.toLowerCase();
  const scored = kb.map((entry) => ({
    entry,
    score: entry.tags.reduce((n, tag) => n + (q.includes(tag.toLowerCase()) ? 1 : 0), 0),
  }));
  const top = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 1);
  const chosen = top.length ? top.map((s) => s.entry) : kb.slice(0, 1);
  return chosen.map((e) => e.text).join(" ");
}

function directAnswer(query, kb) {
  const q = query.toLowerCase();
  const best = kb
    .map((entry) => ({
      entry,
      score: entry.tags.reduce((n, tag) => n + (q.includes(tag.toLowerCase()) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score)[0];
  return best && best.score > 0 ? best.entry.text : null;
}

const MODEL_ID = "Xenova/LaMini-Flan-T5-77M";
let generator = null;
let loading = null;

async function getModel() {
  if (generator) return generator;
  if (loading) return loading;
  loading = (async () => {
    setStatus(L.stLoad);
    const { pipeline } = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js");
    generator = await pipeline("text2text-generation", MODEL_ID, { dtype: "q4f16" });
    return generator;
  })();
  return loading;
}

// ---------- main ask flow ----------
let busy = false;

async function answer(query) {
  await loadKB();
  // 1) Answer-first, no model: site knowledge base serves core facts.
  setStatus(L.stKB);
  const direct = directAnswer(query, locale === "ta" ? KB.ta : KB.en);
  if (direct) {
    setStatus(L.stKBdone);
    return direct;
  }

  if (locale === "ta") {
    const context = retrieve(query, KB.ta);
    if (context) {
      setStatus(L.stKBdone);
      return context;
    }
    setStatus(L.stKBdone);
    return L.fallbackTa || "Could not find that in the Tamil knowledge base. Try English — the local model answers in English.";
  }

  // 2) Open question: local model with KB context, KB as fallback.
  try {
    setStatus(L.stLoad);
    const model = await getModel();
    setStatus(L.stAnswer);
    const context = retrieve(query, KB.en);
    const prompt = `You are the K2Labs website assistant. Answer from the context only, concisely. Context: ${context} Question: ${query} Answer:`;
    const out = await model(prompt, { max_new_tokens: 120 });
    const text = out?.[0]?.generated_text?.trim();
    if (text) {
      setStatus(L.stReady);
      return text;
    }
  } catch (err) {
    console.error(err);
    setStatus(L.stErr);
  }
  const fallback = directAnswer(query, KB.en);
  setStatus(L.stKBdone);
  return (
    fallback ||
    "I couldn't find that in the K2Labs site knowledge base. Try asking about the labs, tracks, enrollment, vision, or ethics."
  );
}

async function ask(query) {
  if (!query || busy) return;
  busy = true;
  addMessage("user", query);
  input.value = "";
  send.disabled = true;
  try {
    const reply = await answer(query);
    addAssistantMessage(reply, query);
    if (ENROLL_RE.test(query)) addEnrollCard();
  } catch (err) {
    console.error(err);
    addErrorCard(L.errTitle, query);
    setStatus(L.stErr);
  } finally {
    busy = false;
    send.disabled = false;
    input.focus();
  }
}

// Minimize: collapse the panel to its head bar (title + expand button)
// so the answer log can be glanced past without closing the chat.
const minBtn = panel.querySelector(".chat-min");
const setChatMin = (min, focus) => {
  panel.classList.toggle("min", min);
  if (minBtn) {
    minBtn.textContent = min ? "▴" : "–";
    minBtn.setAttribute("aria-expanded", String(!min));
    minBtn.title = min ? L.unmin : L.min;
  }
  if (focus && !min) input.focus();
};
minBtn?.addEventListener("click", () => setChatMin(!panel.classList.contains("min"), true));
if (minBtn) minBtn.title = L.min;

// Open/close: the tour toolbar's 💬 button dispatches k2-chat-toggle;
// a legacy .chat-toggle bubble still works when present.
const setChatOpen = (open) => {
  panel.hidden = !open;
  if (open && panel.classList.contains("min")) setChatMin(false);
  toggle?.setAttribute("aria-expanded", String(open));
  document.querySelector(".tour-chat")?.setAttribute("aria-expanded", String(open));
  if (open) {
    input.focus();
    if (!log.children.length) {
      addMessage("system", L.hello);
    }
  }
};

// Playbar 💬 cycle: closed → open · minimized bar → expand · open → hide.
const chatCycle = () => {
  if (panel.hidden) setChatOpen(true);
  else if (panel.classList.contains("min")) setChatMin(false, true);
  else setChatOpen(false);
};
document.addEventListener("k2-chat-toggle", chatCycle);
toggle?.addEventListener("click", chatCycle);
// chat.js is a module (deferred graph): a click in the sub-second window
// before this listener exists would be lost — flush it.
window.__k2Chat = true;
if (window.__k2ChatQ) { window.__k2ChatQ = 0; chatCycle(); }

form.addEventListener("submit", (event) => {
  event.preventDefault();
  ask(input.value.trim());
});