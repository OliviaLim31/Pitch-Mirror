/* ═══════════════════════════════════════════════════════════════
   Pitch Mirror · front-end
   One page, many "views". The URL hash (#/results/abc123) decides which view is drawn.
   ═══════════════════════════════════════════════════════════════ */

// ───────── tiny helpers ─────────
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const view = $("#view");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const fmt = (t) => { t = Math.max(0, Math.round(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
const FILLERS = new Set(["um", "uh", "umm", "uhm", "erm", "er", "ah", "hmm", "like", "so", "actually", "basically"]);
const isFiller = (w) => FILLERS.has(w.toLowerCase().replace(/[^a-z]/g, ""));
// file types the server can analyse (same list as VIDEO_EXT in media.py + AUDIO_EXT in server.py)
const OK_EXT = [".mp4", ".mov", ".m4v", ".webm", ".mkv", ".avi", ".wav", ".mp3", ".m4a", ".ogg", ".flac"];
// practice prompts for the record screen ("Pick a topic" list and the 🎲 Random button)
const TOPICS = [
  "Introduce yourself in 60 seconds",
  "Pitch your favourite app as if you built it",
  "Explain your project to a 10-year-old",
  "Open an event and welcome the audience",
  "Thank a sponsor on stage",
  "Convince the judges your idea matters",
  "Tell a story about a time you failed",
  "Describe a problem you want to solve",
  "Teach us one thing you know well",
  "Give a toast at a friend's celebration",
  "Persuade us to try your favourite hobby",
  "Announce a schedule change to the crowd",
];
// 首页 "Pick a topic" 的四张卡片
const FEATURED_PROMPTS = [
  { id: "intro", title: "60-Second Elevator Pitch", prompt: "Introduce yourself in 60 seconds", secs: 60 },
  { id: "app", title: "Pitch a Product You Love", prompt: "Pitch your favourite app as if you built it", secs: 90 },
  { id: "eli5", title: "Explain Like I'm 10", prompt: "Explain your project to a 10-year-old", secs: 60 },
  { id: "judges", title: "Convince the Judges", prompt: "Convince the judges your idea matters", secs: 120 },
];
const COLORS = { amber: "#f5b13d", rose: "#f2566b", sky: "#4f9dff", pink: "#e98ee6", violet: "#a78bfa" };
const TYPE_COLOR = {
  pace_fast: "amber", pace_slow: "amber", filler: "rose", long_pause: "rose", visual: "sky", low_energy: "sky",
  monotone: "violet", content: "pink", skipped_text: "pink", clarity: "pink",
};
const flawColor = (f) => COLORS[TYPE_COLOR[f.type] || "violet"];
const ICON = {
  up: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  chev: "›", trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  refresh: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',
  pencil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
};

async function api(path, opts = {}) {
  const res = await fetch(path, opts);
  if (!res.ok) {
    let msg = res.statusText;
    try { msg = (await res.json()).detail || msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
  return res.json();
}
const postJSON = (path, body) => api(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}

// A confirm box in the site's own style (instead of the browser's plain white confirm()).
// Gives back true when you press the main button; false on Cancel, Esc, or a click outside the box.
// `message` may contain HTML, so escape anything the user typed with esc() before passing it in.
function confirmDialog({ title, message, ok = "OK", danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "confirm";
    d.innerHTML = `<form method="dialog" class="stack">
      <p class="card-title">${esc(title)}</p>
      <p class="card-sub" style="margin:0;line-height:1.6">${message}</p>
      <div class="actions" style="justify-content:flex-end">
        <button class="btn" value="cancel">Cancel</button>
        <button class="btn ${danger ? "btn-danger" : "btn-primary"}" value="ok">${esc(ok)}</button>
      </div></form>`;
    document.body.append(d);
    d.addEventListener("click", (e) => {
      if (e.target !== d) return; // clicks on the buttons and text are handled by the form
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close("cancel");
    });
    d.addEventListener("close", () => { resolve(d.returnValue === "ok"); d.remove(); });
    d.showModal(); // focus lands on Cancel first, the safe choice
  });
}

function download(name, blob) {
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ───────── app state (lives as long as the tab is open) ─────────
const state = {
  file: null,          // a File chosen / recorded, waiting to be analysed
  sample: null,        // or the name of a sample in data/
  localUrl: null,      // object URL for the chosen file (used by the Analyzing view)
  autoRecord: false,
  retakeOf: null,      // {id, name} of the session you pressed Re-record on (set only during that visit)
  previous: null,      // the session the chosen file is a retake of, so its results can be compared
  recorded: false,     // true when the chosen file was recorded here (then the button says Re-record)
  topic: "",           // 录这段时选的题目（只有在这里录的才有），分析时一起存起来，Re-record 才能沿用
  sessions: new Map(), // cache of loaded sessions
  cleanup: [],         // functions to run when we leave a view (stop timers, cameras...)
  crumb: "",           // optional text a view shows next to the Back button, e.g. "Flaw 2 of 4"
};
const workspace = () => JSON.parse(localStorage.getItem("pm.workspace") || '{"name":"Example workspace","speaker":"Olivia"}');

// ═══════════════════ 🎓 Checkpoint 4: score-ring maths ═══════════════════
// A ring is an SVG circle whose outline is a dashed line exactly as long as the circle (C = 2πr).
// "stroke-dashoffset" slides that dash backwards. Offset 0 → full ring. Offset C → empty ring.
// Fill the ring `score` percent: slide the dash back by the part that should stay empty.
//    score is 0..100, C is the circumference. Example: score 68, C 100 → returns 32.
function ringOffset(score, C) {
  return C * (1 - clamp(score, 0, 100) / 100);
}

// ═══════════════════ 🎓 Checkpoint 5: Prev / Next flaw ═══════════════════
// i = current flaw index, dir = -1 (Prev) or +1 (Next), n = how many flaws exist.
// 🎓 TODO (Olivia): return the index of the neighbour flaw, but never go below 0 or above n - 1.
//    Example: neighborIndex(0, -1, 4) → 0   neighborIndex(1, +1, 4) → 2   neighborIndex(3, +1, 4) → 3
function neighborIndex(i, dir, n) {
  return clamp(i + dir, 0, n - 1);
}

function ring(score, { size = 92, stroke = 8, color = "url(#ringGrad)", track = "#2a2736", muted = false } = {}) {
  const r = (size - stroke) / 2, C = 2 * Math.PI * r;
  const col = muted ? "#6e6880" : color;
  return `<div class="ring ${size > 100 ? "lg" : ""}" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" aria-hidden="true">
      <defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c4a8ff"/><stop offset="1" stop-color="#7c4dff"/></linearGradient></defs>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${track}" stroke-width="${stroke}" fill="none"/>
      <circle class="arc" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${col}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
        stroke-dasharray="${C}" stroke-dashoffset="${C}" data-offset="${ringOffset(score, C)}"/>
    </svg><b>${Math.round(score)}</b></div>`;
}
// animate rings and bars from 0 after they are on screen
function animateIn(root = view) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$(".arc[data-offset]", root).forEach((c) => c.setAttribute("stroke-dashoffset", c.dataset.offset));
    $$(".bar > i[data-w]", root).forEach((b) => (b.style.width = b.dataset.w));
  }));
}

// ───────── audio waveform peaks (decoded in the browser with Web Audio) ─────────
const peakCache = new Map();
async function peaks(url, n) {
  const key = url + "|" + n;
  if (peakCache.has(key)) return peakCache.get(key);
  const p = (async () => {
    try {
      const buf = await (await fetch(url)).arrayBuffer();
      const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
      const audio = await ctx.decodeAudioData(buf);
      const data = audio.getChannelData(0), step = Math.floor(data.length / n) || 1, out = [];
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let j = i * step; j < (i + 1) * step && j < data.length; j += 16) s = Math.max(s, Math.abs(data[j]));
        out.push(s);
      }
      const max = Math.max(...out, 1e-6);
      return { bars: out.map((v) => clamp(Math.pow(v / max, 0.8), 0.06, 1)), duration: audio.duration };
    } catch {
      // could not decode (rare codec): fall back to a calm synthetic shape
      return { bars: Array.from({ length: n }, (_, i) => 0.35 + 0.45 * Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.11))), duration: 0 };
    }
  })();
  peakCache.set(key, p);
  return p;
}
const barsHTML = (bars, cls = "") => bars.map((v) => `<i class="${cls}" style="height:${Math.round(v * 100)}%"></i>`).join("");

// ═══════════════════ router ═══════════════════
const routes = {
  analyze: analyzeView, analyzing: analyzingView, results: resultsView, flaw: flawView,
  progress: progressView, sessions: sessionsView, evaluation: evaluationView,
};
const NAV_OF = { analyze: "analyze", analyzing: "analyze", results: "sessions", flaw: "sessions", progress: "sessions", sessions: "sessions", evaluation: "evaluation" };

