import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "./style.css";

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

import { LANGUAGES } from "./sunflower/data/languages";
import { createLanguageTextAtlas } from "./sunflower/graphics/textAtlas";
import { buildFlowerGeometryBuffers, FLOWERS, FLOWER_IDS, headFaceFrame, flowerHeadStats, PART_HEAD } from "./sunflower/graphics/sunflowerGeometry";
import { createSunflowerMaterial } from "./sunflower/graphics/sunflowerShaders";
import { evaluateTimeline, sampleCameraCurve } from "./sunflower/graphics/timeline";
import { updateUI, buildLog, invalidateLyrics } from "./ui.js";
import { parseLRC } from "./lyrics.js";

// ---------------------------------------------------------------- timeline
// 0 → 20s    bud, stem, bloom, macro and orbit
// 20 → 29.7  "read": the camera zooms onto real words on the head, one language at a time
// 29.7 → 35  pull back to the full sunflower, quote, hold
// then (live page only) explore mode: orbit, zoom, search any language
const SPOT_LANGS = ["Tamil", "Hindi", "Korean", "Arabic", "French"];
const SPOT_START = 20.2;
const SPOT_DUR = 1.9;
const SPOT_END = SPOT_START + SPOT_LANGS.length * SPOT_DUR;
const SUNFLOWER_END = 20.0; // sunflower animation is fully settled by here
const DURATION = 35.0;

