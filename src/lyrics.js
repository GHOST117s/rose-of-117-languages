// Minimal LRC parser: [mm:ss.xx]line tags, multiple timestamps per line,
// [ti:]/[ar:]/[offset:] metadata. Times are returned in seconds, sorted.
export function parseLRC(text) {
  const meta = {};
  const lines = [];
  let offsetMs = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    let rest = raw;
    const tags = [];
    let m;
    while ((m = /^\[([^\]]*)\]/.exec(rest))) {
      tags.push(m[1]);
      rest = rest.slice(m[0].length);
    }
    if (!tags.length) continue;
    const lyric = rest.trim();
    const times = [];
    for (const tag of tags) {
      const t = tag.trim();
      const tm = /^(\d+):(\d{1,2})(?:[.:](\d{1,3}))?$/.exec(t);
      if (tm) {
        const frac = tm[3] ? parseInt(tm[3].padEnd(3, "0"), 10) / 1000 : 0;
        times.push(parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10) + frac);
        continue;
      }
      const kv = /^([A-Za-z#]+):(.*)$/.exec(t);
      if (kv) {
        const key = kv[1].toLowerCase();
        const val = kv[2].trim();
        if (key === "offset") offsetMs = parseFloat(val) || 0;
        else meta[key] = val;
      }
    }
    for (const time of times) lines.push({ time, text: lyric });
  }
  const off = offsetMs / 1000;
  lines.forEach((l) => { l.time = Math.max(0, l.time - off); });
  lines.sort((a, b) => a.time - b.time);
  return { lines, meta };
}

// Typing state at time t: last line whose time has passed, chars revealed at 70ms/char.
const CHAR_MS = 70;
export function lyricAt(lines, t) {
  let index = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= t) index = i;
    else break;
  }
  if (index < 0) return { index: -1, typed: "", typing: false };
  const line = lines[index];
  const n = Math.min(line.text.length, Math.floor(Math.max(0, t - line.time) * 1000 / CHAR_MS));
  return { index, typed: line.text.slice(0, n), typing: n < line.text.length };
}