function parseHash() {
  const [name, ...args] = (location.hash.replace(/^#\/?/, "") || "analyze").split("/");
  return { name: routes[name] ? name : "analyze", args };
}

// ───────── Back button: every page returns to the page you came from ─────────
// `trail` mirrors this tab's in-app history. When you opened a page directly (no trail yet),
// Back goes to the page's logical parent instead, e.g. a flaw → its results.
const PAGE_NAME = { analyze: "Home", analyzing: "Analysis", results: "Results", flaw: "Flaw", progress: "Progress", sessions: "Your takes", evaluation: "Evaluation" };
const trail = [];
let replacing = false;
function track() {
  const h = location.hash || "#/analyze";
  if (trail.at(-2) === h) trail.pop();                            // browser Back or our Back button
  else if (replacing && trail.length) trail[trail.length - 1] = h; // a redirect, e.g. Analysis → Results
  else if (trail.at(-1) !== h) trail.push(h);
  replacing = false;
}
function parentOf(name, args) {
  if (name === "flaw") return `#/results/${args[0]}`;
  if (name === "results" || name === "progress") return "#/sessions";
  return name === "analyze" ? null : "#/analyze";
}
function paintBack(name, args) {
  const prev = trail.length > 1 ? trail.at(-2) : parentOf(name, args);
  $("#back-row").hidden = !prev;
  if (!prev) return;
  const to = prev.replace(/^#\/?/, "").split("/")[0] || "analyze";
  const label = to === name ? "Back" : `Back to ${PAGE_NAME[to] || "previous page"}`;
  $("#back-btn").innerHTML = `<span class="arrow" aria-hidden="true">←</span>${label}`;
  $("#back-btn").onclick = () => (trail.length > 1 ? history.back() : go(prev));
  $("#back-crumb").textContent = state.crumb;
}

let renderSeq = 0;
async function render() {
  state.cleanup.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
  state.cleanup = [];
  state.crumb = "";
  const { name, args } = parseHash();
  const seq = ++renderSeq;
  $$(".nav a").forEach((a) => a.classList.toggle("active", a.dataset.nav === NAV_OF[name]));
  const draw = async () => {
    paintBack(name, args); // show Back right away, even while the page is still loading
    try { await routes[name](...args); }
    catch (e) { if (seq === renderSeq) view.innerHTML = errorCard(e.message); }
    if (seq !== renderSeq) return; // you already moved on (e.g. left a running analysis): don't touch the new page
    paintBack(name, args); // again, now with the page's crumb
    animateIn();
  };
  // smooth cross-fade between pages when the browser supports View Transitions
  if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const t = document.startViewTransition(draw);
    t.ready.catch(() => { /* fade skipped (e.g. you clicked again quickly): the page still updates */ });
    t.finished.finally(() => view.focus({ preventScroll: true }));
  } else {
    await draw();
    view.focus({ preventScroll: true });
  }
  window.scrollTo({ top: 0 });
}
// replace: swap the current history entry instead of adding one (used for redirects, so Back skips them)
const go = (hash, { replace = false } = {}) => {
  if (location.hash === hash) return render();
  if (replace) { replacing = true; location.replace(hash); } else location.hash = hash;
};
const errorCard = (msg) => `<div class="card empty" data-anim><p class="card-title" style="justify-content:center">Something went wrong</p>
  <p class="card-sub">${esc(msg)}</p><p><a class="btn" href="#/analyze" style="margin-top:16px">Back to Home</a></p></div>`;

async function getSession(sid, fresh = false) {
  if (!fresh && state.sessions.has(sid)) return state.sessions.get(sid);
  const s = await api(`/api/sessions/${sid}`);
  state.sessions.set(sid, s);
  return s;
}

// ───────── 首页那条会跳动的声波 ─────────
// 这是动画，不是麦克风的声音（首页还没有打开麦克风）。每条线各自上下跳，整体再跟着"说话、换气"的节奏起伏。
// 想调整的话，改下面 WAVE 的数字就好。回传一个函数，离开首页时用来停掉动画。
const WAVE = {
  gap: 5.6,      // 线与线的距离（px），越小越密
  speed: 1,      // 跳动的速度，1 = 正常
  line: 0.64,    // 白光的位置，0 = 最左，1 = 最右
  lineSize: 0.5, // 白光的高度，1 = 跟整块声波一样高
  top: 0.42,     // 声波中心的高低，越小越靠近上面的 See an example
  maxTop: 170,   // 屏幕很高时，中心最多离上面这么远（px），声波才不会掉得太下面
};
function liveWave(cv) {
  const ctx = cv.getContext("2d");
  // 先画好一条"发光的线"，之后每条线只是把它拉高或压低，这样每秒画 60 次也不会卡
  const glowLine = (core, glow) => {
    const c = Object.assign(document.createElement("canvas"), { width: 48, height: 256 }), x = c.getContext("2d");
    const across = x.createLinearGradient(0, 0, 48, 0);
    [[0, 0], [0.3, 0.05], [0.44, 0.22], [0.5, 0.4], [0.56, 0.22], [0.7, 0.05], [1, 0]].forEach(([p, a]) => across.addColorStop(p, `rgba(${glow},${a})`));
    x.fillStyle = across; x.fillRect(0, 0, 48, 256);
    x.fillStyle = `rgb(${core})`; x.fillRect(22, 0, 4, 256);
    const fade = x.createLinearGradient(0, 0, 0, 256);
    [[0, 0], [0.5, 1], [1, 0]].forEach(([p, a]) => fade.addColorStop(p, `rgba(0,0,0,${a})`));
    x.globalCompositeOperation = "destination-in"; x.fillStyle = fade; x.fillRect(0, 0, 48, 256);
    return c;
  };
  const violet = glowLine("150,118,255", "112,66,255"), pale = glowLine("236,226,255", "176,140,255"), white = glowLine("255,255,255", "206,184,255");

  let W = 0, H = 0, mid = 0, bars = [], raf = 0, seen = true, last = 0, time = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const size = () => {
    const box = cv.parentElement, dpr = Math.min(2, devicePixelRatio || 1);
    W = box.clientWidth; H = box.clientHeight;
    mid = Math.min(H * WAVE.top, WAVE.maxTop);
    box.style.setProperty("--mid", `${mid}px`); // 背景的光跟着声波的中心走
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.max(40, Math.round(W / WAVE.gap));
    bars = Array.from({ length: n }, (_, i) => bars[i] || { v: 0.3, rate: 2.2 + Math.random() * 3.4, seed: Math.random() * 99 });
  };
  const draw = (dt) => {
    time += dt * WAVE.speed;
    const t = time, n = bars.length, lx = W * WAVE.line;
    // 说话的节奏：一阵大声、一阵小声，偶尔换气
    const talk = 0.74 + 0.22 * Math.sin(t * 1.9) * Math.sin(t * 0.73 + 1) + 0.12 * Math.sin(t * 5.3);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    bars.forEach((b, i) => {
      const u = (i + 0.5) / n, x = u * W;
      const edge = Math.pow(Math.sin(Math.PI * u), 0.7);                                      // 两端慢慢变小
      const shape = 0.22 + 0.78 * Math.abs(Math.sin(i * 0.21 + 0.5 - t * 0.5) * Math.cos(i * 0.057 + 1.1 + t * 0.23)); // 一团一团的形状，慢慢移动
      const jump = 0.5 + 0.5 * Math.sin(t * b.rate * 2 + b.seed) * Math.sin(t * b.rate * 0.9 + b.seed * 2); // 每条线自己跳
      const target = edge * shape * talk * (0.45 + 0.85 * jump);
      b.v += (target - b.v) * Math.min(1, dt * (target > b.v ? 22 : 9));                      // 上去快、下来慢，像真的音量表
      const h = Math.max(3, (mid - 30) * 1.05 * Math.tanh(b.v * 1.2)), near = Math.exp(-(((x - lx) / 62) ** 2));
      ctx.globalAlpha = (0.4 + 0.6 * edge) * (1 - 0.5 * near);
      ctx.drawImage(violet, x - 10, mid - h, 20, h * 2);
      if (near > 0.03) { ctx.globalAlpha = near * 0.75; ctx.drawImage(pale, x - 10, mid - h, 20, h * 2); }
    });
    // 那一道白光
    const lh = mid * 1.1 * WAVE.lineSize * (0.94 + 0.06 * Math.sin(t * 2.4));
    ctx.globalAlpha = 0.55; ctx.drawImage(white, lx - 34, mid - lh, 68, lh * 2);
    ctx.globalAlpha = 1; ctx.drawImage(white, lx - 9, mid - lh, 18, lh * 2);
    ctx.globalAlpha = 1;
  };
  const loop = (now) => {
    raf = 0;
    if (!cv.isConnected) return stop(); // 已经换到录音画面
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    draw(dt);
    if (seen && !still.matches) raf = requestAnimationFrame(loop);
  };
  const play = () => { if (!raf && seen && !still.matches) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  // 系统开了"减少动态效果"：只画一张静止的声波
  const settle = () => { for (let i = 0; i < 40; i++) draw(0.05); };
  const onMotion = () => (still.matches ? settle() : play());
  const ro = new ResizeObserver(() => { size(); if (still.matches) settle(); else draw(0); });
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); }); // 滚到下面看不见时就暂停，省电
  function stop() { cancelAnimationFrame(raf); raf = 0; seen = false; ro.disconnect(); io.disconnect(); still.removeEventListener("change", onMotion); }
  size(); settle();
  ro.observe(cv.parentElement); io.observe(cv); still.addEventListener("change", onMotion);
  play();
  return stop;
}

