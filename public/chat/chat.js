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

// ---------- knowledge bases (unchanged content, EN + TA) ----------
const KB_EN = [
  { tags: ["about", "what", "k2labs", "mission", "research", "community"], text: "K2Labs is a research-first community lab. It upskills Tier-3 communities in AI and software and builds practical digital tools by and for those communities." },
  { tags: ["where", "tier", "town", "location", "community", "kadayam", "tenkasi"], text: "K2Labs works in small towns and Tier-3 regions where technology access is limited — the training centre runs in Kadayam, Tenkasi — building locally grounded tools." },
  { tags: ["track", "course", "business", "software", "enroll", "training"], text: "K2Labs offers Track A, the AI Business Toolkit, and Track B, AI-Native Software Engineering." },
  { tags: ["enroll", "form", "student", "join", "application"], text: "Students enroll through the K2Labs Google Form on the enroll page, which asks for student details and track interest." },
  { tags: ["lab", "labs", "run", "active", "two"], text: "K2Labs runs two active labs: the AI Systems Lab and the Medical Intelligence Lab." },
  { tags: ["ai systems", "systems lab", "lab", "ai"], text: "The AI Systems Lab builds robust, efficient AI systems under real-world constraints such as limited compute, intermittent connectivity, and minimal data labeling. It prioritizes safety, interpretability, and utility, and tests prototypes with partner communities." },
  { tags: ["medical", "health", "clinic", "medical intelligence"], text: "The Medical Intelligence Lab develops assistive tools for clinical workflows, patient triage, and decision support, with human-centered design, privacy, and safety, aimed at resource-constrained clinics." },
  { tags: ["vision", "future", "own", "technology"], text: "K2Labs' vision is a future where every community in Tier-3 India has the skills to build its own digital tools and owns the technology it relies on, through a grassroots innovation ecosystem." },
  { tags: ["philosophy", "ethics", "responsible", "action"], text: "K2Labs believes knowledge has value only when it improves human life: innovation begins with communities, grows through responsible research, and becomes ethical, affordable, accessible action." },
  { tags: ["ethics", "privacy", "safety", "accessibility", "bias", "transparent"], text: "K2Labs works with human-centered design, accessibility and inclusion, privacy and consent, transparency, safety first, and bias awareness." },
  { tags: ["experience", "narrative", "website", "animation", "audio"], text: "The K2Labs site uses a narrated, animated paper-stage experience for home, vision, and labs, with audio captions and interactive nodes." },
  { tags: ["contact", "reach", "email"], text: "You can use the contact page on the K2Labs website, or the enrollment form for student inquiries." },
  { tags: ["duration", "weeks", "sessions", "how long", "time"], text: "Track A runs two weeks — ten 90-minute sessions. Track B runs four weeks of 90-minute sessions for CS/IT graduates." },
];

const KB_TA = [
  { tags: ["பணி", "ஆய்வகம்", "k2labs", "சமூகம்", "அடுக்கு-3", "என்ன"], text: "K2Labs ஒரு ஆராய்ச்சி-முதல் சமூக ஆய்வகம். இது அடுக்கு-3 சமூகங்களுக்கு AI மற்றும் மென்பொருள் திறன்களை வழங்கி, அவர்களுக்காக நடைமுறை டிஜிட்டல் கருவிகளை உருவாக்குகிறது." },
  { tags: ["பாடம்", "பாடங்கள்", "டிராக்", "பதிவு", "மாணவர்", "பயிற்சி", "கோர்ஸ்"], text: "K2Labs இல் Track A — AI Business Toolkit மற்றும் Track B — AI-Native Software Engineering என இரண்டு பாடங்கள் உள்ளன. மாணவர்கள் பதிவு பக்கத்தில் உள்ள Google Form மூலம் சேரலாம்." },
  { tags: ["ஆய்வகங்கள்", "லேப்", "இரண்டு", "செயல்படும்"], text: "K2Labs இரண்டு செயல்படும் ஆய்வகங்களை நடத்துகிறது: AI Systems Lab மற்றும் Medical Intelligence Lab." },
  { tags: ["ஏஐ", "மெடிக்கல்", "ஆய்வகம்", "மருத்துவ"], text: "AI Systems Lab குறைந்த கணினி வளம், இடைவிடாத இணைப்பு போன்ற நிஜ உலகக் கட்டுப்பாடுகளில் செயல்படும் AI அமைப்புகளை உருவாக்குகிறது. Medical Intelligence Lab மருத்துவ பணிப்பாய்வு, நோயாளி வரிசைப்படுத்தல் மற்றும் முடிவெடுக்கும் ஆதரவுக்கான கருவிகளை உருவாக்குகிறது." },
  { tags: ["பார்வை", "எதிர்காலம்", "தொழில்நுட்பம்"], text: "K2Labs இன் பார்வை: அடுக்கு-3 இந்தியாவில் ஒவ்வொரு சமூகமும் தங்கள் சொந்த டிஜிட்டல் கருவிகளை உருவாக்கும் திறனைப் பெற்று, அவர்கள் சார்ந்திருக்கும் தொழில்நுட்பத்தை சொந்தமாக வைத்திருக்கும் எதிர்காலம்." },
  { tags: ["நெறிமுறை", "தனியுரிமை", "பாதுகாப்பு", "அணுகல்"], text: "K2Labs மனித-மைய வடிவமைப்பு, அணுகல் மற்றும் உள்ளடக்கம், தனியுரிமை மற்றும் ஒப்புதல், வெளிப்படைத்தன்மை, பாதுகாப்பு, மற்றும் பாரபட்ச விழிப்புணர்வு ஆகியவற்றை கடைபிடிக்கிறது." },
];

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
  // 1) Answer-first, no model: site knowledge base serves core facts.
  setStatus(L.stKB);
  const direct = directAnswer(query, locale === "ta" ? KB_TA : KB_EN);
  if (direct) {
    setStatus(L.stKBdone);
    return direct;
  }

  if (locale === "ta") {
    const context = retrieve(query, KB_TA);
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
    const context = retrieve(query, KB_EN);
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
  const fallback = directAnswer(query, KB_EN);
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

// Open/close: the tour toolbar's 💬 button dispatches k2-chat-toggle;
// a legacy .chat-toggle bubble still works when present.
const setChatOpen = (open) => {
  panel.hidden = !open;
  toggle?.setAttribute("aria-expanded", String(open));
  document.querySelector(".tour-chat")?.setAttribute("aria-expanded", String(open));
  if (open) {
    input.focus();
    if (!log.children.length) {
      addMessage("system", L.hello);
    }
  }
};

document.addEventListener("k2-chat-toggle", () => setChatOpen(panel.hidden));
toggle?.addEventListener("click", () => setChatOpen(panel.hidden));

form.addEventListener("submit", (event) => {
  event.preventDefault();
  ask(input.value.trim());
});