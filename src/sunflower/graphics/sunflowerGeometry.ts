import * as THREE from 'three';
import type { PhraseAtlasEntry } from './textAtlas';

export const RAY_INSTANCES = 6500;
export const DISK_INSTANCES = 12700;
export const HEAD_INSTANCES = RAY_INSTANCES + DISK_INSTANCES; // 19,200 exact
export const BRACT_INSTANCES = 650;
export const STEM_INSTANCES = 1236;
export const LEAF_INSTANCES = 1100;
export const BASE_INSTANCES = BRACT_INSTANCES + STEM_INSTANCES + LEAF_INSTANCES; // 2,986 exact
export const TOTAL_INSTANCES = HEAD_INSTANCES + BASE_INSTANCES; // 22,186 exact

export const PART_HEAD = 0.0;
export const PART_BRACT = 1.0;
export const PART_STEM = 2.0;
export const PART_LEAF = 3.0;

export interface FlowerInstanceMetadata {
  languageIndex: number;
  partType: number;
  bloomPos: THREE.Vector3;
}

export interface PackedAttributeBuffers {
  count: number;
  uvRect: Float32Array;
  scatterPosScale: Float32Array;
  budPosAspect: Float32Array;
  budRot: Float32Array;
  bloomPosLayer: Float32Array;
  bloomRot: Float32Array;
  colorPart: Float32Array;
  budColorSeed: Float32Array;
  timing: Float32Array;
}

export interface FlowerGeometryData {
  base: PackedAttributeBuffers;
  head: PackedAttributeBuffers;
  metadata: FlowerInstanceMetadata[];
}

function createBufferSet(count: number): PackedAttributeBuffers {
  return {
    count,
    uvRect: new Float32Array(count * 4),
    scatterPosScale: new Float32Array(count * 4),
    budPosAspect: new Float32Array(count * 4),
    budRot: new Float32Array(count * 4),
    bloomPosLayer: new Float32Array(count * 4),
    bloomRot: new Float32Array(count * 4),
    colorPart: new Float32Array(count * 4),
    budColorSeed: new Float32Array(count * 4),
    timing: new Float32Array(count * 2),
  };
}

function createRng(seed = 137508) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Stem, bract & leaf greens
const C_GREEN_DEEP = new THREE.Color('#065f46');
const C_GREEN_EMERALD = new THREE.Color('#10b981');
const C_GREEN_BRIGHT = new THREE.Color('#34d399');
const C_GREEN_MINT = new THREE.Color('#6ee7b7');
const C_GREEN_PALE = new THREE.Color('#a7f3d0');

// ---------------------------------------------------------------- flower variants
// Every flower re-parameterizes the same head surface (ray petals + Fibonacci disk),
// so each variant keeps the exact 22,186-instance budget the atlas and counters assume.
export interface FlowerPalette {
  rayBase: THREE.Color; rayDeep: THREE.Color; rayMid: THREE.Color; rayBright: THREE.Color; rayTip: THREE.Color; rayPale: THREE.Color;
  diskCore: THREE.Color; diskMid: THREE.Color; diskOuter: THREE.Color; diskRim: THREE.Color; pollen: THREE.Color;
  budRayDeep: THREE.Color; budRayMid: THREE.Color; budRayLight: THREE.Color; budDiskDeep: THREE.Color; budDiskMid: THREE.Color;
}

export interface FlowerConfig {
  id: string;
  label: string;
  emoji: string;
  accent: string; // UI accent color
  headTilt: [number, number]; // nod angle (rad) at bud -> full bloom
  disk: { radius: number; rise: number };
  rays: {
    count: number; jitter: number;
    baseRadius: [number, number]; width: [number, number]; height: [number, number];
    budTilt: [number, number]; bloomTilt: [number, number];
    cupDepth: [number, number]; curlBack: [number, number]; cornerCurl: [number, number];
    notch?: number; twist?: number; layered?: boolean; spike?: boolean;
  };
  palette: FlowerPalette;
}

const c = (hex: string) => new THREE.Color(hex);