// ═══════════════════ 1 · Home, record and upload ═══════════════════
// 同一个页面有两种样子：
//   home   = 一进来看到的首页，往下滚一段只讲一件事：开始 → 选题目 → 上传 → 看示例 → 怎么评分
//   studio = 准备录音 / 录音中 / 文件已选好，内容放在一张卡片里
async function analyzeView() {
  if (!state.autoRecord) state.retakeOf = null; // 只有从结果页按 Re-record 进来的这一趟才算"重录"
  const samples = await api("/api/samples").catch(() => []);
  view.innerHTML = `<section id="dropzone"></section>`;

  const dz = $("#dropzone");
  const showAs = (mode) => {
    document.body.classList.toggle("is-home", mode === "home"); // 首页的顶栏更简单，见 styles.css
    dz.className = mode === "home" ? "home" : "studio card";
    window.scrollTo({ top: 0 }); // 首页很长：换到录音画面时要回到最上面
  };
  state.cleanup.push(() => document.body.classList.remove("is-home"));
  let countdown = 3; /*倒数3秒*/
  // 讲什么题目：free = Freestyle、pick = 从清单选、dice = 随机、own = 自己打
  // 重录时沿用上一次的题目（清单里有的就选中它，没有就放进 My own）；上一次没有题目才用 Freestyle
  const lastTopic = (state.retakeOf && state.retakeOf.topic) || "", listed = TOPICS.includes(lastTopic);
  let topicMode = !state.retakeOf ? "pick" : !lastTopic ? "free" : listed ? "pick" : "own";
  let pickTopic = listed ? lastTopic : TOPICS[0], diceTopic = "", ownText = listed ? "" : lastTopic;
  const currentTopic = () => ({ pick: pickTopic, dice: diceTopic, own: ownText.trim() }[topicMode] || "");
  let previewStream = null; // 预览时打开的摄像头画面
  const stopPreview = () => { if (previewStream) { previewStream.getTracks().forEach((t) => t.stop()); previewStream = null; } };

  // 示例文件的按钮文字：bad_1.mp4 → "Rough take 1"，good_2.mp4 → "Strong take 2"，其他就用文件名
  const sampleLabel = (n) => n.replace(/\.[^.]+$/, "").replace(/^bad_?/, "Rough take ").replace(/^good_?/, "Strong take ");
  // 题目卡片上的小声波：时间越长，线条越多
  const miniWave = (secs, k) => Array.from({ length: secs / 3 }, (_, i) =>
    `<i style="height:${Math.round(12 + 88 * Math.abs(Math.sin(i * 0.52 + k * 1.7) * Math.cos(i * 0.17 + k)))}%"></i>`).join("");

  const drawEmpty = () => {
    showAs("home");
    dz.innerHTML = `
      <div class="home-hero">
        <h1 data-anim>Practice your delivery.<br>See <em>which second</em> loses the room.</h1>
        <p class="home-sub" data-anim="2">Talk for a minute. Fix one thing.</p>
        <div class="home-actions" data-anim="3">
          <button class="home-cta" data-record="pick" type="button"><span class="rec-dot" aria-hidden="true"></span>Start recording</button>
          <button class="home-link" data-scroll="#upload" type="button">Upload a file ${ICON.chev}</button>
        </div>
        <button class="home-link quiet" data-scroll="#example" type="button" data-anim="3">See an example</button>
        <div class="home-wave" data-anim="4"><canvas id="home-wave" aria-hidden="true"></canvas></div>
        <button class="home-more" data-scroll="#topics" type="button">Not sure what to say? <span aria-hidden="true">↓</span></button>
      </div>

      <section class="band" id="topics" tabindex="-1">
        <div class="band-head"><h2>Pick a topic and start talking.</h2><p>No script needed. The camera opens first, so you can get ready.</p></div>
        <div class="topics">
          ${FEATURED_PROMPTS.map((p, k) => `<button class="topic" type="button" data-topic="${esc(p.prompt)}">
            <span class="topic-time"><b>${p.secs}</b> seconds</span>
            <span class="topic-wave" aria-hidden="true">${miniWave(p.secs, k)}</span>
            <span class="topic-title">${esc(p.title)}</span>
            <span class="topic-say">${esc(p.prompt)}</span></button>`).join("")}
        </div>
        <div class="band-foot"><button class="home-link" data-record="dice" type="button">Surprise me ${ICON.chev}</button><button class="home-link" data-record="own" type="button">Use my own topic ${ICON.chev}</button></div>
      </section>

      <section class="band band-lit" id="upload" tabindex="-1">
        <div class="band-head"><h2>Already have a recording?</h2><p>Drop it here and find the second that needs work.</p></div>
        <div class="drop">
          <span class="drop-icon" aria-hidden="true">${ICON.up}</span>
          <p class="drop-title">Drop a video or audio file</p>
          <button class="home-cta" id="browse-btn" type="button">Choose a file</button>
          <p class="drop-hint">MP4, MOV, WebM, MP3 or WAV, up to 10 minutes</p>
        </div>
      </section>

      <section class="band" id="example" tabindex="-1">
        <div class="example">
          <div class="band-head"><h2>See what you get back.</h2><p>Every note points to an exact second, says why it matters, and tells you what to do instead.</p>
            ${samples.length ? `<p class="example-open">Open a sample talk</p>
            <div class="example-list">${samples.map((s) => `<button class="chip" type="button" data-sample="${esc(s)}">${esc(sampleLabel(s))}</button>`).join("")}</div>` : ""}</div>
          <figure class="example-card" aria-label="Illustration of a result">
            <figcaption>Illustration</figcaption>
            <p class="example-say">“<u>Um</u>, <u>so</u>, have you ever, <u>like</u>, frozen in front of an audience?”</p>
            <span class="topic-wave" aria-hidden="true">${miniWave(150, 2)}</span>
            <p class="example-flaw">Too many filler words</p>
            <p class="example-fix">Swap each “um” for a silent pause. Silence sounds confident.</p>
          </figure>
        </div>
      </section>

      <section class="band" id="scoring" tabindex="-1">
        <div class="band-head"><h2>A score you can trust.</h2></div>
        <dl class="trust">
          <div><dt>Same take, same score</dt><dd>The score comes from measurements, not from an AI opinion.</dd></div>
          <div><dt>Every word is timed</dt><dd>You can jump to the exact word where a problem starts.</dd></div>
          <div><dt>Compared with your own voice</dt><dd>Pitch and loudness are measured against how you normally sound.</dd></div>
        </dl>
        <div class="band-foot"><button class="home-cta" data-record="pick" type="button"><span class="rec-dot" aria-hidden="true"></span>Start recording</button></div>
      </section>`;
    $$("[data-record]", dz).forEach((b) => (b.onclick = () => { if (b.dataset.record === "dice") rollTopic(); drawRecordSetup({ mode: b.dataset.record }); }));
    $$("[data-topic]", dz).forEach((b) => (b.onclick = () => drawRecordSetup({ mode: "pick", topic: b.dataset.topic })));
    $$("[data-scroll]", dz).forEach((b) => (b.onclick = () => {
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const to = $(b.dataset.scroll);
      to.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
      to.focus({ preventScroll: true });
    }));
    $$("[data-sample]", dz).forEach((b) => (b.onclick = () => openSample(b.dataset.sample)));
    $("#browse-btn").onclick = () => $("#file-input").click();
    state.cleanup.push(liveWave($("#home-wave")));
  };
  // 示例分析过就直接打开那次的结果；还没有就先分析一次
  async function openSample(name) {
    const list = await api("/api/sessions").catch(() => []);
    const done = list.find((s) => s.file === name);
    if (done) return go(`#/results/${done.id}`);
    choose(null, name);
    runAnalyze();
  }

  // 准备间 + Google Meet 式摄像头预览：先看到自己，选好倒数秒数，再开始录
  async function drawRecordSetup(initial = {}) {
    if (initial.mode) topicMode = initial.mode;
    if (initial.topic) pickTopic = initial.topic;
    if (initial.own) ownText = initial.own;
    if (topicMode === "dice" && !diceTopic) rollTopic();

    showAs("studio");
    dz.innerHTML = `<div class="rec-setup">
      <div class="rec-preview">
        <video id="preview" autoplay muted playsinline></video>
        <div class="rec-topic-cap" id="topic-cap" hidden></div>
        <span class="rec-hint" id="rec-hint">Starting camera…</span>
        <div class="rec-blocked" id="rec-blocked" role="alert" hidden></div>
        <div class="rec-count" id="rec-count" hidden></div>
      </div>
      <div class="rec-controls">
      <h2><span class="rec-dot"></span> Get ready to record </h2>
        <div class="rec-group">
          <p class="dz-sub">What will you talk about?</p>
          <div class="chips">
            ${[["free", "Freestyle"], ["pick", "Pick a topic"], ["dice", "🎲 Random"], ["own", "My own"]]
              .map(([k, label]) => `<button class="chip ${k === topicMode ? "active" : ""}" data-tm="${k}">${label}</button>`).join("")}
          </div>
          <div class="topic-area" id="topic-area"></div>
        </div>
        <div class="rec-group">
          <p class="dz-sub">Choose a countdown duration before recording:</p>
          <div class="chips">
            ${[3, 5, 10].map((s) => `<button class="chip ${s === countdown ? "active" : ""}" data-cd="${s}">${s}s</button>`).join("")}
          </div>
        </div>
        <div class="dz-actions">
          <button class="btn" id="cd-back">Back</button>
          <button class="btn btn-primary" id="cd-start" disabled><span class="spinner"></span>Starting camera…</button>
        </div>
      </div>
    </div>`;
    // 选秒数：只换高亮，不重画（重画会把摄像头关掉又重开）
    $$("[data-cd]", dz).forEach((b) => (b.onclick = () => {
      countdown = +b.dataset.cd;
      $$("[data-cd]", dz).forEach((x) => x.classList.toggle("active", x === b));
    }));
    // 选题目模式：同样只换高亮 + 重画题目那一小块，摄像头不受影响
    $$("[data-tm]", dz).forEach((b) => (b.onclick = () => {
      topicMode = b.dataset.tm;
      $$("[data-tm]", dz).forEach((x) => x.classList.toggle("active", x === b));
      if (topicMode === "dice" && !diceTopic) rollTopic();
      drawTopicArea();
      if (topicMode === "own") $("#topic-input").focus();
    }));
    drawTopicArea();
    // 按 Back 回首页 = 不重录了：忘掉"正在重录哪一次"，之后录的新片段才不会被叫成 "(retake)"、跟旧的那次连在一起
    $("#cd-back").onclick = () => { stopPreview(); state.retakeOf = null; drawEmpty(); };
    $("#cd-start").onclick = () => {
      if (!previewStream) return openCamera(); // 摄像头被挡住时这个按钮是 Try again
      if (topicMode === "own" && !currentTopic()) { // 选了 My own 却没打字：提醒一下，不要直接开录
        toast("Type your topic, or choose Freestyle");
        $("#topic-input").focus();
        return;
      }
      runCountdown();
    };
    openCamera();
  }

  // 打开摄像头，把实时画面放进预览框
  // 被挡住（或找不到摄像头）时留在这个画面，在预览框里说明怎么办，按钮变成 Try again
  // （以前会直接跳回首页，提示只闪 2 秒，选好的题目也没了）
  async function openCamera() {
    const btn = $("#cd-start", dz), blocked = $("#rec-blocked", dz);
    if (!btn) return;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>Starting camera…`;
    blocked.hidden = true;
    $("#rec-hint").hidden = false;
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true }); }
    catch (e) {
      if (!btn.isConnected) return; // 用户在授权弹窗期间离开了页面
      const missing = e && (e.name === "NotFoundError" || e.name === "OverconstrainedError");
      blocked.innerHTML = missing
        ? `<b>No camera or microphone found</b><span>Plug one in, then press Try again.</span>`
        : `<b>Camera or microphone is blocked</b><span>Allow both in your browser's address bar, then press Try again.</span>`;
      blocked.hidden = false;
      $("#rec-hint").hidden = true;
      btn.disabled = false;
      btn.textContent = "Try again";
      return;
    }
    const v = $("#preview", dz);
    if (!btn.isConnected || !v) { stream.getTracks().forEach((t) => t.stop()); return; } // 用户在授权弹窗期间离开了页面
    previewStream = stream;
    v.srcObject = previewStream;
    state.cleanup.push(stopPreview);
    // 摄像头真的开好了，才让 Record now 可以按（以前太早按会没反应）
    $("#rec-hint").textContent = "Camera preview · not recording yet";
    btn.disabled = false;
    btn.textContent = "Record now";
  }

  // 题目那一小块：依照模式显示 说明 / 下拉清单 / 随机卡片 / 输入框
  function drawTopicArea() {
    const area = $("#topic-area");
    if (topicMode === "free") area.innerHTML = `<p class="topic-hint">Talk about anything you like.</p>`;
    if (topicMode === "pick") {
      area.innerHTML = `<select class="topic-field" id="topic-select" aria-label="Topic">
        ${TOPICS.map((t) => `<option ${t === pickTopic ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>`;
      $("#topic-select").onchange = (e) => { pickTopic = e.target.value; showTopicCaption(); };
    }
    if (topicMode === "dice") {
      area.innerHTML = `<div class="topic-card"><span>${esc(diceTopic)}</span>
        <button class="btn btn-ghost" id="reroll" type="button">🎲 Roll again</button></div>`;
      $("#reroll").onclick = () => { rollTopic(); drawTopicArea(); };
    }
    if (topicMode === "own") {
      area.innerHTML = `<input class="topic-field" id="topic-input" maxlength="120" value="${esc(ownText)}"
        placeholder="e.g. Why our club needs new members" aria-label="Your topic">`;
      $("#topic-input").oninput = (e) => { ownText = e.target.value; showTopicCaption(); };
    }
    showTopicCaption();
  }
  // 随机抽一题，而且不会跟现在这题一样
  function rollTopic() {
    const others = TOPICS.filter((t) => t !== diceTopic);
    diceTopic = others[Math.floor(Math.random() * others.length)];
  }
  // 预览画面上方的提词卡：有题目才显示
  function showTopicCaption() {
    const cap = $("#topic-cap");
    if (!cap) return;
    cap.textContent = currentTopic();
    cap.hidden = !currentTopic();
  }

  // 在预览画面上数 3…2…1，数完用已经开着的摄像头开始录
  function runCountdown() {
    if (!previewStream) return;
    const stream = previewStream;
    const el = $("#rec-count");
    if ($("#cd-start")) $("#cd-start").disabled = true;
    let n = countdown;
    el.hidden = false; el.textContent = n;
    const tick = setInterval(() => {
      // 倒数时按了 Back（预览已关、画面已换）：停止倒数，不要再开始录（以前会突然跳到一个黑屏的录音画面）
      if (!el.isConnected || previewStream !== stream) { clearInterval(tick); return; }
      n--;
      if (n > 0) el.textContent = n;
      else { clearInterval(tick); startRecording(stream); }
    }, 1000);
    state.cleanup.push(() => clearInterval(tick));
  }
  const drawChosen = () => {
    const name = state.file ? state.file.name : state.sample;
    const url = state.file ? state.localUrl : null;
    showAs("studio");
    dz.innerHTML = `<div class="dz-file">
      ${url && state.file.type.startsWith("video") ? `<video class="dz-media" src="${url}" controls playsinline preload="metadata"></video>` : `<div class="dz-icon" style="margin:0">${ICON.check}</div>`}
      <div style="text-align:left">
        <div class="dz-name" id="dz-name"><p class="dz-title">${esc(name)}</p>${state.file ? `<button class="rename-btn" id="rename-btn" type="button" title="Rename" aria-label="Rename file">${ICON.pencil}</button>` : ""}</div>
        <p class="dz-sub" style="margin-bottom:12px">${state.file ? (state.file.size / 1048576).toFixed(1) + " MB · ready" : "sample recording · ready"}${state.previous ? ` · retake of “${esc(state.previous.name)}”` : ""}</p>
        ${url && state.file.type.startsWith("audio") ? `<audio class="dz-media" src="${url}" controls preload="metadata"></audio>` : ""}
        <div class="dz-file-actions">
          ${state.recorded ? `<button class="btn" id="retake-btn">Re-record</button>` : `<button class="btn" id="change-btn">Choose another</button>`}
          <button class="btn btn-primary" id="analyze-btn">Analyze your pitch →</button>
        </div></div></div>`;
    if (state.recorded) $("#retake-btn").onclick = confirmRetake;
    else $("#change-btn").onclick = () => { choose(null, null); };
    $("#analyze-btn").onclick = runAnalyze;
    if (state.file) $("#rename-btn").onclick = startRename; // 示例文件不能改名，只有你自己上传或录的才可以
    // 让回放的进度条知道影片多长；影片停在第 0.1 秒，缩图才不是一片黑
    const m = $(".dz-media", dz);
    if (m) fixDuration(m).then(() => { if (m.isConnected && m.tagName === "VIDEO" && m.currentTime === 0) m.currentTime = 0.1; });
    state.cleanup.push(() => m && m.pause()); // 离开页面时停止播放
  };
  // 改文件名：把标题换成输入框。Enter 保存，Esc 取消，点别处也会保存
  function startRename() {
    const f = state.file;
    const dot = f.name.lastIndexOf(".");
    const stem = dot > 0 ? f.name.slice(0, dot) : f.name; // 名字本体，例如 recording_2026-10-15
    const ext = dot > 0 ? f.name.slice(dot) : "";         // 副档名，例如 .webm（保持不变）
    $("#dz-name").innerHTML = `<input class="dz-rename" id="rename-input" value="${esc(stem)}" maxlength="80" aria-label="File name"><span class="dz-ext">${esc(ext)}</span>`;
    const input = $("#rename-input");
    input.focus();
    input.select();
    let finished = false;
    const finish = (save) => {
      if (finished) return; // Enter 之后输入框消失也会触发 blur，避免做两次
      finished = true;
      const clean = input.value.replace(/[\\/:*?"<>|]/g, "").trim();
      if (save && !clean) toast("The name can't be empty");
      else if (save && clean !== stem) {
        state.file = new File([f], clean + ext, { type: f.type, lastModified: f.lastModified });
        toast(`Renamed to “${clean + ext}”`);
      }
      drawChosen();
    };
    input.onkeydown = (e) => {
      if (e.key === "Enter") finish(true);
      if (e.key === "Escape") finish(false);
    };
    input.onblur = () => finish(true);
  }
  // previous = the session this file is a retake of (only the Re-record flow passes it; anything else clears it)
  // 录好的这段不满意：先问清楚，确定了才丢掉它、回到选倒数秒数的画面
  async function confirmRetake() {
    const m = $(".dz-media", dz);
    if (m) m.pause();
    const ok = await confirmDialog({
      title: "Are you sure you want to re-record?",
      message: "This recording will be discarded and you'll go back to the countdown screen.",
      ok: "Yes, re-record", danger: true,
    });
    if (!ok) return; // No / Esc / 点框外：留在原地，录好的那段还在
    if (state.localUrl) URL.revokeObjectURL(state.localUrl);
    state.file = null; state.localUrl = null; state.previous = null; state.recorded = false; state.topic = "";
    drawRecordSetup(); // state.retakeOf 还在，所以如果这是"重录"，新录的那段照样会和上一次连起来
  }

  // options: previous = the session this is a retake of; recorded = it was recorded here, not uploaded; topic = its topic
  function choose(file, sample, { previous = null, recorded = false, topic = "" } = {}) {
    // 拖进来的文件不经过选择窗口的过滤，所以在这里先检查类型，不要等上传完才被服务器拒绝
    if (file && !OK_EXT.some((ext) => file.name.toLowerCase().endsWith(ext))) {
      const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")) : "This file";
      toast(`${ext} can't be analysed. Please use a video or audio file (MP4, MOV, WebM, MP3, WAV…)`);
      dz.classList.add("dz-error");
      setTimeout(() => dz.classList.remove("dz-error"), 600);
      return;
    }
    if (state.localUrl) URL.revokeObjectURL(state.localUrl);
    state.file = file; state.sample = sample; state.previous = file ? previous : null; state.recorded = !!file && recorded;
    state.topic = state.recorded ? topic : ""; // 上传的文件没有题目
    state.localUrl = file ? URL.createObjectURL(file) : null;
    (file || sample) ? drawChosen() : drawEmpty();
  }
  state.file || state.sample ? drawChosen() : drawEmpty();

  // drag & drop
  ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("drag"); }));
  ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("drag"); }));
  dz.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) choose(f, null); });
  $("#file-input").onchange = (e) => { const f = e.target.files[0]; if (f) choose(f, null); e.target.value = ""; };

  // the Analyze button now sits next to the chosen file, so drawChosen() connects it to this each time
  async function runAnalyze() {
    const btn = $("#analyze-btn");
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${state.file ? "Uploading…" : "Starting…"}`;
    try {
      const body = { speaker: workspace().speaker, name: state.file ? state.file.name : state.sample,
                     previous: state.previous ? state.previous.id : null, topic: state.topic || null };
      if (state.file) {
        const fd = new FormData();
        fd.append("file", state.file, state.file.name);
        body.upload = (await api("/api/upload", { method: "POST", body: fd })).upload;
      } else body.sample = state.sample;
      const { job } = await postJSON("/api/analyze", body);
      go(`#/analyzing/${job}`);
    } catch (e) {
      toast(e.message);
      btn.disabled = false;
      btn.textContent = "Analyze your pitch →";
    }
  }

  // camera recording. `existing` = the camera already opened by the preview (so we don't ask twice)
  async function startRecording(existing) {
    let stream = existing instanceof MediaStream ? existing : null;
    if (!stream) {
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: true }); }
      catch { toast("Camera / microphone permission was blocked."); return; }
    }
    previewStream = null; // 预览把摄像头交给录制了，别再被 stopPreview 关掉
    const mime = ["video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
    const chunks = [];
    const t0 = Date.now();
    showAs("studio");
    dz.innerHTML = `<div class="rec-live"><video autoplay muted playsinline></video>
      ${currentTopic() ? `<p class="rec-topic">Topic · ${esc(currentTopic())}</p>` : ""}
      <div class="rec-timer"><span class="rec-dot live" style="display:inline-block;margin-right:6px"></span><span id="rec-t">0:00</span> / 10:00</div>
      <button class="btn btn-primary" id="stop-btn">Stop recording</button></div>`;
    $("video", dz).srcObject = stream;
    const tick = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      const el = $("#rec-t"); if (el) el.textContent = fmt(s);
      if (s >= 600) rec.stop();
    }, 250);
    const stopAll = () => { clearInterval(tick); stream.getTracks().forEach((t) => t.stop()); };
    state.cleanup.push(() => { if (rec.state !== "inactive") rec.stop(); stopAll(); });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stopAll();
      if (!document.body.contains(dz)) return;
      // 重录时直接取名 "上一次的名字 (retake)"，Sessions 列表里一眼认得出是同一份练习
      const prev = state.retakeOf;
      const base = prev ? prev.name.replace(/\.[^.]+$/, "").replace(/ \(retake\)$/, "") : "";
      // 文件名优先顺序：重录 → "上一次 (retake)"；有题目 → 用题目当名字；都没有 → recording_日期时间
      const topicName = currentTopic().replace(/[\\/:*?"<>|]/g, "").trim().slice(0, 60);
      const fname = prev ? `${base} (retake).webm`
        : topicName ? `${topicName}.webm`
        : `recording_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.webm`;
      const file = new File(chunks, fname, { type: "video/webm" });
      choose(file, null, { previous: prev, recorded: true, topic: currentTopic() });
      toast(prev ? "Retake ready. Press Analyze to compare it with your last take." : "Recording ready. Press Analyze.");
    };
    rec.start(500);
    $("#stop-btn").onclick = () => rec.stop();
  }
  if (state.autoRecord) { state.autoRecord = false; drawRecordSetup(); }
}

