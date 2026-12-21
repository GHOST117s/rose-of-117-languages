import { LANGUAGES } from "./sunflower/data/languages";
import { lyricAt } from "./lyrics.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pad = (s, n) => (s.length >= n ? s.slice(0, n) : s + " ".repeat(n - s.length));

// ---------- terminal script: [time, html] ----------
let LOG = [];
export function buildLog(spots, spotStart, spotDur, finalAt, flower = { label: "Sunflower", rayCount: 6500 }) {
  const L = [
    [0.05, `<span class="d">▸</span> loading noto scripts ············· <span class="ok">ok</span>`],
    [0.3, `<span class="d">▸</span> packing glyph atlas 4096² ········· <span class="ok">ok</span>`],
  ];
  // stream every language as it lands in the bud
  const t0 = 0.55, t1 = 5.2;
  LANGUAGES.forEach((l, i) => {
    const t = t0 + ((t1 - t0) * i) / LANGUAGES.length;
    L.push([t, `<span class="ok">+</span> ${esc(pad(l.name.toLowerCase(), 16))} <span class="n">${esc(l.phrase)}</span>`]);
  });
  L.push([3.0, `<span class="k">stem</span>  growing 1,236 words downward`]);
  L.push([5.5, `<span class="k">bloom</span> unfurling ${flower.rayCount.toLocaleString("en-US")} ${flower.label.toLowerCase()} ray words`]);
  L.push([8.0, `<span class="d">▸</span> disk spirals open · rim → core`]);
  L.push([10.5, `<span class="d">▸</span> macro pass · depth focus on`]);
  L.push([14.5, `<span class="d">▸</span> underside · bracts + calyx`]);
  if (flower.arrange === "bouquet") L.push([15.2, `<span class="d">▸</span> bouquet · stems gathered`]);
  L.push([17.0, `<span class="d">▸</span> orbit · hero portrait`]);
  spots.forEach((s, i) => {
    L.push([spotStart + i * spotDur, `<span class="k">read</span>  ${esc(pad(s.name.toLowerCase(), 10))} → <span class="n">${esc(s.phrase)}</span>`]);
  });
  L.push([finalAt, `<span class="ok">✓</span> 22,186 phrases · 117 languages · 1 ${flower.label.toLowerCase()}${flower.arrange && flower.arrange !== "single" ? ` · ${flower.arrange} of 10` : ""}`]);
  L.push([finalAt + 0.9, `<span class="k">sister</span>  no translation needed`]);
  LOG = L.sort((a, b) => a[0] - b[0]);
}

const VISIBLE_LINES = 9;
let lastLogKey = "";

// ---------- lyrics panel: window of lines around the current one, typed char by char ----------
let lastLyrKey = "";
export function invalidateLyrics() { lastLyrKey = ""; }

function renderLyrics(t, lines) {
  const panel = $("lyricsPanel");
  if (!lines || !lines.length || panel.hidden) return;
  const st = lyricAt(lines, t);
  const key = lines.length + ":" + st.index + ":" + st.typed.length;
  if (key === lastLyrKey) return;
  lastLyrKey = key;
  const start = Math.max(0, Math.min(st.index < 0 ? 0 : st.index - 3, Math.max(0, lines.length - 7)));
  const end = Math.min(lines.length, start + 7);
  const blink = Math.floor(t * 2) % 2 === 0;
  let html = "";
  for (let i = start; i < end; i++) {
    const cls = i < st.index ? "past" : i === st.index ? "now" : "next";
    let text;
    if (i === st.index) text = esc(st.typed) + (st.typing && blink ? '<span class="caret"></span>' : "");
    else text = esc(lines[i].text) || "•••";
    html += `<div class="lyr ${cls}">${text}</div>`;
  }
  $("lyricsBody").innerHTML = html || '<div class="lyr next">♪ …</div>';
}

export function updateUI(t, snap, duration, extra) {
  $("sent").textContent = snap.sentenceCount.toLocaleString("en-US");
  $("langs").textContent = String(snap.languageCount);

  // phase chips: reached = on, latest reached = now
  const chips = [...document.querySelectorAll("#chips span")];
  let cur = -1;
  chips.forEach((c, i) => { const on = t >= parseFloat(c.dataset.from); c.classList.toggle("on", on); if (on) cur = i; });
  chips.forEach((c, i) => c.classList.toggle("now", i === cur));

  const s = Math.floor(Math.min(t, duration));
  $("timer").textContent = `00:${String(s).padStart(2, "0")}`;
  $("progress").style.width = `${Math.min(100, (t / duration) * 100)}%`;

  // quote
  const q = extra.quote;
  $("quote").style.opacity = q.toFixed(3);
  $("quote").style.transform = `translateY(${(1 - q) * 10}px)`;

  // language spotlight card
  const spot = $("spot");
  if (extra.spot && extra.spot.alpha > 0.001) {
    if ($("spotLang").textContent !== extra.spot.name) {
      $("spotLang").textContent = extra.spot.name;
      $("spotNative").textContent = extra.spot.phrase;
      $("spotNative").style.fontFamily = extra.spot.fontFamily;
      $("spotNative").dir = extra.spot.rtl ? "rtl" : "ltr";
    }
    spot.style.opacity = extra.spot.alpha.toFixed(3);
    spot.style.transform = `translateY(${(1 - extra.spot.alpha) * 12}px)`;
  } else spot.style.opacity = "0";

  // uploaded .lrc lyrics (typing effect, synced to the timeline clock)
  if (extra.lyrics) renderLyrics(extra.lyricsT ?? t, extra.lyrics);

  // terminal
  let n = 0;
  while (n < LOG.length && LOG[n][0] <= t) n++;
  const blink = Math.floor(t * 2) % 2 === 0;
  const key = n + ":" + blink;
  if (key !== lastLogKey) {
    lastLogKey = key;
    const lines = LOG.slice(Math.max(0, n - VISIBLE_LINES), n).map((l) => `<div>${l[1]}</div>`);
    lines.push(`<div><span class="d">›</span>${blink ? '<span class="caret"></span>' : ""}</div>`);
    $("log").innerHTML = lines.join("");
  }
}
