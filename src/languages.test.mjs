import assert from "node:assert";
import { LANGUAGES } from "./sunflower/data/languages.ts";

assert.equal(LANGUAGES.length, 117);
assert.deepEqual(LANGUAGES.map((l) => l.id), Array.from({ length: 117 }, (_, i) => i + 1));
assert.equal(LANGUAGES.find((l) => l.id === 1).phrase, "My favourite sister, Aru");
assert.equal(LANGUAGES.filter((l) => l.rtl).length, 9);
assert.deepEqual(
  LANGUAGES.filter((l) => l.rtl).map((l) => l.id),
  [13, 14, 15, 16, 76, 77, 78, 79, 81]
);
for (const l of LANGUAGES) {
  assert.ok(l.phrase.trim().length > 0, `empty phrase for ${l.name}`);
  assert.ok(l.phrase.length <= 40, `phrase too long for ${l.name}: ${l.phrase.length}`);
  assert.ok(!/i love you|i am sorry|babe/i.test(l.phrase), `old phrase left for ${l.name}`);
}

console.log("languages.test.mjs: all assertions passed");