// ═══════════════════ 2 · Analyzing ═══════════════════
async function analyzingView(jobId) {
  let job = await api(`/api/jobs/${jobId}`);
  const url = state.localUrl || `/api/jobs/${jobId}/media`;
  const speaker = job.speaker || workspace().speaker;
  view.innerHTML = `
  <div class="page-head" data-anim>
    <div><p class="eyebrow">Session · ${esc(job.name || job.file)} · <span id="dur">–:–</span></p><h1 class="h1">Analyzing ${esc(speaker)}'s pitch</h1></div>
    <div><div class="big-pct mono"><span id="pct">0</span><small>%</small></div><p class="card-sub" id="eta" style="text-align:right">estimating…</p></div>
  </div>
  <div class="grid-3">
    ${lane("speech", "#a78bfa", "Speech", "Transcribing with word-level timestamps", "", 2)}
    ${lane("visual", "#4f9dff", "Visual", !job.is_video ? "Audio-only file · no frames"
      : job.gemini === "off" ? "Preview only · gaze &amp; gesture need Gemini" : "1 frame per second · gaze &amp; gesture", "sky", 3)}
    ${lane("content", "#e98ee6", "Content", "Hook, structure &amp; clarity notes", "pink", 4)}
  </div>
  <div class="card live-tl" data-anim="5"><span class="label">LIVE TIMELINE</span>
    <div class="mini-wave" id="mini"><div class="playhead" id="ph" style="left:0"></div></div>
    <span class="time" id="tl-time" style="text-align:right">0:00 / –:–</span></div>`;

  function lane(id, color, title, sub, barCls, anim) {
    return `<article class="card" data-anim="${anim}">
      <div class="lane-head"><p class="card-title"><i class="dot" style="background:${color}"></i>${title}</p><span class="lane-pct" id="${id}-pct">0%</span></div>
      <p class="card-sub">${sub}</p>
      <div class="inset lane-body" id="${id}-body"></div>
      <div class="bar ${barCls}"><i id="${id}-bar"></i></div>
      <div class="metrics" id="${id}-m"></div></article>`;
  }

  // alive = this page still owns the job. It turns false when the job fails, when we jump to Results,
  // or when you leave with Back / the nav (then a toast says where the analysis will be).
  let alive = true;
  state.cleanup.push(() => {
    if (!alive) return;
    alive = false;
    toast(job.status === "done" ? "Analysis finished · open it from Your takes" : "Analysis keeps running · it will appear in Your takes when done");
  });
  // The page is on screen now: fill it in without making the router wait, so the page
  // (and its Back button) appears at once instead of only when the analysis ends.
  live();

  async function live() {
    // speech lane: the real waveform of the recording
    const pk = await peaks(url, 64);
    const full = await peaks(url, 150);
    if (!alive) return; // you left while the waveform was loading
    const dur = pk.duration || 0;
    $("#dur").textContent = dur ? fmt(dur) : "audio";
    $("#speech-body").innerHTML = `<div class="wave">${pk.bars.map((v, i) => `<i style="height:${Math.round(v * 100)}%;animation-delay:${(i % 9) * 0.08}s"></i>`).join("")}</div>`;
    $("#mini").insertAdjacentHTML("afterbegin", barsHTML(full.bars));

    // visual lane: 4 real frames grabbed from the video
    // 纯音频文件没有画面：框里直接写明，不再放 4 个空的人像框（以前看起来像是坏掉、一直在等）
    const vb = $("#visual-body");
    vb.innerHTML = !job.is_video ? `<p class="lane-note">No video in this file<br>Visual score skipped</p>`
      : `<div class="frames">${[0, 1, 2, 3].map((i) => `<div class="frame" id="fr${i}"></div>`).join("")}</div>`;
    if (job.is_video) grabFrames(url, 4).then((imgs) => imgs.forEach((src, i) => { const f = $(`#fr${i}`); if (f && src) f.innerHTML = `<img alt="" src="${src}">`; }));

    // content lane: placeholder lines while we wait (the notes themselves come from Gemini)
    // 没有 Gemini key 时这一栏不会做：写明原因，不要留一个空框（以前是空的，看起来像坏了）
    $("#content-body").innerHTML = job.gemini === "off" ? `<p class="lane-note">Content notes skipped<br>Add a Gemini key to turn them on</p>`
      : `<div class="quote" id="quote"><div class="skeleton" style="width:90%"></div><div class="skeleton" style="width:75%"></div><div class="skeleton" style="width:55%"></div></div>`;

    let frameTick = 0;
    const update = (j) => {
      const p = j.progress || 0;
      // 服务器真正的步骤：抽音频 5% → Whisper 15% → 测量 55% → Gemini 75%（只有开着才有）→ 完成 100%
      // Speech = Gemini 之前的所有步骤；Visual / Content 只在 Gemini 那一步真的进行，没开就老实写 skipped
      const finished = j.status === "done";
      const speech = finished ? 1 : clamp(p / 0.75);
      const aiLane = (runs) => (!runs ? "skipped" : finished ? 1 : p >= 0.75 ? "busy" : 0);
      const overall = Math.round(p * 100);
      $("#pct").textContent = overall;
      const eta = p > 0.04 ? Math.max(1, Math.round((j.elapsed / p) * (1 - p))) : null;
      $("#eta").textContent = j.status === "done" ? "done" : eta ? `~${eta}s remaining` : "warming up the models…";
      [["speech", speech], ["visual", aiLane(j.is_video && j.gemini !== "off")], ["content", aiLane(j.gemini !== "off")]].forEach(([id, v]) => {
        const bar = $(`#${id}-bar`);
        bar.parentElement.classList.toggle("busy", v === "busy"); // 来回滑动 = 正在做，但没办法知道几 %
        $(`#${id}-pct`).textContent = v === "skipped" ? "skipped" : v === "busy" ? "working…" : `${Math.round(v * 100)}%`;
        bar.style.width = v === "busy" ? "" : v === "skipped" ? "0%" : `${v * 100}%`;
      });
      $("#speech-m").innerHTML = `stage ${esc(j.stage)}<br>elapsed ${j.elapsed.toFixed(1)}s<br>model whisper · word timestamps`;
      // 4 张小图只是预览（平均分布在整段影片）；真正送去分析的是每秒 1 张、最多 max_frames 张，而且只有开 Gemini 才会送
      const maxF = j.max_frames || 20;
      const sent = dur ? Math.min(maxF, Math.max(1, Math.floor(dur))) : maxF; // 跟 media.py 的 sample_frames 同一条公式
      const across = `preview · 4 moments across ${dur ? fmt(dur) : "the video"}`;
      $("#visual-m").innerHTML = !j.is_video ? "no video track<br>visual score skipped<br>&nbsp;"
        : j.gemini === "off" ? `${across}<br>gaze &amp; gesture need a Gemini key<br>no frames sent for scoring`
        : `${across}<br>${sent} frames sent to Gemini<br>1 per second, max ${maxF}`;
      $("#content-m").innerHTML = `gemini ${j.gemini}<br>${j.gemini === "off" ? "content notes need a Gemini key" : "content notes on"}<br>&nbsp;`;
      // animate the frame highlight + timeline playhead
      frameTick = (frameTick + 1) % 4;
      $$(".frame").forEach((f, i) => f.classList.toggle("on", job.is_video && i === frameTick));
      const done = Math.round(p * full.bars.length);
      $$("#mini i").forEach((b, i) => b.classList.toggle("done", i < done));
      $("#ph").style.left = `${p * 100}%`;
      $("#tl-time").textContent = `${fmt(dur * p)} / ${dur ? fmt(dur) : "–:–"}`;
    };
    update(job);
    while (alive) {
      await new Promise((r) => setTimeout(r, 700));
      if (!alive) return;
      try { job = await api(`/api/jobs/${jobId}`); } catch (e) { alive = false; view.innerHTML = errorCard(e.message); return; }
      update(job);
      if (job.status === "done") {
        state.file = null; state.sample = null; state.previous = null; state.topic = "";
        setTimeout(() => { if (alive) { alive = false; go(`#/results/${job.session}`, { replace: true }); } }, 600);
        return;
      }
      if (job.status === "error") {
        alive = false;
        view.innerHTML = errorCard(`Analysis failed: ${job.error}. Tips: make sure the file plays on your computer, or try a shorter clip.`);
        return;
      }
    }
  }
}

