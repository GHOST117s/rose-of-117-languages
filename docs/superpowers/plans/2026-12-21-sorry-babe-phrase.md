# Apology Phrase ("I am sorry, babe") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Change the sunflower's woven phrase from "I love you" to "I am sorry, babe" in all 117 languages and update all copy that names the phrase.

**Architecture:** Pure content/copy change. The 117 phrase strings live in one data module (`src/sunflower/data/languages.ts`); UI copy lives in `index.html`, `src/main.js`, `src/ui.js`, `src/sunflower/graphics/textAtlas.ts`, `README.md`, `package.json`; `dist/` is a Vite build output. No geometry, shader, timeline, or API changes.

**Tech Stack:** TypeScript data module (imported directly by Node 24 for tests), vanilla JS + Three.js front end, Vite build.

**Spec:** `docs/superpowers/specs/2026-12-21-sorry-babe-phrase-design.md`

## Global Constraints

- `LANGUAGES` keeps exactly 117 entries; `id`, `name`, `fontFamily`, `rtl` stay unchanged (9 entries stay `rtl: true`: ids 13, 14, 15, 16, 76, 77, 78, 79, 81).
- English entry (id 1) phrase is exactly `I am sorry, babe`.
- Every phrase is a natural, grammatical apology to a partner in that language; include a term of endearment where natural; no empty/whitespace-only phrase; max 40 characters per phrase (fits the 4096² glyph atlas and spotlight textures).
- English copy uses `I am sorry, babe` (sentence case, comma).
- Theme copy changes: timeline chip `love` → `sorry`; terminal log `love  no translation needed` → `sorry  no translation needed`; closing quote → `Sorry has no language,` / `yet every language knows how to say it.`; font-preload sample `Love has no language` → `Sorry has no language`.
- Do not touch unrelated uncommitted work (lyrics panel, bouquet/arrange toggle, flower switcher, geometry/shader/style edits).
- `index.html`, `src/main.js`, `src/ui.js` already carry unrelated uncommitted WIP: do NOT `git commit` those files (or any implementation file) as part of this work. Leave implementation changes in the working tree.
- `dist/` is untracked build output: rebuild it, do not commit it.

## Review Focus

- Long or complex-script phrases (Kannada, Telugu, Malayalam, Hindi, Tamil, Urdu) pushing the glyph atlas past 4096² or overflowing spotlight textures — test caps length at 40 chars; atlas overflow warns `Language atlas overflow` in console.
- RTL languages (Arabic, Urdu, Persian, Hebrew, Pashto, Sindhi, Uyghur, Kurdish Sorani, Yiddish) — `rtl` flags and fonts must stay untouched and phrases must read naturally RTL.
- Languages with no direct word for "babe" (e.g., Japanese, Korean, many African/Indigenous languages) — phrase must use a real, natural term of endearment or natural apology phrasing, not a literal English calque.
- Stale English copy left in `dist/` or docs (`index.html`, `main.js` caption template, README, package.json) after changing only `languages.ts`.
- Clobbering unrelated WIP in already-modified files — edit only the exact phrase/copy lines.

---

### Task 1: Replace all 117 phrases and add a data test

**Files:**
- Modify: `src/sunflower/data/languages.ts` (only `phrase` values on lines 14–132)
- Create: `src/languages.test.mjs`

**Interfaces:**
- Consumes: `LANGUAGES` (`LanguageEntry[]`) from `src/sunflower/data/languages.ts`
- Produces: `LANGUAGES` with new `phrase` values; test runnable as `node src/languages.test.mjs`

- [ ] **Step 1: Write the failing test** in `src/languages.test.mjs` (same self-check style as `src/lyrics.test.mjs`):

```js
import assert from "node:assert";
import { LANGUAGES } from "./sunflower/data/languages.ts";

assert.equal(LANGUAGES.length, 117);
assert.deepEqual(LANGUAGES.map((l) => l.id), Array.from({ length: 117 }, (_, i) => i + 1));
assert.equal(LANGUAGES.find((l) => l.id === 1).phrase, "I am sorry, babe");
assert.equal(LANGUAGES.filter((l) => l.rtl).length, 9);
assert.deepEqual(
  LANGUAGES.filter((l) => l.rtl).map((l) => l.id),
  [13, 14, 15, 16, 76, 77, 78, 79, 81]
);
for (const l of LANGUAGES) {
  assert.ok(l.phrase.trim().length > 0, `empty phrase for ${l.name}`);
  assert.ok(l.phrase.length <= 40, `phrase too long for ${l.name}: ${l.phrase.length}`);
  assert.ok(!/i love you/i.test(l.phrase), `old phrase left for ${l.name}`);
}

console.log("languages.test.mjs: all assertions passed");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node src/languages.test.mjs`
Expected: FAIL on English phrase assertion (`'I Love You' !== 'I am sorry, babe'`).