const QS = new URLSearchParams(location.search);
const RENDER_MODE = QS.has("render");
const FULL = !RENDER_MODE && !QS.has("reel");
const MOBILE_MQ = window.matchMedia("(max-width: 720px), (max-height: 500px)");
const isMobile = () => MOBILE_MQ.matches;
if (RENDER_MODE) document.body.classList.add("render");
if (FULL) document.body.classList.add("full");

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const k = clamp01((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

// ---------------------------------------------------------------- spotlight phrases
function phraseTexture(lang) {
  const fs = 150;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  ctx.font = `500 ${fs}px ${lang.fontFamily}`;
  const textW = Math.ceil(ctx.measureText(lang.phrase).width);
  const padX = 260, H = Math.round(fs * 3.0);
  c.width = textW + padX * 2; c.height = H;
  // soft dark backing so the phrase reads over the bright head
  ctx.filter = "blur(46px)";
  ctx.fillStyle = "rgba(6, 1, 4, 0.9)";
  ctx.fillRect(padX * 0.55, H * 0.2, c.width - padX * 1.1, H * 0.6);
  ctx.filter = "none";
  ctx.font = `500 ${fs}px ${lang.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = lang.rtl ? "rtl" : "ltr";
  ctx.shadowColor = "rgba(245, 181, 27, 1)";
  ctx.shadowBlur = 34;
  ctx.fillStyle = "#fff";
  ctx.fillText(lang.phrase, c.width / 2, H * 0.53);
  ctx.shadowBlur = 0;
  ctx.fillText(lang.phrase, c.width / 2, H * 0.53);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { tex, aspect: c.width / H, textFrac: textW / c.width, textH: (fs * 1.25) / H };
}

// Builds a glowing phrase on a real word of `langIndex`, preferring disk florets near azimuth `wantAz` (head-local).
function makeSpot(metadata, flowerGroup, langIndex, wantAz, cfg) {
  const lang = LANGUAGES[langIndex];
  // Head face after full bloom, derived from the flower's own nod tilt.
  const face = headFaceFrame(cfg);
  const diskR = cfg.disk.radius;
  const pick = (strict) => {
    let best = null, bestScore = -Infinity;
    for (const m of metadata) {
      if (m.languageIndex !== langIndex) continue;
      const p = m.bloomPos;
      let d = Math.abs(Math.atan2(p.z, p.x) - wantAz) % (Math.PI * 2);
      if (d > Math.PI) d = Math.PI * 2 - d;
      let score;
      if (strict) {
        // Prefer a real disk floret mid-disk: dark backdrop, phrase fits within the disk.
        if (m.partType !== PART_HEAD) continue;
        const dc = p.distanceTo(face.centre);
        if (dc < Math.min(0.12, diskR * 0.4) || dc > diskR * 1.15) continue;
        score = -Math.abs(dc - diskR * 0.6) * 2 - d * 0.7;
      } else {
        if (m.partType !== PART_HEAD) continue;
        score = Math.hypot(p.x, p.z) * 0.8 + p.y * 0.3 - d * 0.7;
      }
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  };
  const best = pick(true) || pick(false) || new THREE.Vector3(1, 0.5, 0);
  // Face the nodding head: mostly the tilted face normal, biased to the spot's radial side.
  const radial = new THREE.Vector3(best.x, 0, best.z);
  if (radial.lengthSq() < 1e-6) radial.set(1, 0, 0);
  radial.normalize();
  const normal = radial.multiplyScalar(0.3).add(face.normal).normalize();
  const { tex, aspect, textFrac, textH } = phraseTexture(lang);
  // text spans 0.5 units wide, unless it is short and would get too tall
  let tw = 0.5;
  const th = (tw / textFrac / aspect) * textH;
  if (th > 0.15) tw *= 0.15 / th;
  const w = tw / textFrac, h = w / aspect;
  const frame = tw / 0.43; // camera distance that fills ~70% of the width
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, color: new THREE.Color("#fff3c4"), opacity: 0 }),
  );
  mesh.position.copy(best).addScaledVector(normal, 0.05);
  mesh.lookAt(mesh.position.clone().add(normal));
  mesh.renderOrder = 10;
  mesh.visible = false;
  flowerGroup.add(mesh);
  return { lang, langIndex, mesh, normal, frame };
}

// ---------------------------------------------------------------- scene
async function init() {
  const vp = document.getElementById("viewport");
  const size = () => [vp.clientWidth, vp.clientHeight];
  let [W, H] = size();
  const canvas = document.getElementById("gl");

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0a0803");
  const camera = new THREE.PerspectiveCamera(42, W / H, 0.02, 80);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: RENDER_MODE, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(W, H, false);
  renderer.setClearColor(new THREE.Color("#0a0803"), 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;

  const composer = new EffectComposer(renderer);
  composer.renderTarget1.samples = 4; // MSAA: without it, macro text edges crawl during Read
  composer.renderTarget2.samples = 4;
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.24, 0.45, 0.62);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  const flowerGroup = new THREE.Group();
  scene.add(flowerGroup);

  const atlas = await createLanguageTextAtlas(renderer);
  const plane = new THREE.PlaneGeometry(1, 1);
  const mkGeom = (buf) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = plane.index;
    g.setAttribute("position", plane.getAttribute("position"));
    g.setAttribute("uv", plane.getAttribute("uv"));
    g.instanceCount = buf.count;
    const set = (n, a, k) => g.setAttribute(n, new THREE.InstancedBufferAttribute(a, k));
    set("aUvRect", buf.uvRect, 4);
    set("aScatterPosScale", buf.scatterPosScale, 4);
    set("aBudPosAspect", buf.budPosAspect, 4);
    set("aBudRot", buf.budRot, 4);
    set("aBloomPosLayer", buf.bloomPosLayer, 4);
    set("aBloomRot", buf.bloomRot, 4);
    set("aColorPart", buf.colorPart, 4);
    set("aBudColorSeed", buf.budColorSeed, 4);
    set("aTiming", buf.timing, 2);
    return g;
  };
  const material = createSunflowerMaterial(atlas.texture);

  let data = null;
  let baseMesh = null;
  let headMesh = null;
  let spots = [];
  let lyricLines = [];
  let currentCfg = FLOWERS.sunflower;
  let focus = null;        // spot currently focused in explore mode
  const searchCache = new Map();

  // Arrangement: single | bouquet. Clones of the other flower types share
  // the main material, so they gather/bloom in sync for free.
  let arrangement = QS.get("arrange") === "bouquet" ? "bouquet" : "single";
  let cloneGroup = null;
  let cloneWrappers = [];
  const STEM_BOTTOM_Y = -3.32;

  const flowerBar = document.getElementById("flowers");
  flowerBar.innerHTML = FLOWER_IDS.map((id) => `<button data-flower="${id}" title="${FLOWERS[id].label}">${FLOWERS[id].emoji}</button>`).join("");

  // Rebuilds the whole flower from the shared surface with `id`'s parameters.
  function applyFlower(id) {
    currentCfg = FLOWERS[id] || FLOWERS.sunflower;
    if (baseMesh) {
      flowerGroup.remove(baseMesh, headMesh);
      baseMesh.geometry.dispose();
      headMesh.geometry.dispose();
    }
    for (const s of spots) {
      flowerGroup.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.map.dispose();
      s.mesh.material.dispose();
    }
    spots = [];
    searchCache.clear();
    if (focus) { focus.mesh.visible = false; focus = null; }
    disposeClones();

    data = buildFlowerGeometryBuffers(atlas.entries, currentCfg);
    baseMesh = new THREE.Mesh(mkGeom(data.base), material);
    headMesh = new THREE.Mesh(mkGeom(data.head), material);
    baseMesh.frustumCulled = headMesh.frustumCulled = false;
    baseMesh.renderOrder = 0;
    headMesh.renderOrder = 1;
    flowerGroup.add(baseMesh, headMesh);

    spots = SPOT_LANGS.map((name, i) => {
      const s = makeSpot(data.metadata, flowerGroup, LANGUAGES.findIndex((l) => l.name === name), 0.9 + i * 1.25, currentCfg);
      s.start = SPOT_START + i * SPOT_DUR;
      return s;
    });
    if (arrangement === "bouquet") ensureClones();
    refreshLog();

    material.uniforms.uHeadTint.value.set(currentCfg.accent);
    document.documentElement.style.setProperty("--gold", currentCfg.accent);
    document.title = `${currentCfg.label} of 117 Languages`;
    document.getElementById("favicon").href = `data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>${currentCfg.emoji}</text></svg>`;
    document.getElementById("caption").innerHTML = `22,186 ways to say <em>“My favourite sister, Aru”</em><br /><span>one ${currentCfg.label.toLowerCase()} · 117 languages · pure code</span>`;
    flowerBar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.flower === currentCfg.id));
  }

  applyFlower(FLOWERS[QS.get("flower")] ? QS.get("flower") : "sunflower");
  flowerBar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.flower === currentCfg.id) return;
    applyFlower(b.dataset.flower);
    replay();
  });
  // (mobile sheet closes via replay/closeMobileSheets)

  function refreshLog() {
    buildLog(spots.map((s) => s.lang), SPOT_START, SPOT_DUR, SPOT_END + 0.3,
      { label: currentCfg.label, rayCount: flowerHeadStats(currentCfg).rayCount, arrange: arrangement });
  }

  // Builds one clone of every other flower type around the main flower.
  function ensureClones() {
    if (cloneGroup) return;
    cloneGroup = new THREE.Group();
    cloneWrappers = [];
    for (const id of FLOWER_IDS) {
      if (id === currentCfg.id) continue;
      const d = buildFlowerGeometryBuffers(atlas.entries, FLOWERS[id]);
      const inner = new THREE.Group();
      const bm = new THREE.Mesh(mkGeom(d.base), material);
      const hm = new THREE.Mesh(mkGeom(d.head), material);
      bm.frustumCulled = hm.frustumCulled = false;
      inner.add(bm, hm);
      const wrap = new THREE.Group();
      wrap.add(inner);
      wrap.userData.inner = inner;
      cloneWrappers.push(wrap);
      cloneGroup.add(wrap);
    }
    flowerGroup.add(cloneGroup);
    layoutClones();
  }

  function disposeClones() {
    if (!cloneGroup) return;
    flowerGroup.remove(cloneGroup);
    cloneGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && o.material.isMeshBasicMaterial) o.material.dispose();
    });
    cloneGroup = null;
    cloneWrappers = [];
  }

  function layoutClones() {
    if (!cloneGroup) return;
    cloneWrappers.forEach((wrap, i) => {
      const inner = wrap.userData.inner;
      const n = cloneWrappers.length;
      const f = n > 1 ? i / (n - 1) : 0.5; // fan evenly across however many clones exist
      wrap.position.set(0, STEM_BOTTOM_Y, 0);
      wrap.rotation.set(Math.sin(i * 2.3) * 0.16, Math.cos(i * 1.7) * 0.45, -0.55 + 1.1 * f);
      wrap.scale.setScalar(n > 4 ? 0.78 : 0.94);
      inner.position.set(0, -STEM_BOTTOM_Y, 0);
    });
  }

  const arrangeBar = document.getElementById("arrange");
  function applyArrangement(next) {
    arrangement = next;
    arrangeBar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.arrange === arrangement));
    if (arrangement === "single") disposeClones();
    else { ensureClones(); layoutClones(); }
    refreshLog();
  }
  arrangeBar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.dataset.arrange === arrangement) return;
    applyArrangement(b.dataset.arrange);
    replay();
  });
  applyArrangement(arrangement); // sync buttons with any ?arrange= param

  // Pulls the framing camera back so wider arrangements fit the hero shot.
  function frameView(pos, target) {
    if (arrangement === "bouquet") pos.multiplyScalar(1.35);
  }

  const desiredPos = new THREE.Vector3(), desiredTarget = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const wp = new THREE.Vector3(), wn = new THREE.Vector3();
  let lastT = null;

  const setFov = (fov) => { if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } };
  const fovAt = (t) => 30 + 12 * smooth(6.0, 9.0, t) - 8 * smooth(SPOT_END, SPOT_END + 2.5, t) + (FULL ? 4 : 0);
  const headRotAt = (t) => (t >= 16.5 ? Math.sin((t - 16.5) * 0.25) * 0.18 : Math.sin(t * 0.25) * 0.03); // gentle sway: keep the face to camera

  function setUniforms(t, snap) {
    const u = material.uniforms;
    u.uTime.value = t;
    u.uGatherProgress.value = snap.gatherProgress;
    u.uStemProgress.value = snap.stemProgress;
    u.uBloomProgress.value = snap.bloomProgress;
    u.uMacroDim.value = snap.macroDim;
  }

  // ---- the scripted reel (also used frame by frame for the MP4 export)
  function renderAt(t) {
    const snap = evaluateTimeline(Math.min(t, SUNFLOWER_END));
    setUniforms(t, snap);
    flowerGroup.rotation.y = headRotAt(t);
    flowerGroup.updateMatrixWorld(true);

    let follow = 5.8; // damping rate
    let spotInfo = null;
    if (t < SUNFLOWER_END) {
      sampleCameraCurve(t, desiredPos, desiredTarget);
      frameView(desiredPos, desiredTarget);
    } else if (t < SPOT_END) {
      const i = Math.min(spots.length - 1, Math.floor((t - SPOT_START) / SPOT_DUR));
      const s = spots[Math.max(0, i)];
      const local = clamp01((t - s.start) / SPOT_DUR);
      s.mesh.getWorldPosition(wp);
      wn.copy(s.normal).transformDirection(flowerGroup.matrixWorld);
      const dist = s.frame * (1.12 - 0.2 * smooth(0, 1, local));
      desiredPos.copy(wp).addScaledVector(wn, dist).add(new THREE.Vector3(0, 0.04, 0));
      desiredTarget.copy(wp);
      follow = 3.6;
    } else {
      sampleCameraCurve(25, desiredPos, desiredTarget);
      frameView(desiredPos, desiredTarget);
      follow = 1.7;
    }

    for (const s of spots) {
      const a = smooth(s.start - 0.15, s.start + 0.45, t) * (1 - smooth(s.start + SPOT_DUR - 0.35, s.start + SPOT_DUR + 0.05, t));
      s.mesh.visible = a > 0.001;
      s.mesh.material.opacity = a;
      s.mesh.scale.setScalar(0.85 + 0.15 * a);
      if (a > 0.001 && (!spotInfo || a > spotInfo.alpha)) spotInfo = { ...s.lang, alpha: a };
    }

    const dt = lastT === null ? -1 : t - lastT;
    if (dt <= 0 || dt > 0.25) {
      camera.position.copy(desiredPos);
      lookAt.copy(desiredTarget);
    } else {
      const k = 1.0 - Math.exp(-dt * follow);
      camera.position.lerp(desiredPos, k);
      lookAt.lerp(desiredTarget, k);
    }
    lastT = t;
    setFov(fovAt(t));
    camera.lookAt(lookAt);

    composer.render();
    updateUI(t, snap, DURATION, { spot: spotInfo, quote: smooth(SPOT_END + 1.0, SPOT_END + 2.4, t), lyrics: lyricLines });
  }

  window.renderAt = renderAt;
  window.DURATION = DURATION;

  if (RENDER_MODE) {
    renderAt(0);
    window.__ready = true;
    return;
  }

  // ================================================================ live page
  const fit = () => {
    if (FULL) {
      [W, H] = size();
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.setSize(W, H, false);
      composer.setSize(W, H);
      bloomPass.setSize(W, H);
    } else {
      const s = Math.min(window.innerWidth / 720, window.innerHeight / 1280);
      document.getElementById("stage").style.transform = `scale(${s})`;
    }
  };
  fit();
  window.addEventListener("resize", fit);
  window.addEventListener("orientationchange", fit);
  window.visualViewport?.addEventListener("resize", fit);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 0.35;
  controls.maxDistance = 24;
  controls.enabled = false;

  let mode = "intro"; // intro | explore
  let start = performance.now();
  let quoteFade = 1;
  const settledSnap = evaluateTimeline(SUNFLOWER_END);
  let flying = false;
  const flyPos = new THREE.Vector3(), flyTarget = new THREE.Vector3();

  const ui = {
    skip: document.getElementById("skip"),
    replay: document.getElementById("replay"),
    fs: document.getElementById("fs"),
    overview: document.getElementById("overview"),
    explore: document.getElementById("explore"),
    q: document.getElementById("q"),
    results: document.getElementById("results"),
    lyricsBtn: document.getElementById("lyricsBtn"),
    lrcFile: document.getElementById("lrcFile"),
    lyricsPanel: document.getElementById("lyricsPanel"),
    lyricsTitle: document.getElementById("lyricsTitle"),
    lyricsClose: document.getElementById("lyricsClose"),
    lyricsUpload: document.getElementById("lyricsUpload"),
    mNav: document.getElementById("mNav"),
    mBackdrop: document.getElementById("mBackdrop"),
    mSkip: document.getElementById("mSkip"),
    bgm: document.getElementById("bgm"),
    music: document.getElementById("music"),
  };

  // ---- background music: loop the track; unlock on first gesture if autoplay is blocked
  const bgm = ui.bgm;
  bgm.volume = 0.35;
  let musicOn = true;
  const UNLOCK_EVENTS = ["pointerdown", "mousedown", "touchstart", "touchend", "click", "keydown"];
  let armed = false;
  const disarmAutoplay = () => {
    if (!armed) return;
    armed = false;
    for (const t of UNLOCK_EVENTS) window.removeEventListener(t, armAutoplay, true);
  };
  const armAutoplay = (e) => {
    if (e?.target instanceof Element && e.target.closest("#music")) return;
    if (!musicOn || !bgm.paused) { disarmAutoplay(); return; }
    bgm.play().then(() => {
      disarmAutoplay();
      ui.music.classList.remove("needs-tap");
    }).catch(() => {});
  };
  const armAll = () => {
    if (armed) return;
    armed = true;
    for (const t of UNLOCK_EVENTS) window.addEventListener(t, armAutoplay, true);
  };
  const syncMusicBtn = () => {
    ui.music.textContent = musicOn ? "♫" : "♪";
    ui.music.title = musicOn ? "music on" : "music off";
    ui.music.setAttribute("aria-pressed", String(musicOn));
  };
  const playMusic = () => {
    if (musicOn && bgm.paused) bgm.play().then(disarmAutoplay).catch(() => {});
  };
  bgm.addEventListener("play", syncMusicBtn);
  bgm.addEventListener("playing", () => ui.music.classList.remove("needs-tap"));
  bgm.addEventListener("pause", syncMusicBtn);
  syncMusicBtn();
  armAll();
  bgm.play().then(disarmAutoplay).catch(() => {
    if (!musicOn) return;
    ui.music.classList.add("needs-tap");
    ui.music.title = "tap anywhere to start music";
  });
  ui.music.addEventListener("click", () => {
    ui.music.classList.remove("needs-tap");
    if (bgm.paused) { musicOn = true; playMusic(); }
    else { musicOn = false; bgm.pause(); }
    syncMusicBtn();
  });

  // ---- mobile HUD: bottom-sheet tabs (explore / flowers / lyrics)
  let mobileSheet = null;
  function syncMobileNav() {
    ui.mNav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.mact === mobileSheet));
  }
  function setMobileSheet(name) {
    if (mobileSheet === "lyrics" && name !== "lyrics") ui.lyricsPanel.hidden = true;
    mobileSheet = name;
    document.body.classList.toggle("m-open-explore", name === "explore");
    document.body.classList.toggle("m-open-flowers", name === "flowers");
    document.body.classList.toggle("m-open-lyrics", name === "lyrics");
    if (name === "lyrics") ui.lyricsPanel.hidden = false;
    ui.q.blur();
    syncMobileNav();
  }
  function closeMobileSheets() { if (mobileSheet) setMobileSheet(null); }

  function enterExplore() {
    if (mode === "explore") return;
    playMusic();
    closeMobileSheets();
    mode = "explore";
    // settle the scene in its final state, but glide the camera there instead of jumping
    const p0 = camera.position.clone(), l0 = lookAt.clone();
    renderAt(DURATION);
    for (const s of spots) s.mesh.visible = false;
    camera.position.copy(p0);
    controls.target.copy(l0);
    camera.lookAt(l0);
    sampleCameraCurve(25, desiredPos, desiredTarget);
    frameView(desiredPos, desiredTarget);
    flyTo(desiredPos, desiredTarget);
    document.body.classList.add("exploring");
    if (!isMobile()) ui.q.focus({ preventScroll: true });
  }

  function replay() {
    playMusic();
    closeMobileSheets();
    if (focus) { focus.mesh.visible = false; focus = null; }
    mode = "intro";
    flying = false;
    controls.enabled = false;
    document.body.classList.remove("exploring");
    start = performance.now();
    lastT = null;
    quoteFade = 1;
  }

  function flyTo(pos, target) {
    flyPos.copy(pos);
    flyTarget.copy(target);
    flying = true;
    controls.enabled = false;
  }

  function overview() {
    if (focus) focus.mesh.visible = false;
    focus = null;
    sampleCameraCurve(25, desiredPos, desiredTarget);
    frameView(desiredPos, desiredTarget);
    flyTo(desiredPos, desiredTarget);
  }

  function focusLanguage(langIndex) {
    if (mode !== "explore") enterExplore();
    closeMobileSheets();
    if (focus) focus.mesh.visible = false;
    // choose a word on the side of the sunflower currently facing the camera, for a short flight
    const local = flowerGroup.worldToLocal(camera.position.clone());
    const wantAz = Math.atan2(local.z, local.x);
    const key = `${langIndex}:${Math.round(wantAz * 2)}`;
    let s = searchCache.get(key);
    if (!s) { s = makeSpot(data.metadata, flowerGroup, langIndex, wantAz, currentCfg); searchCache.set(key, s); }
    focus = s;
    s.mesh.visible = true;
    s.mesh.material.opacity = 0;
    s.mesh.getWorldPosition(wp);
    wn.copy(s.normal).transformDirection(flowerGroup.matrixWorld);
    flyTo(wp.clone().addScaledVector(wn, s.frame * 1.05).add(new THREE.Vector3(0, 0.04, 0)), wp.clone());
    ui.results.innerHTML = "";
    ui.q.value = s.lang.name;
    ui.q.blur();
  }

  // ---- search
  let active = 0;
  function renderResults() {
    const q = fold(ui.q.value.trim());
    if (!q) { ui.results.innerHTML = ""; return; }
    const hits = LANGUAGES.map((l, i) => ({ l, i }))
      .filter(({ l }) => fold(l.name).includes(q) || fold(l.phrase).includes(q))
      .sort((a, b) => fold(a.l.name).indexOf(q) - fold(b.l.name).indexOf(q))
      .slice(0, 7);
    active = Math.min(active, Math.max(0, hits.length - 1));
    ui.results.innerHTML = hits.length
      ? hits.map(({ l, i }, k) => `<button data-i="${i}" class="${k === active ? "act" : ""}"><span>${l.name}</span><em style="font-family:${l.fontFamily.replace(/"/g, "'")}" dir="${l.rtl ? "rtl" : "ltr"}">${l.phrase}</em></button>`).join("")
      : `<div class="none">no language found</div>`;
  }
  ui.q.addEventListener("input", () => { active = 0; renderResults(); });
  ui.q.addEventListener("focus", renderResults);
  ui.q.addEventListener("keydown", (e) => {
    const btns = [...ui.results.querySelectorAll("button")];
    if (e.key === "ArrowDown") { active = Math.min(btns.length - 1, active + 1); renderResults(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(0, active - 1); renderResults(); e.preventDefault(); }
    else if (e.key === "Enter" && btns[active]) focusLanguage(+btns[active].dataset.i);
    else if (e.key === "Escape") { ui.q.value = ""; ui.results.innerHTML = ""; ui.q.blur(); overview(); }
    e.stopPropagation();
  });
  ui.results.addEventListener("pointerdown", (e) => {
    const b = e.target.closest("button");
    if (b) { e.preventDefault(); focusLanguage(+b.dataset.i); }
  });

  const canFullscreen = typeof document.documentElement.requestFullscreen === "function";
  if (!canFullscreen) {
    ui.fs.style.display = "none";
    const mFull = ui.mNav.querySelector('[data-mact="fullscreen"]');
    if (mFull) mFull.style.display = "none";
  }
  ui.skip.addEventListener("click", enterExplore);
  ui.replay.addEventListener("click", replay);
  ui.overview.addEventListener("click", overview);
  ui.fs.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch?.(() => {});
  });
  ui.lyricsBtn.addEventListener("click", () => ui.lrcFile.click());
  ui.mSkip.addEventListener("click", enterExplore);
  ui.lyricsUpload.addEventListener("click", () => ui.lrcFile.click());
  ui.mNav.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const act = b.dataset.mact;
    if (act === "explore" || act === "flowers" || act === "lyrics") setMobileSheet(mobileSheet === act ? null : act);
    else if (act === "overview") { closeMobileSheets(); overview(); }
    else if (act === "replay") { closeMobileSheets(); replay(); }
    else if (act === "fullscreen") ui.fs.click();
  });
  ui.mBackdrop.addEventListener("click", closeMobileSheets);
  document.querySelectorAll("[data-close-sheet]").forEach((b) => b.addEventListener("click", closeMobileSheets));
  ui.lrcFile.addEventListener("change", async () => {
    const f = ui.lrcFile.files?.[0];
    if (!f) return;
    const parsed = parseLRC(await f.text());
    lyricLines = parsed.lines;
    invalidateLyrics();
    ui.lyricsTitle.textContent = [parsed.meta.ar, parsed.meta.ti].filter(Boolean).join(" — ") || f.name;
    if (isMobile()) setMobileSheet("lyrics");
    else ui.lyricsPanel.hidden = false;
    ui.lrcFile.value = "";
  });
  ui.lyricsClose.addEventListener("click", () => { if (mobileSheet === "lyrics") setMobileSheet(null); else ui.lyricsPanel.hidden = true; });
  window.addEventListener("keydown", (e) => {
    if (e.target === ui.q) return;
    if (e.code === "Space") { e.preventDefault(); replay(); }
    else if (e.key === "f" || e.key === "F") ui.fs.click();
    else if (e.key === "Escape") overview();
    else if (e.key === "/" || (mode === "explore" && e.key.length === 1 && /\p{L}/u.test(e.key))) {
      if (mode !== "explore") enterExplore();
      ui.q.focus();
      if (e.key === "/") e.preventDefault();
    }
  });

  // ---- frame loop
  let prev = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (mode === "intro") {
      const t = (now - start) / 1000;
      if (t >= DURATION) enterExplore();
      else renderAt(t);
    }
    if (mode === "explore") {
      const t = DURATION + (now - start) / 1000; // keeps the shader shimmer alive
      setUniforms(t, settledSnap);
      if (flying) {
        const k = 1 - Math.exp(-dt * 3.2);
        camera.position.lerp(flyPos, k);
        controls.target.lerp(flyTarget, k);
        camera.lookAt(controls.target);
        if (camera.position.distanceTo(flyPos) < 0.01 && controls.target.distanceTo(flyTarget) < 0.01) {
          flying = false;
          controls.enabled = true;
        }
      } else controls.update();


      if (focus) focus.mesh.material.opacity = Math.min(1, focus.mesh.material.opacity + dt * 2.5);
      quoteFade = Math.max(0, quoteFade - dt * 0.8);
      setFov(fovAt(DURATION));
      composer.render();
      updateUI(DURATION, settledSnap, DURATION, {
        spot: focus ? { ...focus.lang, alpha: focus.mesh.material.opacity } : null,
        quote: focus ? 0 : quoteFade,
        lyrics: lyricLines, lyricsT: t,
      });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

init();