// Videos recorded in the browser (MediaRecorder .webm) don't store their length, so Chrome says
// duration = Infinity: the seek bar can't be dragged and jumping to a time throws an error.
// Trick: jump far past the end, Chrome scans the file and finds the real length, then jump back to 0.
// Gives back the real duration (or whatever Chrome has after 3 s, so it can never hang).
function fixDuration(media) {
  return new Promise((resolve) => {
    let finished = false;
    const done = () => { if (!finished) { finished = true; resolve(media.duration); } };
    const start = () => {
      if (Number.isFinite(media.duration)) return done();
      media.addEventListener("durationchange", function found() {
        if (!Number.isFinite(media.duration)) return;
        media.removeEventListener("durationchange", found);
        media.addEventListener("seeked", done, { once: true });
        media.currentTime = 0;
      });
      media.currentTime = 1e101;
      setTimeout(done, 3000);
    };
    if (media.readyState >= 1) start(); else media.addEventListener("loadedmetadata", start, { once: true });
  });
}

function grabFrames(url, n) {
  return new Promise((resolve) => {
    const v = Object.assign(document.createElement("video"), { src: url, muted: true, crossOrigin: "anonymous", preload: "auto" });
    const out = [];
    v.onloadedmetadata = async () => {
      if (!Number.isFinite(await fixDuration(v))) return resolve([]); // still unknown: skip the thumbnails
      const c = document.createElement("canvas");
      c.width = 112; c.height = 184;
      const ctx = c.getContext("2d");
      for (let i = 0; i < n; i++) {
        v.currentTime = v.duration * (i + 0.5) / n;
        await new Promise((r) => (v.onseeked = r));
        const scale = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
        const w = v.videoWidth * scale, h = v.videoHeight * scale;
        ctx.drawImage(v, (c.width - w) / 2, (c.height - h) / 2, w, h);
        out.push(c.toDataURL("image/jpeg", 0.7));
      }
      resolve(out);
    };
    v.onerror = () => resolve([]);
  });
}

// ═══════════════════ 3 · Results ═══════════════════
async function resultsView(sid) {
  const s = await getSession(sid, true);
  const flaws = s.flaws;
  const dims = { ...s.scores.dimensions, ...s.scores.ai_dimensions };
  const short = { "Fluency (fillers)": "Fillers", "Vocal variety (pitch)": "Vocal variety", "Energy / projection": "Energy", "Content (AI)": "Content · AI", "Visual (AI)": "Eye contact · AI" };
  // Calculate what the speaker did well (strengths >= 8.5/10)
  const getStrengths = () => {
    const list = [];
    const d = s.scores.dimensions;
    // 括号里显示真正的分数（跟右边评分条一样四舍五入），以前一律写死 10/10
    const pts = (k) => `(${Math.round(d[k])}/10)`;
    const nFill = s.global ? s.global.filler_count : 0;
    if (d["Fluency (fillers)"] >= 9.0) {
      list.push({ title: `${nFill ? "Clean" : "Flawless"} Fluency ${pts("Fluency (fillers)")}`,
        desc: nFill ? `Only ${nFill} filler word${nFill === 1 ? "" : "s"} ('um', 'uh') detected. Speaks with confident composure.`
          : "Zero filler words ('um', 'uh') detected. Speaks with confident composure." });
    }
    if (d["Energy / projection"] >= 8.5) {
      list.push({ title: `Strong Vocal Energy ${pts("Energy / projection")}`, desc: "Maintains clear volume and projection without trailing off at sentence ends." });
    }
    if (d["Vocal variety (pitch)"] >= 8.5) {
      list.push({ title: `Dynamic Pitch Variety ${pts("Vocal variety (pitch)")}`, desc: "Natural tonal inflection keeps listeners engaged and avoids sounding robotic." });
    }
    if (d["Pausing"] >= 8.5) {
      list.push({ title: `Clean Cadence & Pausing ${pts("Pausing")}`, desc: "Natural breathing intervals with no awkward hesitation gaps." });
    }
    if (d["Pace"] >= 8.5) {
      list.push({ title: "Optimal Speech Tempo", desc: "Pacing remains in the golden audience retention zone (130-165 WPM)." });
    }
    if (d["Clarity"] >= 8.5) {
      list.push({ title: "Crisp Articulation", desc: "Clear consonant pronunciation and strong acoustic intelligibility." });
    }
    if (list.length === 0 && s.overall >= 80) {
      list.push({ title: "Solid Delivery Foundation", desc: "Maintained steady focus and strong overall engagement throughout." });
    }
    return list;
  };
  const strengths = getStrengths();
  // 在 flaw 页按过 Mark as fixed 的，在这里的卡片上也标出来（以前只有 flaw 页的按钮会变，回到结果页完全看不出来）
  const isFixed = (f) => (s.fixed || []).includes(f.idx);
  const nFixed = flaws.filter(isFixed).length;

  view.innerHTML = `
  <div class="page-head" data-anim>
    <div><p class="eyebrow">${esc((s.name || s.file).replace(/\.[^.]+$/, ""))}</p><h1 class="h1">${esc(s.speaker)}'s pitch · Results</h1></div>
    <div class="actions"><button class="btn" id="export-btn">Export</button>
      ${s.previous
        ? `<button class="btn" id="rerecord-btn">Re-record</button><button class="btn btn-primary" id="compare-prev-btn">Compare with previous take →</button>`
        : `<button class="btn btn-primary" id="rerecord-btn">Re-record</button>`}</div>
  </div>
  <div class="grid-golden">
    <div class="stack">
      <article class="card player" data-anim="2">
        <div class="stage" id="stage">
          ${s.is_video ? `<video id="media" src="${s.media_url}" preload="metadata" playsinline></video>` : `<div class="silhouette"></div><audio id="media" src="${s.media_url}" preload="metadata"></audio>`}
        </div>
        <div class="scrub">
          <button class="play-btn" id="play" aria-label="Play">${ICON.play}</button>
          <span class="time" id="time">0:00 / ${fmt(s.duration)}</span>
          <div class="track" id="track"><div class="fill" id="fill" style="width:0"></div>
            ${flaws.map((f) => `<button class="marker" data-t="${f.start}" title="${esc(f.label)}" style="left:${(f.start / s.duration) * 100}%;background:${flawColor(f)}"><span style="color:${flawColor(f)}">${fmt(f.start)}</span></button>`).join("")}
          </div>
        </div>
      </article>

      <article class="card transcript-card" data-anim="2.5">
        <div class="transcript-head">
          <p class="card-title">
            <span class="dot" style="background:var(--violet-2)"></span>
            Speech Transcript
            <span class="card-sub" style="margin:0;font-weight:400">Word-level forced alignment</span>
          </p>
          <div class="transcript-meta">
            <span class="badge" style="height:22px; font-size:11px; padding:0 8px;">
              ${s.words ? s.words.length : 0} words · ${s.global ? Math.round(s.global.wpm) : 0} wpm
            </span>
          </div>
        </div>
        <div class="transcript-body" id="transcript-body">
          ${s.words && s.words.length ? `
            <div class="transcript-text">
              ${s.words.map((w, i) => {
                const inFlaw = flaws.some(f => (w.s >= f.start - 0.2 && w.s <= f.end + 0.2));
                const cls = ['t-word', w.f ? 'filler' : '', inFlaw ? 'in-flaw' : ''].filter(Boolean).join(' ');
                // 鼠标移到字上：显示 Whisper 真正的把握度（以前服务器没传这个值，每个字都显示 80%）
                return `<span class="${cls}" data-s="${w.s}" data-e="${w.e}" data-idx="${i}" title="${fmt(w.s)}${typeof w.p === "number" ? ` · confidence: ${Math.round(w.p * 100)}%` : ""}">${esc(w.w)}</span>`;
              }).join(' ')}
            </div>
          ` : `
            <p class="transcript-empty">${s.transcript ? esc(s.transcript) : 'No speech words detected in this recording. Make sure your microphone is working and speak clearly.'}</p>
          `}
        </div>
      </article>

      <article class="card" data-anim="3">
        <p class="card-title">Audience attention <span class="card-sub" style="margin:0;font-weight:400">estimated from pace, energy &amp; flaws</span></p>
        <div class="attn" id="attn"></div>
      </article>
    </div>

    <div class="stack">
      <article class="card score-card" data-anim="2">
        ${ring(s.overall)}
        <div class="score-text"><p class="eyebrow" style="margin:0">Overall</p><h3>${esc(s.headline)}</h3><p class="card-sub" style="margin:0">${flaws.length} timestamped flaw${flaws.length === 1 ? "" : "s"}</p></div>
      </article>

      <article class="card" data-anim="3">
        ${Object.entries(dims).map(([k, v]) => `<div class="rubric-row ${k.includes("AI") ? "ai" : ""}"><div class="lbl"><span>${esc(short[k] || k)}</span><span class="mono">${Math.round(v)}/10</span></div><div class="bar"><i data-w="${v * 10}%"></i></div></div>`).join("")}
        ${s.ai_error ? `<p class="card-sub">Gemini error (scores unaffected): ${esc(s.ai_error.slice(0, 90))}</p>` : ""}
      </article>

      <!-- 做的好的部分 (Strengths) -->
      ${strengths.length ? `
      <article class="card coach-card" data-anim="3.5">
        <p class="card-title" style="margin-bottom:10px;">
          <span class="dot" style="background:#4ade80"></span>
          What You Did Well
          <span class="card-sub" style="margin:0;font-weight:400">Strengths detected</span>
        </p>
        <ul class="strength-list">
          ${strengths.map(st => `
            <li class="strength-item">
              <span class="strength-icon">✓</span>
              <div>
                <div class="strength-title">${esc(st.title)}</div>
                <p class="strength-desc">${esc(st.desc)}</p>
              </div>
            </li>
          `).join("")}
        </ul>
      </article>` : ""}

      <!-- 做得不好的地方 & 应该怎么改善 (Actionable Fixes) -->
      <article class="card coach-card" data-anim="4">
        <p class="card-title" style="margin-bottom:10px;">
          <span class="dot" style="background:var(--amber)"></span>
          Areas to Improve &amp; Fixes
          <span class="card-sub" style="margin:0;font-weight:400">${flaws.length} action item${flaws.length === 1 ? "" : "s"}${nFixed ? ` · ${nFixed} marked fixed` : ""}</span>
        </p>
        ${flaws.length ? `
          <ul class="fix-list">
            ${flaws.map(f => `
              <li class="fix-card ${isFixed(f) ? "is-fixed" : ""}" data-idx="${f.idx}">
                <div class="fix-head">
                  <span class="fix-tag" style="color:${flawColor(f)}">
                    <span class="dot" style="background:${flawColor(f)}"></span>
                    ${fmt(f.start)} · ${esc(f.label)}
                    ${isFixed(f) ? `<span class="fixed-tag">✓ Fixed</span>` : ""}
                  </span>
                  <button class="fix-jump" data-jump-t="${f.start}" type="button">
                    ${ICON.play} Jump to ${fmt(f.start)}
                  </button>
                </div>
                ${f.why ? `<p class="fix-why"><strong>Why:</strong> ${esc(f.why)}</p>` : ""}
                ${f.suggestion ? `<div class="fix-how"><strong>How to improve:</strong> ${esc(f.suggestion)}</div>` : ""}
              </li>
            `).join("")}
          </ul>
        ` : `<p class="card-sub">No flaws found. Clean delivery! 🎉</p>`}
      </article>
    </div>
  </div>`;

  // custom media controls
  const m = $("#media");
  const setTime = () => {
    const d = m.duration || s.duration;
    $("#fill").style.width = `${(m.currentTime / d) * 100}%`;
    $("#time").textContent = `${fmt(m.currentTime)} / ${fmt(d)}`;
    const ph = $("#attn-ph"); if (ph) ph.setAttribute("x1", (m.currentTime / d) * 1000), ph.setAttribute("x2", (m.currentTime / d) * 1000);
    const ct = m.currentTime, body = $("#transcript-body");
    let now = null;
    $$(".t-word", body).forEach(el => {
      const ws = +el.dataset.s, we = +el.dataset.e, on = ct >= ws && ct <= (we + 0.12);
      el.classList.toggle("active", on);
      if (on && !now) now = el;
    });
    // 逐字稿框只看得到几行：正在讲的字跑到框外时，只滚动这个框把它带回来（以前会一直往下亮，但看不到）
    if (now && now !== lastWord) {
      lastWord = now;
      const B = body.getBoundingClientRect(), A = now.getBoundingClientRect();
      if (A.top < B.top || A.bottom > B.bottom) {
        body.scrollTo({ top: body.scrollTop + A.top - B.top - B.height / 3, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }
    }
  };
  let lastWord = null;
  let raf;
  const loop = () => { setTime(); raf = requestAnimationFrame(loop); };
  m.onplay = () => { $("#play").innerHTML = ICON.pause; loop(); };
  m.onpause = () => { $("#play").innerHTML = ICON.play; cancelAnimationFrame(raf); setTime(); };
  m.onended = m.onpause;
  $("#play").onclick = () => (m.paused ? m.play() : m.pause());
  $("#stage").onclick = (e) => { if (e.target === m || e.target.id === "stage") m.paused ? m.play() : m.pause(); };
  const seek = (t) => { m.currentTime = clamp(t, 0, m.duration || s.duration); setTime(); };
  $("#track").onclick = (e) => { if (e.target.closest(".marker")) return; const r = e.currentTarget.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * (m.duration || s.duration)); };
  $$(".marker").forEach((b) => (b.onclick = () => { seek(Math.max(0, +b.dataset.t - 1)); m.play(); }));
  $$(".t-word", $("#transcript-body")).forEach((el) => {
    el.onclick = () => { seek(+el.dataset.s); m.play(); };
  });
  const key = (e) => { if (e.code === "Space" && !/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) { e.preventDefault(); m.paused ? m.play() : m.pause(); } };
  document.addEventListener("keydown", key);
  state.cleanup.push(() => { document.removeEventListener("keydown", key); cancelAnimationFrame(raf); m.pause(); });

  drawAttention($("#attn"), s.attention, s.flaws, s.duration, seek);
  $$("[data-jump-t]").forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      seek(Math.max(0, +btn.dataset.jumpT - 0.5));
      m.play();
    };
  });
  $$(".fix-card").forEach((card) => {
    const open = () => go(`#/flaw/${sid}/${card.dataset.idx}`);
    card.onclick = (e) => {
      if (e.target.closest("[data-jump-t]")) return;
      open();
    };
    card.onkeydown = (e) => e.key === "Enter" && open();
  });
  $("#export-btn").onclick = () => {
    download(`${(s.name || s.file).replace(/[\\/:*?"<>|]/g, "_")}_pitch-mirror-report.json`, new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }));
    toast("Report exported");
  };
  $("#rerecord-btn").onclick = () => {
    state.autoRecord = true;
    state.retakeOf = { id: sid, name: s.name || s.file, topic: s.topic || "" }; // 记住"现在是在重录哪一次"，还有当时的题目
    go("#/analyze");
  };
  if (s.previous) $("#compare-prev-btn").onclick = () => go(`#/progress/${s.previous}/${sid}`); // 旧的在前（Before），新的在后（After）
}