export const FLOWERS: Record<string, FlowerConfig> = {
  sunflower: {
    id: 'sunflower', label: 'Sunflower', emoji: '🌻', accent: '#f5b51b',
    headTilt: [0.35, 0.98],
    disk: { radius: 0.52, rise: 0.19 },
    rays: {
      count: 34, jitter: 0.04,
      baseRadius: [0.42, 0.47], width: [0.34, 0.42], height: [0.95, 1.15],
      budTilt: [0.10, 0.18], bloomTilt: [1.25, 1.5],
      cupDepth: [0.03, 0.06], curlBack: [0.04, 0.22], cornerCurl: [0.02, 0.08],
    },
    palette: {
      rayBase: c('#f59e0b'), rayDeep: c('#d97706'), rayMid: c('#fbbf24'), rayBright: c('#facc15'), rayTip: c('#fde047'), rayPale: c('#fef3c7'),
      diskCore: c('#3a1c05'), diskMid: c('#5d2d0a'), diskOuter: c('#7c3f0e'), diskRim: c('#92400e'), pollen: c('#facc15'),
      budRayDeep: c('#7c5a10'), budRayMid: c('#d97506'), budRayLight: c('#fbbf24'), budDiskDeep: c('#3a2407'), budDiskMid: c('#8a5a16'),
    },
  },
  daisy: {
    id: 'daisy', label: 'Daisy', emoji: '🌼', accent: '#f8fafc',
    headTilt: [0.3, 0.95],
    disk: { radius: 0.3, rise: 0.18 },
    rays: {
      count: 30, jitter: 0.05,
      baseRadius: [0.26, 0.32], width: [0.13, 0.17], height: [1.25, 1.45],
      budTilt: [0.08, 0.14], bloomTilt: [1.45, 1.62],
      cupDepth: [0.015, 0.03], curlBack: [0.12, 0.3], cornerCurl: [0.01, 0.03],
    },
    palette: {
      rayBase: c('#e2e8f0'), rayDeep: c('#cbd5e1'), rayMid: c('#f8fafc'), rayBright: c('#ffffff'), rayTip: c('#fffbeb'), rayPale: c('#ffffff'),
      diskCore: c('#a16207'), diskMid: c('#ca8a04'), diskOuter: c('#eab308'), diskRim: c('#facc15'), pollen: c('#fde047'),
      budRayDeep: c('#64748b'), budRayMid: c('#cbd5e1'), budRayLight: c('#ffffff'), budDiskDeep: c('#854d0e'), budDiskMid: c('#facc15'),
    },
  },
  rose: {
    id: 'rose', label: 'Rose', emoji: '🌹', accent: '#fb7185',
    headTilt: [0.15, 0.4],
    disk: { radius: 0.14, rise: 0.34 },
    rays: {
      count: 34, jitter: 0.18, layered: true,
      baseRadius: [0.05, 0.42], width: [0.5, 0.68], height: [0.45, 1.15],
      budTilt: [0.08, 0.2], bloomTilt: [0.25, 1.15],
      cupDepth: [0.12, 0.2], curlBack: [0.05, 0.2], cornerCurl: [0.02, 0.06],
    },
    palette: {
      rayBase: c('#9f1239'), rayDeep: c('#881337'), rayMid: c('#e11d48'), rayBright: c('#fb7185'), rayTip: c('#fda4af'), rayPale: c('#fecdd3'),
      diskCore: c('#4c0519'), diskMid: c('#881337'), diskOuter: c('#be123c'), diskRim: c('#fb7185'), pollen: c('#fecdd3'),
      budRayDeep: c('#6b1028'), budRayMid: c('#be123c'), budRayLight: c('#fb7185'), budDiskDeep: c('#3b0413'), budDiskMid: c('#881337'),
    },
  },
  tulip: {
    id: 'tulip', label: 'Tulip', emoji: '🌷', accent: '#f472b6',
    headTilt: [0.08, 0.2],
    disk: { radius: 0.24, rise: 0.38 },
    rays: {
      count: 6, jitter: 0.06,
      baseRadius: [0.16, 0.24], width: [0.6, 0.74], height: [1.2, 1.4],
      budTilt: [0.05, 0.1], bloomTilt: [0.38, 0.55],
      cupDepth: [0.14, 0.22], curlBack: [0.02, 0.06], cornerCurl: [0.01, 0.03],
    },
    palette: {
      rayBase: c('#be185d'), rayDeep: c('#9d174d'), rayMid: c('#ec4899'), rayBright: c('#f472b6'), rayTip: c('#fbcfe8'), rayPale: c('#fdf2f8'),
      diskCore: c('#d97706'), diskMid: c('#fde68a'), diskOuter: c('#fbbf24'), diskRim: c('#f59e0b'), pollen: c('#fef9c3'),
      budRayDeep: c('#7c1d4a'), budRayMid: c('#db2777'), budRayLight: c('#f9a8d4'), budDiskDeep: c('#b45309'), budDiskMid: c('#fde68a'),
    },
  },
  lotus: {
    id: 'lotus', label: 'Lotus', emoji: '🪷', accent: '#fda4af',
    headTilt: [0.2, 0.6],
    disk: { radius: 0.3, rise: 0.18 },
    rays: {
      count: 10, jitter: 0.1,
      baseRadius: [0.24, 0.4], width: [0.62, 0.78], height: [1.0, 1.2],
      budTilt: [0.1, 0.15], bloomTilt: [0.9, 1.15],
      cupDepth: [0.1, 0.16], curlBack: [0.03, 0.1], cornerCurl: [0.02, 0.05],
    },
    palette: {
      rayBase: c('#f472b6'), rayDeep: c('#db2777'), rayMid: c('#fbcfe8'), rayBright: c('#fdf2f8'), rayTip: c('#ffffff'), rayPale: c('#ffffff'),
      diskCore: c('#b45309'), diskMid: c('#f59e0b'), diskOuter: c('#fbbf24'), diskRim: c('#fde68a'), pollen: c('#fef9c3'),
      budRayDeep: c('#be185d'), budRayMid: c('#f9a8d4'), budRayLight: c('#fff1f2'), budDiskDeep: c('#92400e'), budDiskMid: c('#fbbf24'),
    },
  },
  cherry: {
    id: 'cherry', label: 'Cherry Blossom', emoji: '🌸', accent: '#f9a8d4',
    headTilt: [0.25, 0.75],
    disk: { radius: 0.16, rise: 0.14 },
    rays: {
      count: 5, jitter: 0.08, notch: 0.85, twist: 0.12,
      baseRadius: [0.12, 0.18], width: [0.75, 0.9], height: [1.05, 1.25],
      budTilt: [0.1, 0.16], bloomTilt: [1.3, 1.5],
      cupDepth: [0.03, 0.06], curlBack: [0.02, 0.08], cornerCurl: [0.05, 0.1],
    },
    palette: {
      rayBase: c('#f9a8d4'), rayDeep: c('#f472b6'), rayMid: c('#fbcfe8'), rayBright: c('#fce7f3'), rayTip: c('#fff1f2'), rayPale: c('#ffffff'),
      diskCore: c('#854d0e'), diskMid: c('#eab308'), diskOuter: c('#facc15'), diskRim: c('#fde047'), pollen: c('#fef9c3'),
      budRayDeep: c('#be185d'), budRayMid: c('#f472b6'), budRayLight: c('#fbcfe8'), budDiskDeep: c('#713f12'), budDiskMid: c('#facc15'),
    },
  },
  hibiscus: {
    id: 'hibiscus', label: 'Hibiscus', emoji: '🌺', accent: '#f43f5e',
    headTilt: [0.25, 0.8],
    disk: { radius: 0.16, rise: 0.42 },
    rays: {
      count: 5, jitter: 0.1, twist: -0.55,
      baseRadius: [0.14, 0.2], width: [0.85, 1.0], height: [1.15, 1.35],
      budTilt: [0.12, 0.2], bloomTilt: [0.85, 1.05],
      cupDepth: [0.1, 0.15], curlBack: [0.12, 0.22], cornerCurl: [0.06, 0.12],
    },
    palette: {
      rayBase: c('#e11d48'), rayDeep: c('#be123c'), rayMid: c('#fb7185'), rayBright: c('#fda4af'), rayTip: c('#fecdd3'), rayPale: c('#fff1f2'),
      diskCore: c('#7c2d12'), diskMid: c('#ea580c'), diskOuter: c('#f97316'), diskRim: c('#fb923c'), pollen: c('#fde68a'),
      budRayDeep: c('#881337'), budRayMid: c('#e11d48'), budRayLight: c('#fda4af'), budDiskDeep: c('#7c2d12'), budDiskMid: c('#fb923c'),
    },
  },
  peony: {
    id: 'peony', label: 'Peony', emoji: '💮', accent: '#ec4899',
    headTilt: [0.2, 0.55],
    disk: { radius: 0.18, rise: 0.2 },
    rays: {
      count: 42, jitter: 0.25, layered: true,
      baseRadius: [0.12, 0.38], width: [0.48, 0.62], height: [0.55, 1.1],
      budTilt: [0.12, 0.3], bloomTilt: [0.5, 1.25],
      cupDepth: [0.08, 0.14], curlBack: [0.08, 0.18], cornerCurl: [0.04, 0.08],
    },
    palette: {
      rayBase: c('#ec4899'), rayDeep: c('#db2777'), rayMid: c('#f472b6'), rayBright: c('#f9a8d4'), rayTip: c('#fbcfe8'), rayPale: c('#fdf2f8'),
      diskCore: c('#9d174d'), diskMid: c('#be185d'), diskOuter: c('#ec4899'), diskRim: c('#f472b6'), pollen: c('#fbcfe8'),
      budRayDeep: c('#9d174d'), budRayMid: c('#ec4899'), budRayLight: c('#f9a8d4'), budDiskDeep: c('#831843'), budDiskMid: c('#ec4899'),
    },
  },
  marigold: {
    id: 'marigold', label: 'Marigold', emoji: '🧡', accent: '#fb923c',
    headTilt: [0.3, 0.9],
    disk: { radius: 0.5, rise: 0.45 },
    rays: {
      count: 56, jitter: 0.35,
      baseRadius: [0.36, 0.46], width: [0.15, 0.2], height: [0.38, 0.52],
      budTilt: [0.2, 0.3], bloomTilt: [1.1, 1.4],
      cupDepth: [0.02, 0.05], curlBack: [0.02, 0.06], cornerCurl: [0.01, 0.03],
    },
    palette: {
      rayBase: c('#ea580c'), rayDeep: c('#c2410c'), rayMid: c('#f97316'), rayBright: c('#fb923c'), rayTip: c('#fdba74'), rayPale: c('#ffedd5'),
      diskCore: c('#c2410c'), diskMid: c('#ea580c'), diskOuter: c('#f97316'), diskRim: c('#fb923c'), pollen: c('#fde68a'),
      budRayDeep: c('#9a3412'), budRayMid: c('#ea580c'), budRayLight: c('#fdba74'), budDiskDeep: c('#7c2d12'), budDiskMid: c('#f97316'),
    },
  },
  hyacinth: {
    id: 'hyacinth', label: 'Hyacinth', emoji: '🪻', accent: '#a78bfa',
    headTilt: [0.15, 0.4],
    disk: { radius: 0.07, rise: 0.2 },
    rays: {
      count: 36, jitter: 0.06, spike: true,
      baseRadius: [0.05, 0.12], width: [0.13, 0.18], height: [1.25, 1.45],
      budTilt: [0.25, 0.45], bloomTilt: [1.75, 2.05],
      cupDepth: [0.08, 0.13], curlBack: [0.05, 0.12], cornerCurl: [0.01, 0.03],
    },
    palette: {
      rayBase: c('#7c3aed'), rayDeep: c('#6d28d9'), rayMid: c('#8b5cf6'), rayBright: c('#a78bfa'), rayTip: c('#c4b5fd'), rayPale: c('#ede9fe'),
      diskCore: c('#4c1d95'), diskMid: c('#6d28d9'), diskOuter: c('#7c3aed'), diskRim: c('#8b5cf6'), pollen: c('#ddd6fe'),
      budRayDeep: c('#5b21b6'), budRayMid: c('#7c3aed'), budRayLight: c('#a78bfa'), budDiskDeep: c('#3b0764'), budDiskMid: c('#7c3aed'),
    },
  },
};
export const FLOWER_IDS = Object.keys(FLOWERS);