- [ ] **Step 3: Replace every `phrase` value in `src/sunflower/data/languages.ts`** with a natural apology to a partner in that language (English id 1: `I am sorry, babe`; e.g. Hindi `माफ़ करो, जानू`, Tamil `மன்னித்துவிடு, கண்ணா`, Korean `미안해, 자기야`, French `Pardon, mon amour`, Arabic `آسف يا حبيبي`). Keep `id`, `name`, `fontFamily`, `rtl` exactly as-is; keep each phrase ≤ 40 chars and idiomatic; do not translate word-for-word where unnatural.

- [ ] **Step 4: Run test to verify it passes**

Run: `node src/languages.test.mjs`
Expected: `languages.test.mjs: all assertions passed`

### Task 2: Update UI, theme copy, docs, and package description

**Files:**
- Modify: `index.html` (lines 23, 65, 68, 74)
- Modify: `src/main.js` (caption template around line 234)
- Modify: `src/ui.js` (line 32)
- Modify: `src/sunflower/graphics/textAtlas.ts` (line 38)
- Modify: `README.md` (lines 3, 5, 9, 21)
- Modify: `package.json` (line 5 `description`)

**Interfaces:**
- Consumes: nothing from Task 1 except the agreed English wording `I am sorry, babe`
- Produces: no exports; static/template copy only

- [ ] **Step 1: Make exact copy substitutions**

`index.html`:
- `<span data-from="30.0">love</span>` → `<span data-from="30.0">sorry</span>`
- `<div class="spot-mean">= “i love you”</div>` → `<div class="spot-mean">= “I am sorry, babe”</div>`
- `Love has no language,<br />yet every language knows how to express it.` → `Sorry has no language,<br />yet every language knows how to say it.`
- caption `22,186 ways to say <em>“i love you”</em>` → `22,186 ways to say <em>“I am sorry, babe”</em>`

`src/main.js` line 234: template `22,186 ways to say <em>“i love you”</em>` → `22,186 ways to say <em>“I am sorry, babe”</em>`.

`src/ui.js` line 32: `<span class="k">love</span>  no translation needed` → `<span class="k">sorry</span>  no translation needed`.

`src/sunflower/graphics/textAtlas.ts` line 38: sample text `'Love has no language'` → `'Sorry has no language'`.

`README.md`:
- tagline → `**22,186 ways to say "I am sorry, babe". One sunflower. Pure code.**`
- paragraph phrase `"I love you"` (both occurrences on line 5) → `"I am sorry, babe"`
- quote → `> *Sorry has no language, yet every language knows how to say it.*`
- phase table row `| **love** |` → `| **sorry** |`

`package.json` line 5: description → `A 3D sunflower made of 22,186 "I am sorry, babe" phrases in 117 languages, by Sidharth Kumar Samal.`

- [ ] **Step 2: Verify no old phrase or love-framing copy remains in source/docs**

Run: `grep -rn -i "i love you\|love has no language\|no translation needed" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=dist --exclude-dir=out . ; grep -rn 'data-from="30.0">love' index.html`
Expected: no matches (exit 1).

Run: `grep -n "I am sorry, babe" index.html src/main.js README.md package.json`
Expected: matches in all four files.

### Task 3: Rebuild dist and verify built output

**Files:**
- Modify (generated): `dist/` via `npm run build`

**Interfaces:**
- Consumes: Tasks 1 and 2 source changes
- Produces: rebuilt `dist/index.html`, `dist/assets/*`

- [ ] **Step 1: Rebuild**

Run: `npm run build`
Expected: Vite build completes (`built in ...`), no errors.

- [ ] **Step 2: Verify built output carries only the new phrase**

Run: `grep -rn -i "i love you" dist ; grep -rl "I am sorry, babe" dist`
Expected: first grep has no matches; second lists `dist/index.html` and the bundled JS asset.

- [ ] **Step 3: Re-run data test**

Run: `node src/languages.test.mjs`
Expected: `languages.test.mjs: all assertions passed`