function drawAttention(el, vals, flaws, dur, seek) {
  const W = 1000, H = 150, n = vals.length;
  const pts = vals.map((v, i) => [(i / (n - 1)) * W, H - 12 - v * (H - 30)]);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Estimated audience attention over time">
    <defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".45"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></linearGradient></defs>
    ${flaws.map((f) => `<rect x="${(f.start / dur) * W}" y="0" width="${Math.max(3, ((f.end - f.start) / dur) * W)}" height="${H}" fill="${flawColor(f)}" opacity=".07"/>`).join("")}
    <path d="${line}L${W},${H}L0,${H}Z" fill="url(#ag)"/>
    <path d="${line}" fill="none" stroke="#b794ff" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <line id="attn-ph" x1="0" x2="0" y1="0" y2="${H}" stroke="#fff" stroke-opacity=".5" stroke-width="1" vector-effect="non-scaling-stroke"/>
  </svg>`;
  el.style.cursor = "pointer";
  el.onclick = (e) => { const r = el.getBoundingClientRect(); seek(((e.clientX - r.left) / r.width) * dur); };
}

// ═══════════════════ 4 · Flaw detail / Re-speak ═══════════════════
async function flawView(sid, idxStr) {
  const s = await getSession(sid);
  const n = s.flaws.length;
  const idx = clamp(parseInt(idxStr, 10) || 0, 0, n - 1);
  const f = s.flaws[idx];
  if (!f) throw new Error("This session has no flaws.");
  const fixed = s.fixed.includes(idx);
  // how much lower is estimated attention inside this flaw vs the whole talk?
  const at = s.attention, i0 = Math.floor((f.start / s.duration) * (at.length - 1)), i1 = Math.ceil((Math.min(s.duration, f.end + 1.5) / s.duration) * (at.length - 1));
  const segAvg = at.slice(i0, i1 + 1).reduce((a, b) => a + b, 0) / Math.max(1, i1 - i0 + 1);
  const avg = at.reduce((a, b) => a + b, 0) / at.length;
  const drop = Math.round(((segAvg - avg) / avg) * 100);

  state.crumb = `Flaw ${idx + 1} of ${n}`;
  view.innerHTML = `
  <div class="page-head" data-anim>
    <div style="display:flex;align-items:center;gap:14px"><span class="pill-time">${fmt(f.start)} – ${fmt(f.end)}</span><h1 class="h1" id="flaw-title" tabindex="-1">${esc(f.label)}${f.count > 1 ? ` in ${Math.max(1, Math.round(f.end - f.start))} seconds` : ""}</h1></div>
    <div class="actions">
      <button class="btn" id="prev-btn" title="Previous flaw (← key)" ${idx === 0 ? "disabled" : ""}>← Prev</button>
      <button class="btn" id="next-btn" title="Next flaw (→ key)" ${idx === n - 1 ? "disabled" : ""}>Next →</button>
    </div>
  </div>
  <div class="grid-2">
    <article class="card" data-anim="2">
      <div class="lane-head"><p class="eyebrow" style="margin:0">Original · You</p><span class="lane-pct" id="o-meta"></span></div>
      <div class="audio-row"><button class="audio-btn" id="o-play" aria-label="Play original">${ICON.play}</button><div class="seg-wave" id="o-wave"></div></div>
      <p class="say" id="o-text"><span class="skeleton" style="display:block;width:92%"></span><span class="skeleton" style="display:block;width:70%"></span></p>
    </article>
    <article class="card glow" data-anim="3">
      <div class="lane-head"><p class="eyebrow" style="margin:0;color:var(--violet-3)">Re-speak · AI rewrite</p><span class="lane-pct" id="r-meta"></span></div>
      <div class="audio-row"><button class="audio-btn violet" id="r-play" aria-label="Play rewrite">${ICON.play}</button><div class="seg-wave violet" id="r-wave"></div></div>
      <p class="say violet" id="r-text"><span class="skeleton" style="display:block;width:88%"></span><span class="skeleton" style="display:block;width:60%"></span></p>
      <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
        <span class="chip" id="voice-chip" style="cursor:default">Voice: neutral TTS</span>
        <button class="chip" id="tone-chip">Tone: confident</button>
        <button class="chip active" id="regen-btn">${ICON.refresh} Regenerate</button>
      </div>
    </article>
  </div>
  <div class="grid-3 grid-flaw">
    <article class="card why" data-anim="3"><p class="card-title">Why this matters</p>
      <p>${esc(f.why)} ${drop < -3 ? `Estimated attention dropped <b>${-drop}%</b> here.` : ""}</p></article>
    <article class="card why" data-anim="4"><p class="card-title">Practice tip</p><p>${esc(f.suggestion)}</p></article>
    <article class="card stack" data-anim="5" style="align-content:center">
      <button class="btn btn-primary btn-block btn-lg" id="practice-btn">Practice this segment</button>
      <button class="btn btn-block" id="fixed-btn">${fixed ? "✓ Marked as fixed" : "Mark as fixed"}</button>
      <div class="practice-out" id="practice-out"></div>
    </article>
  </div>`;
  $("#flaw-title").focus({ preventScroll: true });

  // Prev / Next (uses your 🎓 neighborIndex)
  const nav = (dir) => { const j = neighborIndex(idx, dir, n); if (j !== idx) go(`#/flaw/${sid}/${j}`); else toast(dir < 0 ? "This is the first flaw" : "This is the last flaw"); };
  $("#prev-btn").onclick = () => nav(-1);
  $("#next-btn").onclick = () => nav(1);
  const keys = (e) => { if (e.target.tagName === "INPUT") return; if (e.key === "ArrowLeft") nav(-1); if (e.key === "ArrowRight") nav(1); };
  document.addEventListener("keydown", keys);
  state.cleanup.push(() => document.removeEventListener("keydown", keys));

  $("#fixed-btn").onclick = async () => {
    const r = await postJSON(`/api/sessions/${sid}/flaws/${idx}/fixed`);
    s.fixed = r.fixed;
    const on = r.fixed.includes(idx);
    $("#fixed-btn").textContent = on ? "✓ Marked as fixed" : "Mark as fixed";
    toast(on ? "Nice! Marked as fixed." : "Unmarked");
  };

  const tones = ["confident", "warm", "energetic", "calm"];
  let tone = "confident";
  $("#tone-chip").onclick = () => { tone = tones[(tones.indexOf(tone) + 1) % tones.length]; $("#tone-chip").textContent = `Tone: ${tone}`; };

  const players = [];
  state.cleanup.push(() => players.forEach((a) => a.pause()));
  const wire = (btnId, waveId, src) => {
    const a = new Audio(src);
    players.push(a);
    const btn = $(btnId), bars = () => $$(`${waveId} i`);
    let raf;
    const paint = () => { const p = a.currentTime / (a.duration || 1); bars().forEach((b, i, all) => b.classList.toggle("dim", i / all.length > p)); raf = requestAnimationFrame(paint); };
    a.onplay = () => { players.forEach((o) => o !== a && o.pause()); btn.innerHTML = ICON.pause; paint(); };
    a.onpause = a.onended = () => { btn.innerHTML = ICON.play; cancelAnimationFrame(raf); bars().forEach((b) => b.classList.remove("dim")); };
    btn.onclick = () => (a.paused ? a.play() : a.play && a.pause());
    btn.onclick = () => (a.paused ? a.play() : a.pause());
    a.onloadedmetadata = () => {
      const meta = waveId === "#o-wave" ? "#o-meta" : "#r-meta";
      $(meta).dataset.d = a.duration.toFixed(1);
      $(meta).textContent = `${a.duration.toFixed(1)}s · ${$(meta).dataset.f} filler${$(meta).dataset.f === "1" ? "" : "s"}`;
    };
    return a;
  };

  const load = async (regenerate = false) => {
    if (regenerate) {
      $("#regen-btn").innerHTML = `<span class="spinner"></span> Regenerating`;
      $("#r-text").innerHTML = `<span class="skeleton" style="display:block;width:88%"></span><span class="skeleton" style="display:block;width:60%"></span>`;
    }
    try {
      const r = await postJSON(`/api/sessions/${sid}/flaws/${idx}/respeak`, { regenerate, tone });
      $("#o-text").innerHTML = `“${r.original_text.split(/\s+/).map((w) => (isFiller(w) ? `<u>${esc(w)}</u>` : esc(w))).join(" ")}”`;
      $("#r-text").textContent = `“${r.rewrite}”`;
      $("#o-meta").dataset.f = r.original_fillers;
      $("#r-meta").dataset.f = r.rewrite_fillers;
      $("#o-meta").textContent = `${r.original_fillers} fillers`;
      $("#r-meta").textContent = `${r.rewrite_fillers} fillers`;
      $("#voice-chip").textContent = `Voice: ${!r.engine ? "unavailable" : r.engine === "edge-tts" ? "neutral TTS" : r.engine}`;
      // 朗读做不出来（没网、TTS 连不上）时 rewrite_url 是 null：你自己的原声和改写文字照样显示
      // （以前整个请求失败，左边一直是灰色载入条，原声也按不了）
      const [ow, rw] = await Promise.all([peaks(r.original_url, 56), r.rewrite_url ? peaks(r.rewrite_url, 56) : null]);
      $("#o-wave").innerHTML = barsHTML(ow.bars);
      $("#r-wave").innerHTML = rw ? barsHTML(rw.bars) : "";
      players.forEach((a) => a.pause());
      players.length = 0;
      wire("#o-play", "#o-wave", r.original_url);
      $("#r-play").disabled = !r.rewrite_url;
      if (r.rewrite_url) wire("#r-play", "#r-wave", r.rewrite_url);
      else $("#r-text").insertAdjacentHTML("afterend", `<p class="card-sub" id="notts">Couldn't create the voice for this rewrite. Text-to-speech needs an internet connection. Press Regenerate to try again.</p>`);
      if (r.gemini === "off") $("#r-text").insertAdjacentHTML("afterend", `<p class="card-sub" id="nokey">No Gemini key: this rewrite only removes fillers. Add GEMINI_API_KEY in .env for real rewrites.</p>`);
    } catch (e) {
      $("#r-text").textContent = `Could not create the re-speak: ${e.message}`;
    } finally {
      $("#regen-btn").innerHTML = `${ICON.refresh} Regenerate`;
    }
  };
  $("#regen-btn").onclick = () => { $("#nokey")?.remove(); $("#notts")?.remove(); load(true); };
  load();

  // practice: record the mic for this segment and compare fillers + pace
  // 用具名函数，录完后把按钮接回这里，"Practice again" 才能再录一次（以前接回的是 stop，按了没反应）
  const startPractice = async () => {
    const btn = $("#practice-btn"), out = $("#practice-out");
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { toast("Microphone permission was blocked."); return; }
    const rec = new MediaRecorder(stream), chunks = [];
    const limit = Math.ceil(f.end - f.start + 8);
    let left = limit;
    btn.innerHTML = `<span class="rec-dot live"></span> Recording… tap to stop (${left}s)`;
    const tick = setInterval(() => { left--; btn.innerHTML = `<span class="rec-dot live"></span> Recording… tap to stop (${left}s)`; if (left <= 0) rec.stop(); }, 1000);
    state.cleanup.push(() => { clearInterval(tick); if (rec.state !== "inactive") rec.stop(); stream.getTracks().forEach((t) => t.stop()); });
    btn.onclick = () => rec.stop();
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      btn.innerHTML = `<span class="spinner"></span> Scoring your take…`;
      btn.disabled = true;
      try {
        const fd = new FormData();
        fd.append("file", new Blob(chunks, { type: "audio/webm" }), "take.webm");
        const r = await api(`/api/sessions/${sid}/flaws/${idx}/practice`, { method: "POST", body: fd });
        // 只有真的比原来少才用绿色；一样多用白色，变多用红色（以前不管结果如何都是绿色，看起来像进步了）
        const fillCol = r.after.fillers < r.before.fillers ? "var(--green)" : r.after.fillers > r.before.fillers ? "var(--rose)" : "var(--tx)";
        out.innerHTML = `fillers ${r.before.fillers} → <b style="color:${fillCol}">${r.after.fillers}</b><br>pace ${r.before.wpm} → ${r.after.wpm} wpm<br><span style="color:var(--tx-3)">“${esc(r.transcript.slice(0, 120))}”</span>`;
        if (r.after.fillers < r.before.fillers) toast("Fewer fillers than before. Great progress!");
      } catch (e) { out.textContent = e.message; }
      btn.disabled = false;
      btn.textContent = "Practice again";
      btn.onclick = startPractice;
    };
    rec.start();
  };
  $("#practice-btn").onclick = startPractice;
}