const HEAD_Y = -0.02;
// Sunflower disk radius the disk word density is calibrated against.
const DISK_R_REF = 0.52;

// The whole head nods toward the camera (+Z) as it opens, like a real sunflower.
function applyHeadTilt(pos: THREE.Vector3, openAmount: number, tilt: [number, number]): THREE.Vector3 {
  const angle = lerp(tilt[0], tilt[1], openAmount);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const dy = pos.y - HEAD_Y;
  const dz = pos.z;
  pos.y = HEAD_Y + dy * cosA - dz * sinA;
  pos.z = dy * sinA + dz * cosA;
  return pos;
}

interface RaySpec {
  index: number;
  angle: number;
  baseRadius: number;
  baseY: number;
  width: number;
  height: number;
  budTilt: number;
  bloomTilt: number;
  cupDepth: number;
  curlBack: number;
  cornerCurl: number;
  seed: number;
  tint: number;
  notch: number;
  twist: number;
}

/**
 * Long flat golden ray petal: pointed tip, gentle cup, tip droops back.
 * In the bud it wraps the closed head; in bloom it lies flat around the disk.
 */
function evalRaySurface(spec: RaySpec, u: number, v: number, openAmount: number, outPos: THREE.Vector3, cfg: FlowerConfig): THREE.Vector3 {
  const absU = Math.abs(u);
  const budWidthProfile = Math.sin(clamp(v, 0.04, 0.99) * Math.PI * 0.85) * (1.0 - 0.25 * v);
  const bloomWidthProfile = Math.pow(Math.max(Math.sin(Math.PI * Math.pow(clamp(v, 0.01, 1.0), 0.8)), 0), 0.75);
  const widthProfile = lerp(budWidthProfile, bloomWidthProfile, openAmount)
    * (1.0 - spec.notch * Math.exp(-(u * u) / 0.06) * smoothstep(0.7, 1.0, v)); // cherry-blossom tip notch
  const topArch = 1.0 + 0.02 * Math.cos(u * Math.PI);
  const upperMask = Math.pow(smoothstep(0.55, 1.0, v), 1.5);
  const cornerMask = smoothstep(0.42, 0.96, absU) * smoothstep(0.58, 0.98, v);
  const curl = openAmount * (spec.curlBack * upperMask * (0.72 + 0.28 * (1.0 - absU)) + spec.cornerCurl * cornerMask);
  const ruffle = Math.sin(u * Math.PI * 1.2 + spec.seed * 6.283) * 0.012 * smoothstep(0.6, 1.0, v) * openAmount;
  const halfW = spec.width * 0.5 * widthProfile * lerp(0.55, 1.0, openAmount);
  let localX = u * halfW + (spec.seed - 0.5) * 0.03 * Math.sin(v * Math.PI) * openAmount;
  const cup = -spec.cupDepth * (1.0 - u * u * 0.8) * Math.sin(clamp(v, 0, 1) * Math.PI * 0.9);
  const budShape = (1.0 - openAmount) * (-Math.pow(v, 1.5) * 0.10 - 0.05 * absU * absU * v);
  const localY = spec.height * lerp(0.9, 1.0, openAmount) * v * topArch - curl * 0.1;
  let localZ = cup + curl + ruffle + budShape;
  if (spec.twist) { // hibiscus pinwheel: rotate the petal around its own axis along its length
    const tw = spec.twist * v;
    const ctw = Math.cos(tw), stw = Math.sin(tw);
    const nx = localX * ctw - localZ * stw;
    localZ = localX * stw + localZ * ctw;
    localX = nx;
  }
  const tilt = lerp(spec.budTilt, spec.bloomTilt, openAmount);
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const tiltedY = localY * cosT - localZ * sinT;
  const tiltedZ = localY * sinT + localZ * cosT;
  const radialOffset = lerp(spec.baseRadius * 0.55, spec.baseRadius, openAmount);
  const cosA = Math.cos(spec.angle);
  const sinA = Math.sin(spec.angle);
  outPos.set(localX * cosA + (radialOffset + tiltedZ) * sinA, spec.baseY + tiltedY, -localX * sinA + (radialOffset + tiltedZ) * cosA);
  return applyHeadTilt(outPos, openAmount, cfg.headTilt);
}

