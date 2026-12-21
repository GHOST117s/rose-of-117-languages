// Self-check: node src/lyrics.test.mjs
import assert from "node:assert";
import { parseLRC, lyricAt } from "./lyrics.js";

const { lines, meta } = parseLRC([
  "[ti:Test Song]",
  "[ar:Tester]",
  "[offset:500]",
  "[00:02.00][00:05.00]hello world",
  "[00:01.00]first line",
  "[00:09.5]", // instrumental break (empty text)
  "not a lyric line",
].join("\n"));

assert.equal(meta.ti, "Test Song");
assert.equal(meta.ar, "Tester");
assert.equal(lines.length, 4); // multi-tag line expands to two entries
assert.deepEqual(lines.map((l) => l.time), [0.5, 1.5, 4.5, 9]); // offset shifts earlier, sorted
assert.equal(lines[1].text, "hello world");
assert.equal(lines[3].text, "");

assert.deepEqual(lyricAt(lines, 0).index, -1);
assert.equal(lyricAt(lines, 0.6).typed, "f"); // 0.1s in -> floor(100/70) = 1 char
assert.equal(lyricAt(lines, 0.85).typed, "first"); // 0.35s in -> 5 chars
assert.equal(lyricAt(lines, 2.5).index, 1);
assert.equal(lyricAt(lines, 30).typed, ""); // instrumental line: nothing to type
assert.equal(lyricAt(lines, 30).index, 3);

console.log("lyrics.test.mjs: all assertions passed");