// ═══════════════════ 5 · Progress (before / after) ═══════════════════
async function progressView(a, b) {
  if (!a || !b) return pickTwo();
  const c = await api(`/api/compare?a=${a}&b=${b}`);
  const date = (t) => new Date(t * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const delta = (r) => {
    const d = r.b - r.a;
    if (Math.abs(d) < 0.05) return `<span class="delta flat">= 0</span>`;
    let good;
    if (r.better === "lower") good = d < 0;
    else if (r.better === "higher") good = d > 0;
    else good = Math.abs(r.b - 150) < Math.abs(r.a - 150);
    const v = Number.isInteger(d) ? Math.abs(d) : Math.abs(d).toFixed(1);
    return `<span class="delta ${good ? "" : "bad"}">${d < 0 ? "▼" : "▲"} ${v}</span>`;
  };
  // 只有真的跑过 eval.py 而且分数稳定，才用绿色打勾；NOT RUN 是灰色、UNSTABLE 是橘色（以前三种都是绿色打勾，看起来像已经验证过）
  const repro = !c.repro.available ? "notrun" : c.repro.sigma <= 0.5 ? "" : "unstable";
  view.innerHTML = `
  <div class="grid-2 grid-progress">
    <div class="stack">
      <div data-anim><p class="eyebrow">Progress · Attempt 1 → Attempt 2</p>
        <h1 class="big-head">${esc(c.headline.text)} <em>${esc(c.headline.value)}</em>.</h1>
        <p class="card-sub" style="font-size:13.5px">Same rubric, same prompt, same model settings — so the change is you, not the scorer.</p></div>
      <div class="grid-2" data-anim="2">
        <article class="card ba"><p class="eyebrow">Before</p>${ring(c.a.overall, { size: 112, muted: true })}<p class="date">${date(c.a.created)} · ${fmt(c.a.duration)}</p></article>
        <article class="card ba glow"><p class="eyebrow" style="color:var(--violet-3)">After</p>${ring(c.b.overall, { size: 112 })}<p class="date">${date(c.b.created)} · ${fmt(c.b.duration)}</p></article>
      </div>
      <article class="card verified ${repro}" data-anim="3"><div class="check">${repro === "notrun" ? "?" : repro ? "!" : ICON.check}</div>
        <div><p class="card-title">Reproducible score</p><p class="card-sub mono" style="font-size:11px">${c.repro.available
          ? `eval.py · ${c.repro.files} files × ${c.repro.runs} cache-cleared re-runs · max σ = ${c.repro.sigma} pts · rubric v${esc(c.repro.version)}`
          : "Not measured yet · run py -3.12 eval.py --plan --repeats 3 --no-ai"}</p></div>
        <span class="ok">${!c.repro.available ? "NOT RUN" : c.repro.sigma <= 0.5 ? "VERIFIED" : "UNSTABLE"}</span></article>
    </div>
    <article class="card" data-anim="2" style="align-self:start">
      <div class="lane-head"><p class="card-title">Metric breakdown</p></div>
      <table class="mtable"><tbody>${c.rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num a">${r.a}</td><td class="arrow">→</td><td class="num">${r.b}</td><td style="text-align:right">${delta(r)}</td></tr>`).join("")}</tbody></table>
      <div class="actions" style="margin-top:21px"><button class="btn btn-primary" id="share-btn">Share progress card</button><button class="btn" id="tl-btn">Compare timelines</button></div>
    </article>
  </div>`;
  $("#share-btn").onclick = () => shareCard(c);
  $("#tl-btn").onclick = () => compareTimelines(c);
}

async function pickTwo() {
  const list = await api("/api/sessions");
  view.innerHTML = `<div class="page-head" data-anim><div><p class="eyebrow">Progress</p><h1 class="h1">Pick two attempts to compare</h1></div></div>
    <div class="card" data-anim="2">${list.length < 2 ? `<div class="empty">You need at least two analysed takes. <a class="btn" href="#/analyze" style="margin-left:10px">Analyze a take</a></div>` : sessionRows(list, true)}</div>`;
  wireSessionRows(list);
}

function shareCard(c) {
  const cv = Object.assign(document.createElement("canvas"), { width: 1200, height: 630 });
  const x = cv.getContext("2d");
  const g = x.createRadialGradient(600, -100, 50, 600, -100, 700);
  g.addColorStop(0, "#3b2470"); g.addColorStop(1, "#0b0a10");
  x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = "#a9a6b8"; x.font = "500 22px Inter, sans-serif"; x.fillText("PITCH MIRROR · PROGRESS", 70, 90);
  x.fillStyle = "#ecebf2"; x.font = "600 64px Inter, sans-serif"; x.fillText(`${c.headline.text}`, 70, 190);
  x.fillStyle = "#a78bfa"; x.fillText(c.headline.value, 70, 270);
  const ringAt = (cx, val, col, label) => {
    x.lineWidth = 16; x.strokeStyle = "#2a2736"; x.beginPath(); x.arc(cx, 440, 80, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = col; x.lineCap = "round"; x.beginPath(); x.arc(cx, 440, 80, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * val) / 100); x.stroke();
    x.fillStyle = "#ecebf2"; x.font = "600 48px Inter, sans-serif"; x.textAlign = "center"; x.fillText(Math.round(val), cx, 457);
    x.fillStyle = "#6f6c80"; x.font = "500 18px Inter, sans-serif"; x.fillText(label, cx, 560); x.textAlign = "left";
  };
  ringAt(170, c.a.overall, "#6e6880", "BEFORE");
  ringAt(400, c.b.overall, "#9d6bff", "AFTER");
  x.font = "400 22px Inter, sans-serif";
  c.rows.slice(0, 5).forEach((r, i) => {
    const y = 380 + i * 46;
    x.fillStyle = "#a9a6b8"; x.fillText(r.name, 600, y);
    x.fillStyle = "#ecebf2"; x.fillText(`${r.a}  →  ${r.b}`, 930, y);
  });
  cv.toBlob((blob) => { download("pitch-mirror-progress.png", blob); toast("Progress card downloaded"); });
}

function compareTimelines(c) {
  const W = 660, H = 200;
  const all = [...c.timeline_a, ...c.timeline_b];
  const tMax = Math.max(...all.map((p) => p.t), 1), wMax = Math.max(220, ...all.map((p) => p.wpm));
  const path = (arr) => arr.filter((p) => p.wpm).map((p, i) => `${i ? "L" : "M"}${((p.t / tMax) * W).toFixed(1)},${(H - (p.wpm / wMax) * H).toFixed(1)}`).join("");
  const band = (lo, hi) => `<rect x="0" width="${W}" y="${H - (hi / wMax) * H}" height="${((hi - lo) / wMax) * H}" fill="#4ade80" opacity=".06"/>`;
  const dots = (arr, y) => arr.map((f) => `<circle cx="${(f.s / tMax) * W}" cy="${y}" r="4" fill="${f.sev === "high" ? COLORS.rose : f.sev === "medium" ? COLORS.amber : COLORS.violet}"/>`).join("");
  const d = document.createElement("dialog");
  d.innerHTML = `<div class="lane-head"><p class="card-title">Pace timeline · words per minute</p><button class="btn btn-ghost btn-icon" id="close-d" aria-label="Close">✕</button></div>
    <p class="card-sub"><span style="color:#6e6880">━ Before (${esc(c.a.name || c.a.file)})</span> &nbsp; <span style="color:#a78bfa">━ After (${esc(c.b.name || c.b.file)})</span> &nbsp; green band = comfortable 100–195 wpm</p>
    <svg viewBox="-4 -14 ${W + 8} ${H + 36}" style="width:100%;margin-top:14px">${band(100, 195)}
      <path d="${path(c.timeline_a)}" fill="none" stroke="#6e6880" stroke-width="2"/><path d="${path(c.timeline_b)}" fill="none" stroke="#a78bfa" stroke-width="2.4"/>
      ${dots(c.flaws_a, H + 10)}${dots(c.flaws_b, -6)}</svg>
    <p class="card-sub">Dots = flaws (top: after, bottom: before). Fewer dots = cleaner take.</p>`;
  document.body.append(d);
  d.showModal();
  $("#close-d", d).onclick = () => d.close();
  d.addEventListener("close", () => d.remove());
}

// ═══════════════════ Sessions ═══════════════════
function sessionRows(list, selectable) {
  return `<div class="list-row head"><span>Session</span><span>Length</span><span>Score</span><span></span></div>
  ${list.map((s) => `<div class="list-row" data-sid="${s.id}">
    <span style="display:flex;align-items:center;gap:12px">${selectable ? `<input type="checkbox" data-pick="${s.id}" aria-label="Select ${esc(s.name || s.file)}">` : ""}
      <span><b style="font-weight:500">${esc(s.name || s.file)}</b><br><span class="card-sub" style="margin:0">${new Date(s.created * 1000).toLocaleString()} · ${s.n_flaws} flaw${s.n_flaws === 1 ? "" : "s"}</span></span></span>
    <span class="mono">${fmt(s.duration)}</span>
    <span class="mono" style="color:var(--violet-2)">${Math.round(s.overall)}</span>
    <span style="text-align:right"><button class="btn btn-ghost btn-icon" data-del="${s.id}" aria-label="Delete session">${ICON.trash}</button></span></div>`).join("")}`;
}

function wireSessionRows(list) {
  const picked = [];
  $$("[data-sid]").forEach((row) => (row.onclick = (e) => {
    if (e.target.closest("[data-pick],[data-del]")) return;
    go(`#/results/${row.dataset.sid}`);
  }));
  $$("[data-pick]").forEach((cb) => (cb.onchange = () => {
    if (cb.checked) picked.push(cb.dataset.pick); else picked.splice(picked.indexOf(cb.dataset.pick), 1);
    if (picked.length > 2) { const old = picked.shift(); $(`[data-pick="${old}"]`).checked = false; }
    const btn = $("#compare-btn");
    if (btn) btn.disabled = picked.length !== 2;
    if (!btn && picked.length === 2) {
      // order by date: older = before
      const [x, y] = picked.map((id) => list.find((s) => s.id === id)).sort((p, q) => p.created - q.created);
      go(`#/progress/${x.id}/${y.id}`);
    }
  }));
  $$("[data-del]").forEach((b) => (b.onclick = async () => {
    const s = list.find((x) => x.id === b.dataset.del);
    const ok = await confirmDialog({
      title: "Delete this session?",
      message: `<b style="color:var(--tx)">${esc(s ? s.name || s.file : "This session")}</b> and its scores and flaws will be removed. This cannot be undone.`,
      ok: "Delete", danger: true,
    });
    if (!ok) return;
    try {
      await api(`/api/sessions/${b.dataset.del}`, { method: "DELETE" });
      state.sessions.delete(b.dataset.del);
      toast("Session deleted");
      render();
    } catch (e) { toast(`Could not delete: ${e.message}`); }
  }));
  const btn = $("#compare-btn");
  if (btn) btn.onclick = () => {
    const [x, y] = picked.map((id) => list.find((s) => s.id === id)).sort((p, q) => p.created - q.created);
    go(`#/progress/${x.id}/${y.id}`);
  };
}