/** Center disk: bud = packed ovoid dome; bloom = gently domed disk. u = radial fraction, v = theta/2pi. */
function evalDiskSurface(rFrac: number, theta01: number, openAmount: number, outPos: THREE.Vector3, cfg: FlowerConfig): THREE.Vector3 {
  const theta = theta01 * Math.PI * 2;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const bloomR = rFrac * cfg.disk.radius;
  const bloomY = HEAD_Y + 0.08 + cfg.disk.rise * (1.0 - rFrac * rFrac) - 0.03 * smoothstep(0.85, 1.0, rFrac);
  const phi = rFrac * 1.25;
  const budR = 0.3;
  outPos.set(
    lerp(budR * Math.sin(phi) * cosT, bloomR * cosT, openAmount),
    lerp(HEAD_Y + 0.12 + budR * Math.cos(phi), bloomY, openAmount),
    lerp(budR * Math.sin(phi) * sinT, bloomR * sinT, openAmount)
  );
  return applyHeadTilt(outPos, openAmount, cfg.headTilt);
}

function computeSurfaceFrame(
  evalFn: (u: number, v: number, target: THREE.Vector3) => THREE.Vector3,
  u: number, v: number, posOut: THREE.Vector3, quatOut: THREE.Quaternion, flipTangentOrder = false
) {
  const eps = 0.004;
  const p = evalFn(u, v, posOut);
  const pu = evalFn(u + eps, v, new THREE.Vector3());
  const pv = evalFn(u, v + eps, new THREE.Vector3());
  const tangentU = pu.sub(p);
  const tangentV = pv.sub(p);
  if (tangentU.lengthSq() < 1e-9) tangentU.set(1, 0, 0);
  if (tangentV.lengthSq() < 1e-9) tangentV.set(0, 1, 0);
  tangentU.normalize();
  tangentV.normalize();
  const normal = new THREE.Vector3().crossVectors(tangentU, tangentV).normalize();
  const primaryX = flipTangentOrder ? tangentV : tangentU;
  const orthoY = new THREE.Vector3().crossVectors(normal, primaryX).normalize();
  quatOut.setFromRotationMatrix(new THREE.Matrix4().makeBasis(primaryX, orthoY, normal));
}

export function createStemCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 0.02, 0.0),
    new THREE.Vector3(0.04, -0.88, 0.03),
    new THREE.Vector3(-0.10, -1.65, 0.07),
    new THREE.Vector3(-0.05, -2.48, -0.02),
    new THREE.Vector3(0.10, -3.32, -0.06),
  ]);
}

function evalLeafSurface(side: 1 | -1, attachPoint: THREE.Vector3, u: number, v: number, openAmount: number, outPos: THREE.Vector3): THREE.Vector3 {
  const widthProfile = Math.sin(Math.pow(clamp(v, 0.01, 1.0), 0.78) * Math.PI) * (1.0 - 0.16 * v);
  const serration = 1.0 + 0.05 * Math.sin(v * 28.0) * smoothstep(0.15, 0.9, v);
  const localX = u * 0.72 * widthProfile * serration * (0.2 + 0.8 * openAmount);
  const droop = -0.36 * Math.pow(v, 1.95) + 0.18 * Math.sin(v * Math.PI);
  const midribFold = Math.abs(u) * 0.11 * widthProfile;
  const wave = Math.sin(u * Math.PI * 1.4 + v * 3.5) * 0.02 * smoothstep(0.2, 1.0, v);
  const localY = droop + midribFold + wave;
  const localZ = localX;
  const yaw = side === 1 ? -0.42 : Math.PI - 0.62;
  const pitch = lerp(-1.05, 0.28, openAmount);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const px0 = v * 1.52 * cosP - localY * sinP;
  const py0 = v * 1.52 * sinP + localY * cosP;
  const roll = side * 0.16;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  const ry = py0 * cosR - localZ * sinR;
  const rz = py0 * sinR + localZ * cosR;
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  outPos.set(attachPoint.x + px0 * cosY + rz * sinY, attachPoint.y + ry, attachPoint.z - px0 * sinY + rz * cosY);
  return outPos;
}

function evalBractSurface(bractIndex: number, u: number, v: number, openAmount: number, outPos: THREE.Vector3): THREE.Vector3 {
  const angle = (bractIndex / 13) * Math.PI * 2 + 0.25;
  const widthProfile = Math.pow(1.0 - v, 0.72) * Math.sin(clamp(v * 0.85 + 0.15, 0, 1) * Math.PI);
  const halfW = 0.2 * widthProfile + 0.015 * (1.0 - v);
  const tilt = lerp(0.28, 1.9, openAmount);
  const curve = lerp(-0.22 * v * v, 0.22 * Math.sin(v * Math.PI) - 0.25 * v * v * v, openAmount);
  const localY = v * 0.62;
  const localZ = curve - (1.0 - u * u) * 0.04;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const pz = lerp(0.26, 0.24, openAmount) + (localY * sinT + localZ * cosT);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  outPos.set(u * halfW * cosA + pz * sinA, -0.24 + (localY * cosT - localZ * sinT), -u * halfW * sinA + pz * cosA);
  return outPos;
}

