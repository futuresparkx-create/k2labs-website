/* K2Labs site tour — one narrative across the whole website.
 * The tour bar is docked on every page (Tour.astro). tour.json holds the
 * chapter script (beats = caption + highlight target + duration, per locale).
 * Silent narration mode (M1): beats advance on timers, captions live inside
 * the bar. Position persists in localStorage, so a beat that ends on the last
 * chapter beat navigates to the next page and resumes playing there.
 */
(function () {
  const bar = document.querySelector(".tour");
  if (!bar) return;

  const BASE = (bar.dataset.base || "").replace(/\/$/, "");
  const LOCALE = bar.dataset.locale === "ta" ? "ta" : "en";
  const STORE = "k2tour:v1";

  const capEl = bar.querySelector(".tour-caption");
  const playBtn = bar.querySelector(".tour-play");
  const prevBtn = bar.querySelector(".tour-prev");
  const nextBtn = bar.querySelector(".tour-next");
  const scrub = bar.querySelector(".tour-scrub");
  const countEl = bar.querySelector(".tour-count");
  const chapSel = bar.querySelector(".tour-chapter");
  const ccBtn = bar.querySelector(".tour-cc");
  const audioBtn = bar.querySelector(".tour-audio");
  const chatBtn = bar.querySelector(".tour-chat");
  const exitBtn = bar.querySelector(".tour-exit");

  let chapters = [];
  let flat = [];        // flattened beats: {ci, bi, beat, start}
  let cur = { ci: -1, bi: 0 };
  let playing = false;
  let captionsOn = true;
  let audioOn = false;
  let timer = null;

  // chapters whose stage the tour drives through the exp engine API
  const SCENES = ["home", "vision", "labs"];

  const syncExp = (withAudio) => {
    const exp = window.__k2Exp;
    if (!exp) return;
    if (!SCENES.includes(chapters[cur.ci]?.key)) { exp.pause(); return; }
    const i = Math.min(cur.bi, Math.max(0, exp.count - 1));
    if (withAudio && audioOn) exp.play(i);
    else { exp.pause(); exp.stageOnly(i); }
  };

  const save = () => {
    try { localStorage.setItem(STORE, JSON.stringify({ key: chapters[cur.ci]?.key, bi: cur.bi, playing, captions: captionsOn, audio: audioOn })); } catch (e) {}
  };
  const load = () => {
    try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { return null; }
  };

  /* which chapter is this page? */
  const pageKey = () => {
    let p = location.pathname;
    if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length) || "/";
    if (p.startsWith("/ta")) p = p.slice(3) || "/";
    if (!p.startsWith("/")) p = "/" + p;
    const hit = chapters.findIndex((c) => c.path === p || (c.path === "/" && p === ""));
    return hit;
  };

  const chapterUrl = (ci) => {
    const path = chapters[ci].path;
    let u = BASE + (LOCALE === "ta" ? "/ta" : "") + path;
    if (!u.endsWith("/")) u += "/";
    return u + "?tour=next"; // handoff marker: continue the tour on arrival
  };

  const flatIndexOf = (ci, bi) => {
    let n = 0;
    for (let c = 0; c < ci; c++) n += chapters[c].beats.length;
    return n + bi;
  };

  const setCaption = (text) => {
    capEl.textContent = text || "";
    capEl.classList.toggle("tour-empty", !text);
  };

  const spotlight = (sel) => {
    document.querySelectorAll(".tour-spot").forEach((n) => n.classList.remove("tour-spot"));
    if (!sel) return;
    let el = null;
    for (const s of sel.split(",")) {
      el = document.querySelector(s.trim());
      if (el) break;
    }
    if (el) {
      el.classList.add("tour-spot");
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const renderUI = () => {
    const g = flatIndexOf(cur.ci, cur.bi);
    if (scrub) { scrub.max = String(flat.length - 1); scrub.value = String(g); }
    if (countEl) countEl.textContent = `${g + 1} / ${flat.length}`;
    if (chapSel) chapSel.value = String(cur.ci);
    playBtn.textContent = playing ? "⏸ Pause" : "▶ Play tour";
    playBtn.setAttribute("aria-pressed", String(playing));
  };

  const stopTimer = () => { clearTimeout(timer); timer = null; };

  const runBeat = (ci, bi, autoplay) => {
    stopTimer();
    cur = { ci, bi };
    const beat = chapters[ci].beats[bi];
    setCaption(captionsOn ? beat[LOCALE] : "");
    spotlight(beat.target);
    renderUI();
    save();
    syncExp(playing);
    if (playing || autoplay) {
      timer = setTimeout(() => {
        if (bi + 1 < chapters[ci].beats.length) runBeat(ci, bi + 1, true);
        else if (ci + 1 < chapters.length) {
          // cross-page handoff: mark playing before we leave
          try { localStorage.setItem(STORE, JSON.stringify({ key: chapters[ci].key, bi: cur.bi, playing: true, captions: captionsOn, audio: audioOn })); } catch (e) {}
          location.href = chapterUrl(ci + 1);
        }
        else { playing = false; renderUI(); save(); setCaption("Tour complete — welcome aboard. ✦"); spotlight(null); }
      }, Math.max(2, beat.dur || 6) * 1000);
    }
  };

  const play = () => {
    playing = true;
    if (cur.ci < 0) cur = { ci: Math.max(0, pageKey()), bi: 0 };
    runBeat(cur.ci, cur.bi, true);
  };
  const pause = () => { playing = false; stopTimer(); if (window.__k2Exp) window.__k2Exp.pause(); renderUI(); save(); };

  playBtn?.addEventListener("click", () => (playing ? pause() : play()));
  prevBtn?.addEventListener("click", () => {
    if (cur.bi > 0) runBeat(cur.ci, cur.bi - 1, playing);
    else if (cur.ci > 0) {
      const pci = cur.ci - 1;
      if (chapterUrl(pci).split("?")[0] !== location.pathname) location.href = chapterUrl(pci);
      else runBeat(pci, chapters[pci].beats.length - 1, playing);
    }
  });
  nextBtn?.addEventListener("click", () => {
    if (cur.bi + 1 < chapters[cur.ci].beats.length) runBeat(cur.ci, cur.bi + 1, playing);
    else if (cur.ci + 1 < chapters.length) location.href = chapterUrl(cur.ci + 1);
  });
  chapSel?.addEventListener("change", (e) => {
    const ci = Number(e.target.value);
    if (chapterUrl(ci).split("?")[0] !== location.pathname) location.href = chapterUrl(ci);
    else runBeat(ci, 0, playing);
  });
  scrub?.addEventListener("input", (e) => {
    const g = Number(e.target.value);
    let ci = 0, n = g;
    while (ci + 1 < chapters.length && n >= chapters[ci].beats.length) { n -= chapters[ci].beats.length; ci++; }
    if (chapterUrl(ci).split("?")[0] !== location.pathname) location.href = chapterUrl(ci);
    else runBeat(ci, n, playing);
  });
  ccBtn?.addEventListener("click", () => {
    captionsOn = !captionsOn;
    ccBtn.setAttribute("aria-pressed", String(captionsOn));
    setCaption(captionsOn && cur.ci >= 0 ? chapters[cur.ci].beats[cur.bi][LOCALE] : "");
    save();
  });
  audioBtn?.addEventListener("click", () => {
    audioOn = !audioOn;
    audioBtn.setAttribute("aria-pressed", String(audioOn));
    audioBtn.textContent = audioOn ? "🔊" : "🔇";
    save();
    syncExp(playing);
  });
  chatBtn?.addEventListener("click", () => {
    document.dispatchEvent(new CustomEvent("k2-chat-toggle"));
  });
  // the exp engine may finish loading its config after us — re-sync then
  document.addEventListener("k2exp:ready", () => syncExp(playing));
  exitBtn?.addEventListener("click", () => {
    pause();
    try { localStorage.removeItem(STORE); } catch (e) {}
    document.body.classList.remove("has-tour");
    bar.remove();
    spotlight(null);
  });

  document.addEventListener("keydown", (e) => {
    if (e.target && e.target.closest && e.target.closest("button, a, input, textarea, select, [contenteditable]")) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); playBtn?.click(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); prevBtn?.click(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); nextBtn?.click(); }
  });

  const tourURL = `${BASE}/tour/tour.json?v=3`;
  const scriptP = window.K2Cache
    ? window.K2Cache.fetchJson(tourURL)
    : fetch(tourURL).then((r) => r.json());
  scriptP.then((cfg) => {
      chapters = cfg.chapters || [];
      flat = chapters.flatMap((c) => c.beats);
      if (!chapters.length) { bar.remove(); return; }
      chapSel.innerHTML = chapters
        .map((c, i) => `<option value="${i}">${String(i + 1).padStart(2, "0")} · ${c.name[LOCALE]}</option>`)
        .join("");
      document.body.classList.add("has-tour");
      cur = { ci: Math.max(0, pageKey()), bi: 0 };
      renderUI();

      const saved = load();
      const pg = Math.max(0, pageKey());
      const handoff = new URLSearchParams(location.search).get("tour") === "next";
      if (saved && typeof saved.captions === "boolean") {
        captionsOn = saved.captions;
        ccBtn?.setAttribute("aria-pressed", String(captionsOn));
      }
      if (saved && typeof saved.audio === "boolean") {
        audioOn = saved.audio;
        audioBtn?.setAttribute("aria-pressed", String(audioOn));
        if (audioBtn) audioBtn.textContent = audioOn ? "🔊" : "🔇";
      }
      if (handoff) {
        // arrived from another page's last beat: resume this chapter
        cur = { ci: pg, bi: 0 };
        playing = saved ? saved.playing !== false : true;
        if (playing) runBeat(pg, 0, true);
        else { renderUI(); setCaption(captionsOn ? chapters[pg].beats[0][LOCALE] : ""); }
      } else if (saved && typeof saved.bi === "number") {
        const ci = chapters.findIndex((c) => c.key === saved.key);
        if (ci === pg) {
          // same page: restore the exact beat and playing state
          cur = { ci, bi: Math.min(saved.bi, chapters[ci].beats.length - 1) };
          playing = saved.playing === true;
          renderUI();
          if (playing) runBeat(cur.ci, cur.bi, true);
          else setCaption(captionsOn ? chapters[cur.ci].beats[cur.bi][LOCALE] : "");
        } else {
          cur = { ci: pg, bi: 0 };
          renderUI();
        }
      } else {
        cur = { ci: pg, bi: 0 };
        renderUI();
      }
    })
    .catch(() => bar.remove());
})();