async function sessionsView() {
  const list = await api("/api/sessions");
  view.innerHTML = `<div class="page-head" data-anim><div><p class="eyebrow">Workspace · ${list.length} session${list.length === 1 ? "" : "s"}</p><h1 class="h1">Your takes</h1></div>
    <div class="actions"><button class="btn" id="compare-btn" disabled>Compare selected</button><a class="btn btn-primary" href="#/analyze">New analysis</a></div></div>
    <div class="card" data-anim="2">${list.length ? sessionRows(list, true) : `<div class="empty">No sessions yet. Upload a rehearsal to get started.<br><a class="btn btn-primary" href="#/analyze" style="margin-top:16px">Analyze your pitch →</a></div>`}</div>
    ${list.length ? `<p class="card-sub" data-anim="3" style="margin-top:13px">Tick two takes and press <b>Compare selected</b> to see your progress.</p>` : ""}`;
  wireSessionRows(list);
}

// ═══════════════════ Evaluation ═══════════════════
// how the score is made (moved here from the old Rubrics page; shown with or without eval results)
const SCORING_CARD = `<article class="card" data-anim="5" style="margin-top:13px"><p class="card-title">How scores are computed</p>
  <p class="card-sub" style="line-height:1.7">The overall score is a fixed weighted mix of six acoustic dimensions — Pace 20%, Fillers 20%, Pausing 15%, Vocal variety 20%, Energy 10%, Clarity 15% — computed with pure maths, so the same file always gets the same score. Gemini content and eye-contact scores are shown next to it but never mixed in.</p></article>`;

async function evaluationView() {
  const e = await api("/api/evaluation");
  if (!e.available) {
    view.innerHTML = `<div class="page-head" data-anim><div><p class="eyebrow">Proof it works</p><h1 class="h1">Evaluation</h1></div></div>
      <div class="card empty" data-anim="2"><p class="card-title" style="justify-content:center">No evaluation results yet</p>
      <p class="card-sub">In a terminal inside the <code>pitch_mirror</code> folder run:</p><p class="mono" style="color:var(--violet-3)">py -3.12 eval.py</p>
      <p class="card-sub">It scores every good_* and bad_* recording several times and checks the score separates them and never changes between runs.</p></div>
      ${SCORING_CARD}`;
    return;
  }
  const s = e.summary;
  const stat = (label, val, sub) => `<article class="card"><p class="eyebrow">${label}</p><p style="font-size:28px;font-weight:600;margin:4px 0;letter-spacing:-.02em">${val}</p><p class="card-sub">${sub}</p></article>`;
  view.innerHTML = `<div class="page-head" data-anim><div><p class="eyebrow">Proof it works</p><h1 class="h1">Evaluation</h1></div></div>
    <div class="grid-3 grid-stats" data-anim="2">
      ${stat("Mean gap", `${(+s.mean_gap).toFixed(1)} pts`, "good − bad average score")}
      ${stat("AUROC", (+s.auroc).toFixed(2), "how often good beats bad (1.0 = always)")}
      ${stat("Rerun σ", `${(+s.rerun_std_max).toFixed(2)} pts`, "0 = perfectly reproducible")}
      ${stat("Files", s.n_files, "recordings evaluated")}</div>
    ${e.has_plot ? `<article class="card" data-anim="3" style="margin-top:13px"><p class="card-title">Score separation</p><img src="/api/evaluation/plot" alt="Score separation between good and bad recordings" style="width:100%;border-radius:10px;margin-top:13px"></article>` : ""}
    ${e.rows ? `<article class="card" data-anim="4" style="margin-top:13px;overflow:auto"><table class="mtable"><tbody>
      <tr>${Object.keys(e.rows[0]).map((k) => `<td class="eyebrow">${esc(k)}</td>`).join("")}</tr>
      ${e.rows.map((r) => `<tr>${Object.values(r).map((v) => `<td class="mono" style="font-size:12px">${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></article>` : ""}
    ${SCORING_CARD}`;
}

// ═══════════════════ workspace + boot ═══════════════════
function paintWorkspace() {
  const w = workspace();
  $("#workspace-name").textContent = w.name;
  $("#workspace-avatar").textContent = (w.speaker || w.name || "O").trim()[0].toUpperCase();
}
$("#workspace-btn").onclick = () => {
  const w = workspace();
  const d = document.createElement("dialog");
  d.innerHTML = `<form method="dialog" class="stack"><p class="card-title">Workspace</p>
    <label class="field">Workspace name<input name="name" value="${esc(w.name)}" maxlength="40" required></label>
    <label class="field">Speaker name (shown as “Olivia's pitch”)<input name="speaker" value="${esc(w.speaker)}" maxlength="30" required></label>
    <div class="actions" style="justify-content:flex-end"><button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn btn-primary" value="ok">Save</button></div></form>`;
  document.body.append(d);
  d.showModal();
  d.addEventListener("close", () => {
    if (d.returnValue === "ok") {
      const f = new FormData($("form", d));
      localStorage.setItem("pm.workspace", JSON.stringify({ name: f.get("name").trim(), speaker: f.get("speaker").trim() }));
      paintWorkspace();
      toast("Workspace updated");
    }
    d.remove();
  });
};

async function checkHealth() {
  const dot = $("#health-dot");
  try {
    const h = await api("/api/health");
    dot.classList.add("ok");
    dot.title = `Server OK · Gemini: ${h.gemini}${h.model ? " (" + h.model + ")" : ""}`;
  } catch {
    dot.title = "Can't reach the server. Is it running? (py -3.12 -m uvicorn server:app --reload)";
  }
}

paintWorkspace();
checkHealth();
window.addEventListener("hashchange", () => { track(); render(); });
track();
render();