export function buildFlowerGeometryBuffers(atlasEntries: PhraseAtlasEntry[], cfg: FlowerConfig): FlowerGeometryData {
  const rand = createRng(22186);
  const numLangs = atlasEntries.length;
  const base = createBufferSet(BASE_INSTANCES);
  const head = createBufferSet(HEAD_INSTANCES);
  const metadata: FlowerInstanceMetadata[] = new Array(TOTAL_INSTANCES);
  let basePtr = 0;
  let headPtr = 0;
  let metaPtr = 0;
  const tmpBudPos = new THREE.Vector3();
  const tmpBloomPos = new THREE.Vector3();
  const tmpBudQuat = new THREE.Quaternion();
  const tmpBloomQuat = new THREE.Quaternion();
  const tmpColor = new THREE.Color();
  const tmpBudCol = new THREE.Color();
  const pickLanguage = (idx: number): PhraseAtlasEntry => atlasEntries[(idx * 73 + Math.floor(rand() * 19)) % numLangs];

  // Disk words scale with the disk so every flower has sunflower-like density.
  const diskScale = cfg.disk.radius / DISK_R_REF;
  const { diskCount: DISK_COUNT, rayCount: RAY_COUNT } = flowerHeadStats(cfg);

  const {
    rayBase: C_RAY_BASE, rayDeep: C_RAY_DEEP, rayMid: C_RAY_MID, rayBright: C_RAY_BRIGHT,
    rayTip: C_RAY_TIP, rayPale: C_RAY_PALE, diskCore: C_DISK_CORE, diskMid: C_DISK_MID,
    diskOuter: C_DISK_OUTER, diskRim: C_DISK_RIM, pollen: C_POLLEN,
    budRayDeep: C_BUD_RAY_DEEP, budRayMid: C_BUD_RAY_MID, budRayLight: C_BUD_RAY_LIGHT,
    budDiskDeep: C_BUD_DISK_DEEP, budDiskMid: C_BUD_DISK_MID,
  } = cfg.palette;

  const writeToSet = (
    buf: PackedAttributeBuffers, idx: number, entry: PhraseAtlasEntry, qScale: number,
    pBud: THREE.Vector3, qBud: THREE.Quaternion, pBloom: THREE.Vector3, qBloom: THREE.Quaternion,
    colMature: THREE.Color, colBud: THREE.Color, layerN: number, gDelay: number, bDelay: number, pType: number
  ) => {
    buf.uvRect[idx * 4] = entry.uvRect[0];
    buf.uvRect[idx * 4 + 1] = entry.uvRect[1];
    buf.uvRect[idx * 4 + 2] = entry.uvRect[2];
    buf.uvRect[idx * 4 + 3] = entry.uvRect[3];
    if (rand() < 0.055) {
      const side = rand() < 0.5 ? -1 : 1;
      buf.scatterPosScale[idx * 4] = side * lerp(3.2, 11.2, rand());
      buf.scatterPosScale[idx * 4 + 1] = lerp(-2.2, 2.8, rand());
      buf.scatterPosScale[idx * 4 + 2] = lerp(3.4, 5.8, rand());
    } else {
      const angle = Math.atan2(pBud.z, pBud.x) + (rand() - 0.5) * 2.4;
      const radius = lerp(4.0, 15.5, Math.pow(rand(), 0.72));
      buf.scatterPosScale[idx * 4] = Math.cos(angle) * radius * 1.35 + (rand() - 0.5) * 2.8;
      buf.scatterPosScale[idx * 4 + 1] = pBud.y * 0.7 + (rand() - 0.5) * (pType === PART_HEAD ? 4.8 : 5.5) + (pType === PART_HEAD ? 0.35 : -0.8);
      buf.scatterPosScale[idx * 4 + 2] = Math.sin(angle) * radius * 0.95;
    }
    buf.scatterPosScale[idx * 4 + 3] = qScale;
    buf.budPosAspect[idx * 4] = pBud.x;
    buf.budPosAspect[idx * 4 + 1] = pBud.y;
    buf.budPosAspect[idx * 4 + 2] = pBud.z;
    buf.budPosAspect[idx * 4 + 3] = entry.aspect;
    buf.budRot[idx * 4] = qBud.x;
    buf.budRot[idx * 4 + 1] = qBud.y;
    buf.budRot[idx * 4 + 2] = qBud.z;
    buf.budRot[idx * 4 + 3] = qBud.w;
    buf.bloomPosLayer[idx * 4] = pBloom.x;
    buf.bloomPosLayer[idx * 4 + 1] = pBloom.y;
    buf.bloomPosLayer[idx * 4 + 2] = pBloom.z;
    buf.bloomPosLayer[idx * 4 + 3] = layerN;
    buf.bloomRot[idx * 4] = qBloom.x;
    buf.bloomRot[idx * 4 + 1] = qBloom.y;
    buf.bloomRot[idx * 4 + 2] = qBloom.z;
    buf.bloomRot[idx * 4 + 3] = qBloom.w;
    buf.colorPart[idx * 4] = colMature.r;
    buf.colorPart[idx * 4 + 1] = colMature.g;
    buf.colorPart[idx * 4 + 2] = colMature.b;
    buf.colorPart[idx * 4 + 3] = pType;
    buf.budColorSeed[idx * 4] = colBud.r;
    buf.budColorSeed[idx * 4 + 1] = colBud.g;
    buf.budColorSeed[idx * 4 + 2] = colBud.b;
    buf.budColorSeed[idx * 4 + 3] = rand();
    buf.timing[idx * 2] = gDelay;
    buf.timing[idx * 2 + 1] = bDelay;
    metadata[metaPtr++] = { languageIndex: entry.index, partType: pType, bloomPos: pBloom.clone() };
  };

  // 1. RAY PETALS (6,500 instances on the sunflower)
  const R = cfg.rays;
  const NUM_RAYS = R.count;
  const raySpecs: RaySpec[] = [];
  const rayWeights: number[] = [];
  for (let i = 0; i < NUM_RAYS; i++) {
    const frac = NUM_RAYS > 1 ? i / (NUM_RAYS - 1) : 0;
    let angle: number, baseRadius: number, baseY: number, width: number, height: number, budTilt: number, bloomTilt: number;
    if (R.spike) {
      // Hyacinth: bells spiraling up a vertical rachis, shrinking toward the tip.
      angle = (i * 2.399963) % (Math.PI * 2);
      baseRadius = lerp(0.17, 0.05, frac) + (rand() - 0.5) * 0.03;
      baseY = HEAD_Y + frac * 1.15;
      width = lerp(0.2, 0.13, frac);
      height = lerp(0.42, 0.26, frac);
      budTilt = lerp(R.budTilt[0], R.budTilt[1], rand());
      bloomTilt = lerp(R.bloomTilt[0], R.bloomTilt[1], rand());
    } else if (R.layered) {
      // Rose/peony whorls: inner petals small and upright, outer large and open,
      // each emerging at the golden angle so the centre spirals.
      angle = (i * 2.399963) % (Math.PI * 2) + (rand() - 0.5) * R.jitter;
      baseRadius = lerp(R.baseRadius[0], R.baseRadius[1], frac);
      baseY = HEAD_Y + 0.01 + (rand() - 0.5) * 0.03;
      width = lerp(R.width[0], R.width[1], rand());
      height = lerp(R.height[0], R.height[1], frac);
      budTilt = lerp(R.budTilt[0], R.budTilt[1], frac);
      bloomTilt = lerp(R.bloomTilt[0], R.bloomTilt[1], frac);
    } else {
      angle = (i / NUM_RAYS) * Math.PI * 2 + (rand() - 0.5) * R.jitter;
      baseRadius = lerp(R.baseRadius[0], R.baseRadius[1], rand());
      baseY = HEAD_Y + 0.01 + (rand() - 0.5) * 0.03;
      width = lerp(R.width[0], R.width[1], rand());
      height = lerp(R.height[0], R.height[1], i % 2 === 0 ? rand() * 0.5 + 0.5 : rand() * 0.5);
      budTilt = lerp(R.budTilt[0], R.budTilt[1], rand());
      bloomTilt = lerp(R.bloomTilt[0], R.bloomTilt[1], rand());
    }
    const spec: RaySpec = {
      index: i,
      angle,
      baseRadius,
      baseY,
      width,
      height,
      budTilt,
      bloomTilt,
      cupDepth: lerp(R.cupDepth[0], R.cupDepth[1], rand()),
      curlBack: lerp(R.curlBack[0], R.curlBack[1], rand()),
      cornerCurl: lerp(R.cornerCurl[0], R.cornerCurl[1], rand()),
      seed: rand(),
      tint: rand(),
      notch: R.notch ? R.notch * (0.7 + 0.6 * rand()) : 0,
      twist: R.twist ? R.twist * (0.6 + 0.8 * rand()) : 0,
    };
    raySpecs.push(spec);
    rayWeights.push(spec.width * spec.height);
  }
  // Keep per-word spacing constant across flowers: scale words by sqrt(area per word),
  // normalized so the sunflower (34 x ~0.38 x ~1.05, 6,500 words) stays at scale 1.
  // Floor at 0.95: flowers with many small petals must overlap words, never shrink them
  // to sub-pixel specks that vanish at hero distance.
  const rayArea = rayWeights.reduce((a, b) => a + b, 0) * 0.6;
  const rayWordScale = clamp(Math.sqrt((rayArea / RAY_COUNT) / 0.00125), 0.95, 1.8);
  const totalRayWeight = rayWeights.reduce((a, b) => a + b, 0);
  const rayCounts = rayWeights.map((w) => Math.floor((w / totalRayWeight) * RAY_COUNT));
  let rayRemainder = RAY_COUNT - rayCounts.reduce((a, b) => a + b, 0);
  for (let i = NUM_RAYS - 1; rayRemainder > 0; i = (i - 1 + NUM_RAYS) % NUM_RAYS) { rayCounts[i]++; rayRemainder--; }

  for (let rIdx = 0; rIdx < NUM_RAYS; rIdx++) {
    const spec = raySpecs[rIdx];
    const count = rayCounts[rIdx];
    const rimCount = Math.max(12, Math.round(count * 0.2));
    const bodyCount = count - rimCount;
    const rayDelay = 0.02 + spec.seed * 0.1;
    const addRayInstance = (u: number, v: number, isRim: boolean) => {
      const entry = pickLanguage(headPtr);
      computeSurfaceFrame((uu, vv, out) => evalRaySurface(spec, uu, vv, 0.0, out, cfg), u, v, tmpBudPos, tmpBudQuat);
      computeSurfaceFrame((uu, vv, out) => evalRaySurface(spec, uu, vv, 1.0, out, cfg), u, v, tmpBloomPos, tmpBloomQuat);
      const vGrad = smoothstep(0.05, 0.55, v);
      const tipGrad = smoothstep(0.55, 1.0, v);
      tmpColor.copy(C_RAY_BASE).lerp(C_RAY_DEEP, spec.tint * 0.5).lerp(C_RAY_MID, vGrad * 0.85)
        .lerp(C_RAY_BRIGHT, smoothstep(0.35, 0.8, v) * 0.7).lerp(C_RAY_TIP, tipGrad * 0.55);
      if (isRim) tmpColor.lerp(C_RAY_PALE, 0.25);
      tmpBudCol.copy(C_BUD_RAY_DEEP).lerp(C_BUD_RAY_MID, 0.25 + 0.65 * vGrad).lerp(C_BUD_RAY_LIGHT, isRim ? 0.45 : tipGrad * 0.35);
      const tipShrink = 0.35 + 0.65 * Math.sin(Math.PI * Math.pow(clamp(v, 0.02, 0.98), 0.7));
      const baseQScale = (isRim ? lerp(0.024, 0.032, rand()) : lerp(0.03, 0.04, rand())) * tipShrink * rayWordScale;
      writeToSet(head, headPtr++, entry, baseQScale, tmpBudPos, tmpBudQuat, tmpBloomPos, tmpBloomQuat,
        tmpColor, tmpBudCol, 0.85, clamp(lerp(0.06, 0.76, Math.pow(rand(), 0.9)), 0, 0.85), rayDelay, PART_HEAD);
    };
    for (let k = 0; k < rimCount; k++) {
      const frac = (k + 0.5) / rimCount;
      if (frac < 0.68) {
        addRayInstance(clamp(lerp(-0.95, 0.95, frac / 0.68) + (rand() - 0.5) * 0.02, -0.96, 0.96), lerp(0.92, 0.985, rand()), true);
      } else {
        const side = k % 2 === 0 ? -1 : 1;
        addRayInstance(side * lerp(0.87, 0.95, rand()), clamp(0.35 + ((frac - 0.68) / 0.32) * 0.59, 0.35, 0.94), true);
      }
    }
    const numRows = Math.max(9, Math.round(Math.sqrt(bodyCount * 0.82)));
    let placedBody = 0;
    for (let r = 0; r < numRows && placedBody < bodyCount; r++) {
      const remainingRows = numRows - r;
      const remainingCount = bodyCount - placedBody;
      const rowV = (r + 0.5) / numRows;
      const rowWeight = 0.45 + 0.55 * Math.sin(clamp(rowV, 0.05, 0.95) * Math.PI * 0.78);
      const avgPerRow = remainingCount / remainingRows;
      const cols = r === numRows - 1 ? remainingCount : Math.max(2, Math.min(remainingCount - (remainingRows - 1) * 2, Math.round(avgPerRow * (0.75 + 0.45 * rowWeight))));
      for (let c = 0; c < cols && placedBody < bodyCount; c++) {
        const uFrac = cols === 1 ? 0.5 : (c + 0.5) / cols;
        const u = clamp((uFrac * 2 - 1) * 0.90 + (rand() - 0.5) * 0.06, -0.94, 0.94);
        const colStagger = ((c % 2) * 0.45 - 0.22 + (rand() - 0.5) * 0.65) / numRows;
        addRayInstance(u, clamp(rowV * 0.92 + 0.04 + colStagger, 0.04, 0.93), false);
        placedBody++;
      }
    }
  }

  // 2. CENTER DISK — Fibonacci phyllotaxis (12,700 instances on the sunflower, golden angle)
  const GOLDEN_ANGLE = 137.50776405 * (Math.PI / 180);
  for (let i = 0; i < DISK_COUNT; i++) {
    const rFrac = clamp(Math.sqrt((i + 0.5 + (rand() - 0.5) * 0.7) / DISK_COUNT), 0.003, 0.995);
    const theta01 = (((i * GOLDEN_ANGLE) / (Math.PI * 2)) % 1 + 1) % 1;
    const entry = pickLanguage(headPtr);
    computeSurfaceFrame((uu, vv, out) => evalDiskSurface(uu, vv, 0.0, out, cfg), rFrac, theta01, tmpBudPos, tmpBudQuat);
    computeSurfaceFrame((uu, vv, out) => evalDiskSurface(uu, vv, 1.0, out, cfg), rFrac, theta01, tmpBloomPos, tmpBloomQuat);
    tmpColor.copy(C_DISK_CORE).lerp(C_DISK_MID, smoothstep(0.1, 0.55, rFrac))
      .lerp(C_DISK_OUTER, smoothstep(0.55, 0.85, rFrac)).lerp(C_DISK_RIM, smoothstep(0.85, 1.0, rFrac) * 0.8);
    if (rFrac > 0.7 && rand() < 0.3) tmpColor.lerp(C_POLLEN, 0.5);
    else if (rand() < 0.08) tmpColor.lerp(C_DISK_OUTER, 0.5);
    tmpBudCol.copy(C_BUD_DISK_DEEP).lerp(C_BUD_DISK_MID, smoothstep(0.2, 0.9, rFrac))
      .lerp(C_BUD_RAY_LIGHT, smoothstep(0.85, 1.0, rFrac) * 0.4);
    const qScale = lerp(0.02, 0.04, Math.pow(rFrac, 0.7)) * (0.9 + 0.2 * rand()) * Math.max(diskScale, 0.75);
    writeToSet(head, headPtr++, entry, qScale, tmpBudPos, tmpBudQuat, tmpBloomPos, tmpBloomQuat,
      tmpColor, tmpBudCol, 0.15 + 0.55 * rFrac, clamp(rand() * 0.5 + (1.0 - rFrac) * 0.25, 0, 0.85),
      0.12 + (1.0 - rFrac) * 0.55, PART_HEAD);
  }

  // 3. THIRTEEN INVOLUCRE BRACTS (650 instances = 13 x 50)
  const perBract = BRACT_INSTANCES / 13;
  for (let s = 0; s < 13; s++) {
    for (let i = 0; i < perBract; i++) {
      const v = clamp((i + rand()) / perBract, 0.04, 0.98);
      const u = clamp((rand() * 2 - 1) * 0.92, -0.94, 0.94);
      const entry = pickLanguage(basePtr);
      computeSurfaceFrame((uu, vv, out) => evalBractSurface(s, uu, vv, 0.0, out), u, v, tmpBudPos, tmpBudQuat, true);
      computeSurfaceFrame((uu, vv, out) => evalBractSurface(s, uu, vv, 1.0, out), u, v, tmpBloomPos, tmpBloomQuat, true);
      tmpColor.copy(C_GREEN_DEEP).lerp(C_GREEN_EMERALD, 0.35 + 0.65 * smoothstep(0.0, 0.45, v))
        .lerp(C_GREEN_BRIGHT, 0.25 + 0.45 * v).lerp(C_GREEN_MINT, smoothstep(0.6, 1.0, v) * 0.58);
      tmpBudCol.copy(C_GREEN_EMERALD).lerp(C_GREEN_BRIGHT, v * 0.6);
      writeToSet(base, basePtr++, entry, lerp(0.034, 0.024, v) * (0.86 + 0.25 * rand()), tmpBudPos, tmpBudQuat,
        tmpBloomPos, tmpBloomQuat, tmpColor, tmpBudCol, 0.95, lerp(0.55, 0.85, v * 0.6 + rand() * 0.4), 0.08 + v * 0.14, PART_BRACT);
    }
  }

  // 4. CURVED S-STEM (1,236 instances)
  const stemCurve = createStemCurve();
  const stemRingRows = 103;
  const stemRingCols = 12;
  for (let r = 0; r < stemRingRows; r++) {
    const tStem = (r + 0.5) / stemRingRows;
    const center = stemCurve.getPoint(tStem);
    const tangent = stemCurve.getTangent(tStem).normalize();
    const binormal = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 0, 1)).normalize();
    const normalBase = new THREE.Vector3().crossVectors(binormal, tangent).normalize();
    const receptacleBulge = 0.07 * Math.exp(-Math.pow((tStem - 0.04) / 0.045, 2));
    const radius = lerp(0.088, 0.062, tStem) + receptacleBulge;
    for (let c = 0; c < stemRingCols; c++) {
      const theta = ((c + (r % 2) * 0.5) / stemRingCols) * Math.PI * 2 + tStem * 4.2 + (rand() - 0.5) * 0.14;
      const radialDir = new THREE.Vector3().addScaledVector(normalBase, Math.cos(theta)).addScaledVector(binormal, Math.sin(theta)).normalize();
      tmpBloomPos.copy(center).addScaledVector(radialDir, radius);
      const circDir = new THREE.Vector3().crossVectors(radialDir, tangent).normalize();
      const upDir = new THREE.Vector3().crossVectors(radialDir, circDir).normalize();
      tmpBloomQuat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(circDir, upDir, radialDir));
      tmpBudPos.set(radialDir.x * 0.06, -0.16 - tStem * 0.25, radialDir.z * 0.06);
      tmpBudQuat.copy(tmpBloomQuat);
      tmpColor.copy(C_GREEN_EMERALD)
        .lerp(C_GREEN_BRIGHT, 0.35 + 0.45 * (Math.sin(theta * 2.0 + tStem * 6.0) * 0.5 + 0.35))
        .lerp(C_GREEN_MINT, (1.0 - tStem) * 0.32 + rand() * 0.16);
      tmpBudCol.copy(tmpColor).lerp(C_GREEN_MINT, 0.3);
      writeToSet(base, basePtr++, pickLanguage(basePtr), lerp(0.036, 0.029, tStem) * (0.9 + 0.22 * rand()), tmpBudPos, tmpBudQuat,
        tmpBloomPos, tmpBloomQuat, tmpColor, tmpBudCol, 1.0,
        clamp(0.45 + tStem * 0.45 + (rand() - 0.5) * 0.06, 0.35, 0.96), tStem * 0.25, PART_STEM);
    }
  }

  // 5. TWO GRACEFUL ARCHED LEAVES (1,100 instances = 2 x 550)
  const perLeaf = LEAF_INSTANCES / 2;
  const leafConfigs: Array<{ side: 1 | -1; stemT: number }> = [
    { side: 1, stemT: 0.36 },
    { side: -1, stemT: 0.60 },
  ];
  for (const cfg of leafConfigs) {
    const attach = stemCurve.getPoint(cfg.stemT);
    const cols = 11;
    const rowsPerLane = perLeaf / cols;
    for (let c = 0; c < cols; c++) {
      const laneU = ((c + 0.5) / cols) * 2 - 1;
      const isEdgeOrMidrib = c === 0 || c === cols - 1 || c === Math.floor(cols / 2);
      for (let r = 0; r < rowsPerLane; r++) {
        const v = clamp((r + (c % 2) * 0.5 + (rand() - 0.5) * 0.5) / rowsPerLane, 0.03, 0.98);
        const u = clamp(laneU + (rand() - 0.5) * (isEdgeOrMidrib ? 0.5 / cols : 1.5 / cols), -0.96, 0.96);
        const entry = pickLanguage(basePtr);
        computeSurfaceFrame((uu, vv, out) => evalLeafSurface(cfg.side, attach, uu, vv, 0.0, out), u, v, tmpBudPos, tmpBudQuat, true);
        computeSurfaceFrame((uu, vv, out) => evalLeafSurface(cfg.side, attach, uu, vv, 1.0, out), u, v, tmpBloomPos, tmpBloomQuat, true);
        const veinFactor = Math.exp(-Math.abs(u) * 3.5) * 0.5 + smoothstep(0.55, 1.0, v) * 0.5;
        tmpColor.copy(C_GREEN_EMERALD).lerp(C_GREEN_BRIGHT, 0.42 + 0.35 * v)
          .lerp(C_GREEN_MINT, veinFactor * 0.65).lerp(C_GREEN_PALE, isEdgeOrMidrib ? 0.55 : smoothstep(0.72, 1.0, v) * 0.4);
        tmpBudCol.copy(tmpColor).lerp(C_GREEN_BRIGHT, 0.3);
        writeToSet(base, basePtr++, entry, lerp(0.035, 0.025, v * 0.65) * (0.88 + 0.24 * rand()), tmpBudPos, tmpBudQuat,
          tmpBloomPos, tmpBloomQuat, tmpColor, tmpBudCol, 1.0,
          clamp(0.58 + cfg.stemT * 0.28 + v * 0.14, 0.5, 0.98), clamp(0.08 + cfg.stemT * 0.18 + v * 0.22, 0.05, 0.55), PART_LEAF);
      }
    }
  }

  // Every flower must fill the fixed instance budget: the atlas packing and the
  // 22,186 / 117 counters assume exactly these totals.
  if (headPtr !== HEAD_INSTANCES || basePtr !== BASE_INSTANCES) {
    throw new Error(`instance budget broken: head ${headPtr}/${HEAD_INSTANCES}, base ${basePtr}/${BASE_INSTANCES}`);
  }
  return { base, head, metadata };
}

/** Ray/disk split of the fixed head budget for a flower. */
export function flowerHeadStats(cfg: FlowerConfig): { rayCount: number; diskCount: number } {
  const diskScale = cfg.disk.radius / DISK_R_REF;
  const diskCount = Math.max(900, Math.round(DISK_INSTANCES * diskScale * diskScale));
  return { rayCount: HEAD_INSTANCES - diskCount, diskCount };
}

/** Where the head faces after full bloom: used to aim spotlight phrases. */
export function headFaceFrame(cfg: FlowerConfig): { centre: THREE.Vector3; normal: THREE.Vector3 } {
  const angle = cfg.headTilt[1];
  const centre = applyHeadTilt(new THREE.Vector3(0, HEAD_Y + 0.08 + cfg.disk.rise * 0.8, 0), 1, cfg.headTilt);
  return { centre, normal: new THREE.Vector3(0, Math.cos(angle), Math.sin(angle)) };
}
