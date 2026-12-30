import { CamoId, TankId } from './types';

/**
 * Exact 89x47 fallback pixel matrix of the attached T-26 top-down sprite
 * (facing LEFT, black outline '#' on white '.' background).
 * Used automatically if /t26_raw.png fails to load.
 */
const T26_FALLBACK_MATRIX: string[] = [
  '#########################################################################################',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#########################################################################################',
  '......#............#...#......#..........................#..................#....##......',
  '......#............#...#......#..........................#..................#.....#......',
  '......#............#...#......#............#######.......#..................#.....#.####.',
  '......#............#...#......#........####......##......#..................#####.#.#..#.',
  '......#............#...#.....##.....###............####..####################...#.#.#.##.',
  '......#............#...#.....##.....#..................###..................#...#.#.#.#..',
  '......#............#...#.....##....##.#......##########..#####..............#...#.#.#.#..',
  '......#............#...#......#...##........##........#.......##............#...#.#.#.#..',
  '......#............#...#......#...#...#.....#.........#.........#.......#...#...#.#.#.#..',
  '......#............#...#......#.##.....###..#.........#.........#.......#...#...#.#.#.#..',
  '......#............#...#...######.....#...#.#.........#..........#......#...#...#.######.',
  '......#............#...#####..........#...#.#........##..........#......#...#...#.######.',
  '......#............#.......###........#...#.#.........#..........#......#...#####.#....#.',
  '......#............#..######.#.........###..#.........#..........#....#######.....#....#.',
  '......#............#.......#.#..............#.........#..........#....#.....#.....#....#.',
  '..##########################.#..............#.........#..........#....#.....#.....#....#.',
  '..#........................#.#..............###########..........#....#.....#.....#....#.',
  '..#........................#.#..............#.........#..........#....#.....#######....#.',
  '..##########################.#..............#.........#..........#....#.....#.....#....#.',
  '......#.....########....####.#.........###..#.........#..........#....#.....#.....#....#.',
  '......#.....#......#.......#####......#...#.#.........#..........#....#.....#.....#....#.',
  '......#.....#.....##.......#...#......#...#.#........##..........######.....#.....#....#.',
  '......#.....#.....##.......######.....#...#.#.........#..........#..........#.....#....#.',
  '......#.....#......#..........#.###....###..#.........#.........##..........#.....#....#.',
  '......#.....#.#....#..........#...#.........#.........#.........#...........#.....#....#.',
  '......#.....#.#....#..........#...##........##........#.......##########....#.....#....#.',
  '......#.....#.#....#.........##....##........##########..######........#....#.....#....#.',
  '......#.....#......#.........##.....#..................###.............#....#.....#...##.',
  '......#.....#.....##.........##.....###............####..#.............#....#.....#..#...',
  '......#.....#.....##..........#........####......##......#.............#....#.....#.#....',
  '......#.....#......#..........#............###...##......#.............#....#.....#.#....',
  '#########################################################################################',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#.................................................................................#.....#',
  '#########################################################################################',
];

/**
 * Exact 118x44 fallback pixel matrix of the attached BT-5 top-down sprite
 * (facing LEFT, black outline '#' on white '.' background).
 * Used automatically if /bt5_raw.png fails to load.
 */
const BT5_FALLBACK_MATRIX: string[] = [
  '######################################################################################################################',
  '#............................................#.................#.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '####.........................................#.................#.................#...........................#..#....#',
  '#########............................#################################################################################',
  '.###.....#####......................##......##...........................................#...........#...............#',
  '....###.......####................##........########.....................................#...........#...............#',
  '.......###........#####.........##.#.......###.....#####.................................#############################',
  '.........###.........#######..##..........##...........###...............................#############......#..#......',
  '............##.......#.#.#.####.........##.......#........###.........#################..#############.........#......',
  '.............#............###..........##.......##########..####......#...............#..#############.........#......',
  '.............#.......#.###............##.......##........#.....####...#...............#..#############.........#......',
  '.............#........###............##...###.##.........#.......###..#...............#..#############.........#......',
  '.............#......##..............##...#...#.#.........#.........####...............#..#############.........#......',
  '.............#....###..............##....#...#.#.........#............#...............#..#############.........#......',
  '.............#...##..################....#...#.#........##............#....####.......#..#############.........#......',
  '.............###...##..........##..#......###..#.........#............#..########.....#........................#......',
  '.............##....##..........##..#...........#.........#............#..##.##.##.....#..#############.........#......',
  '.......##########################..#...........#.........#............#.##......##....#..#############.........#......',
  '.......#........................#..#...........#.........#............#.###.##.###....#..#############.........#......',
  '.......#........................#..#...........###########............#.###.##.###....#..#############.........#......',
  '.......##########################..#...........#.........#............#.##......##....#..#############.........#......',
  '.............##....##..........##..#......###..#.........#............#..##.##.##.....#..#############.........#......',
  '.............#####.##..........##..#.....#...#.#.........#............#..########.....#........................#......',
  '.............#.####..################....#...#.#........##............#....####.......#..#############.........#......',
  '.............#....###..............##....#...#.#........##............#...............#..#############.........#......',
  '.............#......###.............##...#...#.#.........#.........####...............#..#############.........#......',
  '.............#.......####............##...###.##.........#.......###..#...............#..#############.........#......',
  '.............#.......#.###............##.......##........#.....####...#...............#..#############.........#......',
  '.............#............###..........##......###########..####......#...............#..#############.........#......',
  '............##.......#.#.#.####.........##.......#........###.........#################..#############.........#......',
  '.........####........#######.###..........##...........###...............................#############......#..#......',
  '.......###......#.#####.........##.#.......###.....#####.................................#############################',
  '....###......#####................##........########.....................................#...........#...............#',
  '.###.....#####.....................###......##...........................................#...........#...............#',
  '#########............................#################################################################################',
  '#####........................................#.................#.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '#............................................#................##.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '#............................................#.................#.................#...........................#..#....#',
  '######################################################################################################################',
];

export interface ProcessedTankSprites {
  width: number;
  height: number;
  hullPivotX: number;
  hullPivotY: number;
  turretCanvas: HTMLCanvasElement;
  turretPivotX: number;
  turretPivotY: number;
  hullCanvas: HTMLCanvasElement;
  rawPreviewCanvas: HTMLCanvasElement;
  barrelTipDist: number;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

const PALETTES: Record<CamoId, { base: RGB; shadow: RGB; highlight: RGB; accent: RGB; track: RGB; trackDark: RGB }> = {
  '4bo': {
    base: { r: 0x4d, g: 0x5e, b: 0x2c }, // #4D5E2C
    shadow: { r: 0x35, g: 0x42, b: 0x1d }, // #35421D
    highlight: { r: 0x66, g: 0x7b, b: 0x3b }, // #667B3B
    accent: { r: 0x43, g: 0x53, b: 0x25 },
    track: { r: 0x3a, g: 0x3d, b: 0x36 },
    trackDark: { r: 0x24, g: 0x26, b: 0x22 },
  },
  winter: {
    base: { r: 0xdc, g: 0xe0, b: 0xd6 }, // #DCE0D6
    shadow: { r: 0x4d, g: 0x5e, b: 0x2c }, // peeking 4BO
    highlight: { r: 0xee, g: 0xf1, b: 0xea },
    accent: { r: 0xb6, g: 0xbc, b: 0xae },
    track: { r: 0x45, g: 0x48, b: 0x42 },
    trackDark: { r: 0x2a, g: 0x2c, b: 0x27 },
  },
  summer: {
    base: { r: 0x4d, g: 0x5e, b: 0x2c }, // #4D5E2C
    shadow: { r: 0x35, g: 0x42, b: 0x1d }, // #35421D
    highlight: { r: 0x66, g: 0x7b, b: 0x3b }, // #667B3B
    accent: { r: 0x73, g: 0x58, b: 0x38 }, // ochre #735838
    track: { r: 0x3b, g: 0x3a, b: 0x32 },
    trackDark: { r: 0x24, g: 0x23, b: 0x1e },
  },
};

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Deterministic check whether a raw sprite pixel (facing LEFT, 89x47)
 * belongs to the turret + mantlet + 45mm gun barrel mask.
 */
function isTurretPixelRaw(x: number, y: number): boolean {
  // Gun barrel (extends straight left)
  if (x >= 2 && x <= 27 && y >= 23 && y <= 26) return true;
  // Gun mantlet collar
  if (x >= 27 && x <= 31 && y >= 18 && y <= 30) return true;
  // Main cylindrical turret silhouette matching the attached 89x47 PNG
  const spans: Record<number, [number, number]> = {
    10: [42, 50],
    11: [39, 53],
    12: [36, 56],
    13: [35, 58],
    14: [34, 60],
    15: [33, 62],
    16: [33, 63],
    17: [31, 64],
    18: [27, 65],
    19: [27, 65],
    20: [27, 65],
    21: [27, 65],
    22: [27, 65],
    23: [27, 65],
    24: [27, 65],
    25: [27, 65],
    26: [27, 65],
    27: [27, 65],
    28: [27, 65],
    29: [27, 65],
    30: [27, 65],
    31: [32, 64],
    32: [33, 63],
    33: [33, 62],
    34: [34, 60],
    35: [35, 58],
    36: [36, 56],
    37: [39, 53],
    38: [42, 50],
  };
  const span = spans[y];
  if (!span) return false;
  return x >= span[0] && x <= span[1];
}

function isBt5TurretPixelRaw(x: number, y: number): boolean {
  // 45-mm 20-K gun barrel (facing LEFT)
  if (x >= 7 && x <= 32 && y >= 20 && y <= 23) return true;
  // Gun mantlet box & front recoil housing
  if (x >= 32 && x <= 35 && y >= 17 && y <= 26) return true;
  // Teardrop turret + elongated bustle (strictly stops at x <= 69 so engine box x=70..86 & wide MTO grilles x=89..101 stay on hull!)
  const spans: Record<number, [number, number]> = {
    8: [44, 51],
    9: [43, 56],
    10: [42, 59],
    11: [40, 62],
    12: [39, 64],
    13: [38, 67],
    14: [37, 68],
    15: [36, 69],
    16: [35, 69],
    17: [34, 69],
    18: [34, 69],
    19: [34, 69],
    20: [34, 69],
    21: [34, 69],
    22: [34, 69],
    23: [34, 69],
    24: [34, 69],
    25: [34, 69],
    26: [34, 69],
    27: [35, 69],
    28: [36, 69],
    29: [37, 68],
    30: [38, 67],
    31: [39, 64],
    32: [40, 62],
    33: [42, 59],
    34: [43, 56],
    35: [44, 51],
  };
  const span = spans[y];
  if (!span) return false;
  return x >= span[0] && x <= span[1];
}

function getCamoColor(camo: CamoId, x: number, y: number, isTurret: boolean, h: number): RGB {
  const pal = PALETTES[camo];
  const n = hash2d(x, y);
  const topHighlight = y < h * 0.36;
  const bottomShadow = y > h * 0.68;

  if (camo === 'winter') {
    // Washed-out whitewash with peeking 4BO patches around edges & hatches
    const patch = Math.sin(x * 0.28 + (isTurret ? 1.5 : 0)) * Math.cos(y * 0.34);
    if (patch < -0.48 || (n < 0.14 && bottomShadow)) return pal.shadow; // peeking 4BO
    if (topHighlight && n > 0.3) return pal.highlight;
    if (n < 0.22) return pal.accent;
    return pal.base;
  }

  if (camo === 'summer') {
    // Classic Soviet 2-tone: 4BO green + ochre patches
    const blob = Math.sin(x * 0.19 + y * 0.14 + (isTurret ? 2.1 : 0)) + Math.cos(x * 0.12 - y * 0.24) * 0.6;
    if (blob > 0.45) {
      return bottomShadow ? { r: 0x59, g: 0x43, b: 0x29 } : pal.accent;
    }
    if (bottomShadow) return pal.shadow;
    if (topHighlight) return pal.highlight;
    return pal.base;
  }

  // Standard 4BO
  if (bottomShadow) return pal.shadow;
  if (topHighlight && n > 0.25) return pal.highlight;
  if (n < 0.15) return pal.accent;
  return pal.base;
}

function loadRawImageBinary(url: string, fallbackMatrix: string[]): Promise<boolean[][]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = img.naturalWidth || fallbackMatrix[0].length;
        const h = img.naturalHeight || fallbackMatrix.length;
        const c = makeCanvas(w, h);
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('No 2d context');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, w, h).data;
        const outline: boolean[][] = [];
        for (let y = 0; y < h; y++) {
          const row: boolean[] = [];
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
            const alpha = data[idx + 3];
            row.push(alpha > 120 && lum < 120);
          }
          outline.push(row);
        }
        resolve(outline);
      } catch {
        resolve(matrixToOutline(fallbackMatrix));
      }
    };
    img.onerror = () => {
      resolve(matrixToOutline(fallbackMatrix));
    };
    img.src = url;
  });
}

function matrixToOutline(matrix: string[]): boolean[][] {
  return matrix.map((row) => row.split('').map((ch) => ch === '#'));
}

let cachedT26OutlinePromise: Promise<boolean[][]> | null = null;
let cachedBt5OutlinePromise: Promise<boolean[][]> | null = null;
const spriteCache = new Map<string, ProcessedTankSprites>();
const rawAssetCanvasCache = new Map<string, HTMLCanvasElement>();
let autoSaveInFlight: Promise<boolean> | null = null;
let autoSaveAttempted = false;

export const EDITABLE_ASSET_FILES = [
  't26_hull.png',
  't26_turret.png',
  'bt5_hull.png',
  'bt5_turret.png',
] as const;

export function clearSpriteCache(): void {
  spriteCache.clear();
  rawAssetCanvasCache.clear();
  cachedT26OutlinePromise = null;
  cachedBt5OutlinePromise = null;
}

export async function getRawT26Outline(): Promise<boolean[][]> {
  if (!cachedT26OutlinePromise) {
    cachedT26OutlinePromise = loadRawImageBinary(`/t26_raw.png?v=${Date.now()}`, T26_FALLBACK_MATRIX);
  }
  return cachedT26OutlinePromise;
}

export async function getRawBt5Outline(): Promise<boolean[][]> {
  if (!cachedBt5OutlinePromise) {
    cachedBt5OutlinePromise = loadRawImageBinary(`/bt5_raw.png?v=${Date.now()}`, BT5_FALLBACK_MATRIX);
  }
  return cachedBt5OutlinePromise;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/**
 * Loads an editable PNG file from /assets/ strictly bypassing browser cache (?v=Date.now()).
 * Returns null if the file does not exist yet (404).
 */
async function loadAssetCanvasNoCache(filename: string): Promise<HTMLCanvasElement | null> {
  if (rawAssetCanvasCache.has(filename)) {
    return rawAssetCanvasCache.get(filename)!;
  }
  try {
    const url = `/assets/${filename}?v=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('PNG decode failed'));
        el.src = objUrl;
      });
      const c = makeCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
      const ctx = c.getContext('2d');
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0);
      rawAssetCanvasCache.set(filename, c);
      return c;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  return c;
}

/**
 * Applies Soviet winter/summer camo ONLY to olive-green 4BO hull, fender, and turret armor pixels,
 * so any custom markings, stars, outlines, or steel turret ring painted in Paint.NET remain untouched.
 * For default '4bo', the loaded PNG is copied 1:1 verbatim.
 */
function applyCamoToAssetCanvas(src: HTMLCanvasElement, camo: CamoId, isTurret: boolean): HTMLCanvasElement {
  if (camo === '4bo') {
    return cloneCanvas(src);
  }
  const c = cloneCanvas(src);
  const ctx = c.getContext('2d')!;
  const w = c.width;
  const h = c.height;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (a < 20) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Identify olive-green 4BO armor tones (including shaded/highlighted fender bevels)
      const isOliveArmor = g >= r + 4 && g >= b + 10 && r >= 32 && r <= 155 && g >= 44 && g <= 175 && b <= 105;
      if (!isOliveArmor) continue;
      const col = getCamoColor(camo, x, y, isTurret, h);
      // Preserve relative brightness bevel from the original armor/fender pixel
      const origLum = (r + g + b) / 3;
      const refLum = (PALETTES['4bo'].base.r + PALETTES['4bo'].base.g + PALETTES['4bo'].base.b) / 3;
      const delta = Math.max(-18, Math.min(18, (origLum - refLum) * 0.6));
      data[i] = clampByte(col.r + delta);
      data[i + 1] = clampByte(col.g + delta);
      data[i + 2] = clampByte(col.b + delta);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function makeRawPreviewCanvas(outline: boolean[][]): HTMLCanvasElement {
  const h = outline.length;
  const w = outline[0].length;
  const rawPreviewCanvas = makeCanvas(w, h);
  const rpCtx = rawPreviewCanvas.getContext('2d')!;
  const rpImg = rpCtx.createImageData(w, h);
  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const isBlack = outline[ry][rx];
      const rpIdx = (ry * w + rx) * 4;
      rpImg.data[rpIdx] = isBlack ? 18 : 244;
      rpImg.data[rpIdx + 1] = isBlack ? 20 : 242;
      rpImg.data[rpIdx + 2] = isBlack ? 18 : 235;
      rpImg.data[rpIdx + 3] = 255;
    }
  }
  rpCtx.putImageData(rpImg, 0, 0);
  return rawPreviewCanvas;
}

function buildProceduralT26Base(outline: boolean[][], camo: CamoId = '4bo'): {
  hullCanvas: HTMLCanvasElement;
  turretCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  hullPivotX: number;
  hullPivotY: number;
  turretPivotX: number;
  turretPivotY: number;
} {
  const h = outline.length; // 47
  const w = outline[0].length; // 89

  const hullCanvas = makeCanvas(w, h);
  const hCtx = hullCanvas.getContext('2d')!;
  hCtx.imageSmoothingEnabled = false;
  const hImg = hCtx.createImageData(w, h);

  const tW = 92;
  const tH = 44;
  const tPivotX = 30;
  const tPivotY = 22;
  const turretCanvas = makeCanvas(tW, tH);
  const tCtx = turretCanvas.getContext('2d')!;
  tCtx.imageSmoothingEnabled = false;
  const tImg = tCtx.createImageData(tW, tH);

  // Raw turret pivot in left-facing coords: (45, 24) -> after 180° flip: (43, 22)
  const hullPivotX = w - 1 - 45;
  const hullPivotY = h - 1 - 24;

  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const isBlack = outline[ry][rx];
      const hx = w - 1 - rx;
      const hy = h - 1 - ry;

      const isFenderRow = ry <= 7 || ry >= 39;
      const isTurret = isTurretPixelRaw(rx, ry);
      const insideHull = isFenderRow || (ry >= 8 && ry <= 38 && rx >= 6 && rx <= 88);

      if (insideHull) {
        const hIdx = (hy * w + hx) * 4;
        if (isFenderRow) {
          // Solid camo-painted upper fenders / mudguards covering tracks completely
          const isOuterBorder = ry === 0 || ry === 46 || rx === 0 || rx === w - 1;
          const isInnerSeam = ry === 7 || ry === 39;
          const isPanelSeam = rx === 82 || rx === 6;
          if (isOuterBorder) {
            hImg.data[hIdx] = 16;
            hImg.data[hIdx + 1] = 18;
            hImg.data[hIdx + 2] = 14;
            hImg.data[hIdx + 3] = 255;
          } else if (isInnerSeam) {
            hImg.data[hIdx] = 22;
            hImg.data[hIdx + 1] = 24;
            hImg.data[hIdx + 2] = 20;
            hImg.data[hIdx + 3] = 255;
          } else if (isPanelSeam) {
            const c = getCamoColor(camo, hx, hy, false, h);
            hImg.data[hIdx] = clampByte(c.r - 28);
            hImg.data[hIdx + 1] = clampByte(c.g - 28);
            hImg.data[hIdx + 2] = clampByte(c.b - 24);
            hImg.data[hIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, hx, hy, false, h);
            let bevel = 0;
            if (ry === 1) bevel = 10;
            else if (ry === 6) bevel = -7;
            else if (ry === 40) bevel = 5;
            else if (ry === 45) bevel = -11;
            else if (ry >= 41 && ry <= 44) bevel = -4;
            if (rx <= 2 || rx >= 85) bevel -= 6;
            hImg.data[hIdx] = clampByte(c.r + bevel);
            hImg.data[hIdx + 1] = clampByte(c.g + bevel);
            hImg.data[hIdx + 2] = clampByte(c.b + bevel * 0.6);
            hImg.data[hIdx + 3] = 255;
          }
        } else if (!isTurret) {
          if (isBlack) {
            hImg.data[hIdx] = 16;
            hImg.data[hIdx + 1] = 18;
            hImg.data[hIdx + 2] = 14;
            hImg.data[hIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, hx, hy, false, h);
            hImg.data[hIdx] = c.r;
            hImg.data[hIdx + 1] = c.g;
            hImg.data[hIdx + 2] = c.b;
            hImg.data[hIdx + 3] = 255;
          }
        }
      }

      if (isTurret) {
        const tx = Math.round(tPivotX + (hx - hullPivotX));
        const ty = Math.round(tPivotY + (hy - hullPivotY));
        if (tx >= 0 && tx < tW && ty >= 0 && ty < tH) {
          const tIdx = (ty * tW + tx) * 4;
          if (isBlack) {
            tImg.data[tIdx] = 16;
            tImg.data[tIdx + 1] = 18;
            tImg.data[tIdx + 2] = 14;
            tImg.data[tIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, tx, ty, true, tH);
            const isBarrel = ry >= 23 && ry <= 26 && rx <= 27;
            const boost = isBarrel ? (ry === 24 ? 18 : -6) : 0;
            tImg.data[tIdx] = clampByte(c.r + boost);
            tImg.data[tIdx + 1] = clampByte(c.g + boost);
            tImg.data[tIdx + 2] = clampByte(c.b + boost);
            tImg.data[tIdx + 3] = 255;
          }
        }
      }
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  inpaintHullRoof(hCtx, hullPivotX, hullPivotY, camo);

  tCtx.putImageData(tImg, 0, 0);
  tCtx.fillStyle = '#121410';
  tCtx.fillRect(tPivotX - 18, tPivotY - 2, 1, 4);

  return { hullCanvas, turretCanvas, width: w, height: h, hullPivotX, hullPivotY, turretPivotX: tPivotX, turretPivotY: tPivotY };
}

function buildProceduralBt5Base(outline: boolean[][], camo: CamoId = '4bo'): {
  hullCanvas: HTMLCanvasElement;
  turretCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  hullPivotX: number;
  hullPivotY: number;
  turretPivotX: number;
  turretPivotY: number;
} {
  const h = outline.length; // 44
  const w = outline[0].length; // 118

  const hullCanvas = makeCanvas(w, h);
  const hCtx = hullCanvas.getContext('2d')!;
  hCtx.imageSmoothingEnabled = false;
  const hImg = hCtx.createImageData(w, h);

  const tW = 104;
  const tH = 44;
  const tPivotX = 32;
  const tPivotY = 22;
  const turretCanvas = makeCanvas(tW, tH);
  const tCtx = turretCanvas.getContext('2d')!;
  tCtx.imageSmoothingEnabled = false;
  const tImg = tCtx.createImageData(tW, tH);

  // Raw turret pivot in left-facing 118x44 coords: (49, 22) -> after 180° flip: (68, 21)
  const hullPivotX = w - 1 - 49;
  const hullPivotY = h - 1 - 22;

  for (let ry = 0; ry < h; ry++) {
    for (let rx = 0; rx < w; rx++) {
      const isBlack = outline[ry][rx];
      const hx = w - 1 - rx;
      const hy = h - 1 - ry;

      const isFenderRow = ry <= 6 || ry >= 37;
      const isTurret = isBt5TurretPixelRaw(rx, ry);
      const insideHull = isFenderRow || (ry >= 7 && ry <= 36 && rx >= 12 && rx <= 117);
      const isMtoGrilleZone = rx >= 89 && rx <= 101 && ry >= 10 && ry <= 33;

      if (insideHull) {
        const hIdx = (hy * w + hx) * 4;
        if (isFenderRow) {
          // Solid camo-painted BT-5 full-length fenders / mudguards covering tracks completely
          const isOuterBorder = ry === 0 || ry === 43 || rx === 0 || rx === w - 1;
          const isInnerHullSeam = (ry === 6 || ry === 37) && rx >= 37;
          const isSectionSeam = rx === 45 || rx === 81 || rx === 109;
          if (isOuterBorder) {
            hImg.data[hIdx] = 16;
            hImg.data[hIdx + 1] = 18;
            hImg.data[hIdx + 2] = 14;
            hImg.data[hIdx + 3] = 255;
          } else if (isInnerHullSeam) {
            hImg.data[hIdx] = 22;
            hImg.data[hIdx + 1] = 24;
            hImg.data[hIdx + 2] = 20;
            hImg.data[hIdx + 3] = 255;
          } else if (isSectionSeam) {
            const c = getCamoColor(camo, hx, hy, false, h);
            hImg.data[hIdx] = clampByte(c.r - 28);
            hImg.data[hIdx + 1] = clampByte(c.g - 28);
            hImg.data[hIdx + 2] = clampByte(c.b - 24);
            hImg.data[hIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, hx, hy, false, h);
            let bevel = 0;
            if (ry === 1) bevel = 10;
            else if (ry === 5) bevel = -6;
            else if (ry === 38) bevel = 5;
            else if (ry === 42) bevel = -11;
            else if (ry >= 39 && ry <= 41) bevel = -4;
            if (rx <= 3 || rx >= 113) bevel -= 6;
            hImg.data[hIdx] = clampByte(c.r + bevel);
            hImg.data[hIdx + 1] = clampByte(c.g + bevel);
            hImg.data[hIdx + 2] = clampByte(c.b + bevel * 0.6);
            hImg.data[hIdx + 3] = 255;
          }
        } else if (!isTurret) {
          if (isBlack) {
            hImg.data[hIdx] = isMtoGrilleZone ? 22 : 16;
            hImg.data[hIdx + 1] = isMtoGrilleZone ? 24 : 18;
            hImg.data[hIdx + 2] = isMtoGrilleZone ? 20 : 14;
            hImg.data[hIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, hx, hy, false, h);
            hImg.data[hIdx] = c.r;
            hImg.data[hIdx + 1] = c.g;
            hImg.data[hIdx + 2] = c.b;
            hImg.data[hIdx + 3] = 255;
          }
        }
      }

      if (isTurret) {
        const tx = Math.round(tPivotX + (hx - hullPivotX));
        const ty = Math.round(tPivotY + (hy - hullPivotY));
        if (tx >= 0 && tx < tW && ty >= 0 && ty < tH) {
          const tIdx = (ty * tW + tx) * 4;
          if (isBlack) {
            tImg.data[tIdx] = 15;
            tImg.data[tIdx + 1] = 17;
            tImg.data[tIdx + 2] = 13;
            tImg.data[tIdx + 3] = 255;
          } else {
            const c = getCamoColor(camo, tx, ty, true, tH);
            const isBarrel = ry >= 20 && ry <= 23 && rx <= 32;
            const boost = isBarrel ? (ry === 21 ? 18 : -6) : 0;
            tImg.data[tIdx] = clampByte(c.r + boost);
            tImg.data[tIdx + 1] = clampByte(c.g + boost);
            tImg.data[tIdx + 2] = clampByte(c.b + boost);
            tImg.data[tIdx + 3] = 255;
          }
        }
      }
    }
  }

  hCtx.putImageData(hImg, 0, 0);
  inpaintBt5HullRoof(hCtx, hullPivotX, hullPivotY, camo);

  tCtx.putImageData(tImg, 0, 0);
  tCtx.fillStyle = '#10120E';
  tCtx.fillRect(tPivotX - 21, tPivotY - 3, 1, 6);

  return { hullCanvas, turretCanvas, width: w, height: h, hullPivotX, hullPivotY, turretPivotX: tPivotX, turretPivotY: tPivotY };
}

/**
 * Slices raw T-26 & BT-5 sprites into clean hull (solid camo fenders, inpainted turret ring)
 * and turret (transparent background, exact pivot) base PNGs and sends them to POST /api/save-assets.
 */
export async function saveSplitAssetsToServer(overwrite = true): Promise<{
  ok: boolean;
  saved: string[];
  skipped: string[];
  error?: string;
}> {
  if (overwrite) {
    clearSpriteCache();
  }
  const [t26Outline, bt5Outline] = await Promise.all([getRawT26Outline(), getRawBt5Outline()]);
  const t26Base = buildProceduralT26Base(t26Outline, '4bo');
  const bt5Base = buildProceduralBt5Base(bt5Outline, '4bo');

  const files: Record<string, string> = {
    't26_hull.png': t26Base.hullCanvas.toDataURL('image/png'),
    't26_turret.png': t26Base.turretCanvas.toDataURL('image/png'),
    'bt5_hull.png': bt5Base.hullCanvas.toDataURL('image/png'),
    'bt5_turret.png': bt5Base.turretCanvas.toDataURL('image/png'),
  };

  try {
    const res = await fetch('/api/save-assets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ overwrite, files }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, saved: [], skipped: [], error: data?.error || 'Не удалось сохранить ассеты.' };
    }
    if (overwrite) {
      clearSpriteCache();
    }
    return {
      ok: true,
      saved: Array.isArray(data.saved) ? data.saved : [],
      skipped: Array.isArray(data.skipped) ? data.skipped : [],
    };
  } catch (err) {
    return {
      ok: false,
      saved: [],
      skipped: [],
      error: err instanceof Error ? err.message : 'Ошибка сети при сохранении ассетов.',
    };
  }
}

async function ensureAssetsExistOnFirstRun(): Promise<void> {
  if (autoSaveAttempted) return;
  if (!autoSaveInFlight) {
    autoSaveAttempted = true;
    autoSaveInFlight = saveSplitAssetsToServer(false)
      .then((r) => r.ok)
      .finally(() => {
        autoSaveInFlight = null;
      });
  }
  await autoSaveInFlight;
}

/**
 * Unified tank sprite loader for both Т-26 and БТ-5.
 */
export async function getProcessedTankSprites(
  tankId: TankId,
  camo: CamoId,
  turretLevel: 1 | 2
): Promise<ProcessedTankSprites> {
  if (tankId === 'bt5') {
    return getProcessedBt5Sprites(camo, turretLevel);
  }
  return getProcessedT26Sprites(camo, turretLevel);
}

/**
 * Loads editable T-26 hull/turret PNGs from /assets/ (auto-saving missing ones on first run),
 * supports manual Paint.NET edits with cache-busting, and keeps the level-2 conical turret.
 */
export async function getProcessedT26Sprites(
  camo: CamoId,
  turretLevel: 1 | 2
): Promise<ProcessedTankSprites> {
  const key = `t26_${camo}_${turretLevel}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const outline = await getRawT26Outline();
  const rawPreviewCanvas = makeRawPreviewCanvas(outline);

  let [diskHull, diskTurret] = await Promise.all([
    loadAssetCanvasNoCache('t26_hull.png'),
    loadAssetCanvasNoCache('t26_turret.png'),
  ]);

  if (!diskHull || !diskTurret) {
    await ensureAssetsExistOnFirstRun();
    [diskHull, diskTurret] = await Promise.all([
      loadAssetCanvasNoCache('t26_hull.png'),
      loadAssetCanvasNoCache('t26_turret.png'),
    ]);
  }

  let hullCanvas: HTMLCanvasElement;
  let turretCanvas: HTMLCanvasElement;
  let width = 89;
  let height = 47;
  const hullPivotX = 43;
  const hullPivotY = 22;
  const tPivotX = 30;
  const tPivotY = 22;

  if (diskHull && diskTurret) {
    width = diskHull.width;
    height = diskHull.height;
    hullCanvas = applyCamoToAssetCanvas(diskHull, camo, false);
    if (turretLevel === 1) {
      turretCanvas = applyCamoToAssetCanvas(diskTurret, camo, true);
    } else {
      turretCanvas = makeCanvas(92, 44);
      const tCtx = turretCanvas.getContext('2d')!;
      tCtx.imageSmoothingEnabled = false;
      drawTopConicalTurret(tCtx, tPivotX, tPivotY, camo);
    }
  } else {
    const base = buildProceduralT26Base(outline, camo);
    width = base.width;
    height = base.height;
    hullCanvas = base.hullCanvas;
    if (turretLevel === 1) {
      turretCanvas = base.turretCanvas;
    } else {
      turretCanvas = makeCanvas(92, 44);
      const tCtx = turretCanvas.getContext('2d')!;
      tCtx.imageSmoothingEnabled = false;
      drawTopConicalTurret(tCtx, tPivotX, tPivotY, camo);
    }
  }

  const result: ProcessedTankSprites = {
    width,
    height,
    hullPivotX,
    hullPivotY,
    turretCanvas,
    turretPivotX: tPivotX,
    turretPivotY: tPivotY,
    hullCanvas,
    rawPreviewCanvas,
    barrelTipDist: turretLevel === 2 ? 46 : 43,
  };
  spriteCache.set(key, result);
  return result;
}

function inpaintHullRoof(ctx: CanvasRenderingContext2D, px: number, py: number, camo: CamoId) {
  const pal = PALETTES[camo];
  const baseHex = `rgb(${pal.base.r},${pal.base.g},${pal.base.b})`;
  const shadowHex = `rgb(${pal.shadow.r},${pal.shadow.g},${pal.shadow.b})`;
  const hiHex = `rgb(${pal.highlight.r},${pal.highlight.g},${pal.highlight.b})`;
  const accentHex = `rgb(${pal.accent.r},${pal.accent.g},${pal.accent.b})`;

  // 1. Fill missing hull fighting compartment deck & front glacis slot where turret/barrel were cut out
  for (let y = 8; y <= 38; y++) {
    for (let x = 22; x <= 82; x++) {
      // Only fill transparent pixels left by turret separation
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      if (pixel[3] < 20) {
        const c = getCamoColor(camo, x, y, false, 47);
        ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // 2. Restore panel seam lines across roof
  ctx.fillStyle = '#191C16';
  ctx.fillRect(28, 8, 1, 31);
  ctx.fillRect(58, 8, 1, 31);

  // 3. Draw engine deck cooling louvers (МТО) at rear-left (since facing RIGHT)
  for (let i = 0; i < 4; i++) {
    const gx = 16 + i * 3;
    ctx.fillStyle = '#141712';
    ctx.fillRect(gx, 13, 1, 8);
    ctx.fillRect(gx, 24, 1, 8);
    ctx.fillStyle = hiHex;
    ctx.fillRect(gx + 1, 13, 1, 8);
  }

  // 4. Draw driver's roof armor & periscope hatch near front-right
  ctx.fillStyle = shadowHex;
  ctx.fillRect(62, 13, 8, 9);
  ctx.fillStyle = baseHex;
  ctx.fillRect(63, 14, 6, 7);
  ctx.fillStyle = '#161814';
  ctx.fillRect(62, 13, 8, 1);
  ctx.fillRect(62, 21, 8, 1);
  ctx.fillRect(62, 13, 1, 9);
  ctx.fillRect(69, 13, 1, 9);
  ctx.fillStyle = accentHex;
  ctx.fillRect(65, 16, 2, 3);

  // 5. Draw circular turret ring raceway (погон башни) centered at (px, py)
  const outerR = 13;
  const innerR = 10;
  for (let y = py - outerR - 1; y <= py + outerR + 1; y++) {
    for (let x = px - outerR - 1; x <= px + outerR + 1; x++) {
      const d = Math.hypot(x - px, y - py);
      if (d <= outerR + 0.5 && d >= outerR - 0.8) {
        ctx.fillStyle = '#121510'; // outer ring outline
        ctx.fillRect(x, y, 1, 1);
      } else if (d < outerR - 0.8 && d >= innerR) {
        ctx.fillStyle = d > outerR - 1.8 ? '#555B4F' : '#2C3028'; // machined steel bearing race
        ctx.fillRect(x, y, 1, 1);
      } else if (d < innerR) {
        // Dark interior fighting compartment floor visible if turret blows off
        const innerShade = Math.hypot(x - (px + 2), y - (py - 2)) < 5 ? '#1B1E18' : '#10120F';
        ctx.fillStyle = innerShade;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // 6. Turret ring rivets & internal ammo rack hint
  ctx.fillStyle = '#757B6E';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rx = Math.round(px + Math.cos(a) * 11.4);
    const ry = Math.round(py + Math.sin(a) * 11.4);
    ctx.fillRect(rx, ry, 1, 1);
  }
  // Subtle interior fighting seat & breech rail inside ring
  ctx.fillStyle = '#2A2520';
  ctx.fillRect(px - 5, py - 4, 4, 8);
  ctx.fillStyle = '#3B342C';
  ctx.fillRect(px + 2, py - 3, 4, 6);
}

function drawTopConicalTurret(ctx: CanvasRenderingContext2D, px: number, py: number, camo: CamoId) {
  const pal = PALETTES[camo];
  const baseHex = `rgb(${pal.base.r},${pal.base.g},${pal.base.b})`;
  const shadowHex = `rgb(${pal.shadow.r},${pal.shadow.g},${pal.shadow.b})`;
  const hiHex = `rgb(${pal.highlight.r},${pal.highlight.g},${pal.highlight.b})`;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  // Conical turret body (wider bustle & sloped front cheeks, facing RIGHT)
  const insideShape = (x: number, y: number): boolean => {
    const dx = x - px;
    const dy = Math.abs(y - py);
    // Elongated sloped hexagon-ellipse shape
    if (dx >= -19 && dx <= 16 && dy <= 14) {
      if (dx < -13) return dy <= 10 + (dx + 19) * 0.65;
      if (dx > 5) return dy <= 14 - (dx - 5) * 0.68;
      return dy <= 13.5 - Math.max(0, Math.abs(dx + 3) - 6) * 0.35;
    }
    // Front armored mantlet box
    if (dx > 15 && dx <= 20 && dy <= 6) return true;
    return false;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!insideShape(x, y)) continue;
      const isEdge =
        !insideShape(x - 1, y) ||
        !insideShape(x + 1, y) ||
        !insideShape(x, y - 1) ||
        !insideShape(x, y + 1);
      if (isEdge) {
        ctx.fillStyle = '#10120E';
        ctx.fillRect(x, y, 1, 1);
      } else {
        const c = getCamoColor(camo, x, y, true, h);
        ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Sloped top deck plate highlight (shows conical armor geometry)
  ctx.fillStyle = hiHex;
  ctx.fillRect(px - 10, py - 9, 14, 1);
  ctx.fillStyle = shadowHex;
  ctx.fillRect(px - 10, py + 8, 14, 1);

  // Twin rectangular armored hatches on conical roof
  const drawHatch = (hx: number, hy: number) => {
    ctx.fillStyle = '#141712';
    ctx.fillRect(hx, hy, 10, 7);
    ctx.fillStyle = baseHex;
    ctx.fillRect(hx + 1, hy + 1, 8, 5);
    ctx.fillStyle = hiHex;
    ctx.fillRect(hx + 1, hy + 1, 8, 1);
    ctx.fillStyle = '#141712';
    ctx.fillRect(hx + 7, hy + 3, 2, 1);
  };
  drawHatch(px - 11, py - 8);
  drawHatch(px - 11, py + 1);

  // Periscope cupolas
  ctx.fillStyle = '#141712';
  ctx.fillRect(px + 2, py - 7, 4, 4);
  ctx.fillRect(px + 2, py + 3, 4, 4);
  ctx.fillStyle = hiHex;
  ctx.fillRect(px + 3, py - 6, 2, 2);
  ctx.fillRect(px + 3, py + 4, 2, 2);

  // Upgraded thicker 45-мм 20-К barrel (slightly longer)
  ctx.fillStyle = '#10120E';
  ctx.fillRect(px + 19, py - 2, 27, 4);
  ctx.fillStyle = baseHex;
  ctx.fillRect(px + 19, py - 1, 26, 2);
  ctx.fillStyle = hiHex;
  ctx.fillRect(px + 19, py - 1, 25, 1);
  // Muzzle reinforcing collar
  ctx.fillStyle = '#10120E';
  ctx.fillRect(px + 44, py - 2, 2, 4);

  // Radio whip antenna (distinctive feature of T-26 obr. 1938)
  ctx.fillStyle = '#1E211C';
  ctx.fillRect(px - 17, py - 10, 2, 2);
  ctx.fillStyle = '#8F9588';
  ctx.fillRect(px - 22, py - 13, 6, 1);
  ctx.fillRect(px - 24, py - 14, 2, 1);
}

/**
 * Separates the attached raw BT-5 sprite (118x44, facing LEFT) into hull + turret layers,
 * rotates 180° to face RIGHT (0 rad), inpaints the hull roof under the turret ring while
 * keeping the boxy M-5 engine deck & wide black MTO radiator grilles intact on the hull,
 * optionally adds the level-2 commander's turret with handrail antenna (поручневая антенна),
 * and applies authentic Soviet camouflages.
 */
export async function getProcessedBt5Sprites(
  camo: CamoId,
  turretLevel: 1 | 2
): Promise<ProcessedTankSprites> {
  const key = `bt5_${camo}_${turretLevel}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const outline = await getRawBt5Outline();
  const rawPreviewCanvas = makeRawPreviewCanvas(outline);

  let [diskHull, diskTurret] = await Promise.all([
    loadAssetCanvasNoCache('bt5_hull.png'),
    loadAssetCanvasNoCache('bt5_turret.png'),
  ]);

  if (!diskHull || !diskTurret) {
    await ensureAssetsExistOnFirstRun();
    [diskHull, diskTurret] = await Promise.all([
      loadAssetCanvasNoCache('bt5_hull.png'),
      loadAssetCanvasNoCache('bt5_turret.png'),
    ]);
  }

  let hullCanvas: HTMLCanvasElement;
  let turretCanvas: HTMLCanvasElement;
  let width = 118;
  let height = 44;
  const hullPivotX = 68;
  const hullPivotY = 21;
  const tPivotX = 32;
  const tPivotY = 22;

  if (diskHull && diskTurret) {
    width = diskHull.width;
    height = diskHull.height;
    hullCanvas = applyCamoToAssetCanvas(diskHull, camo, false);
    turretCanvas = applyCamoToAssetCanvas(diskTurret, camo, true);
  } else {
    const base = buildProceduralBt5Base(outline, camo);
    width = base.width;
    height = base.height;
    hullCanvas = base.hullCanvas;
    turretCanvas = base.turretCanvas;
  }

  if (turretLevel === 2) {
    const tCtx = turretCanvas.getContext('2d')!;
    tCtx.imageSmoothingEnabled = false;
    drawBt5HandrailAntenna(tCtx, tPivotX, tPivotY);
  }

  const result: ProcessedTankSprites = {
    width,
    height,
    hullPivotX,
    hullPivotY,
    turretCanvas,
    turretPivotX: tPivotX,
    turretPivotY: tPivotY,
    hullCanvas,
    rawPreviewCanvas,
    barrelTipDist: 49,
  };
  spriteCache.set(key, result);
  return result;
}

function inpaintBt5HullRoof(ctx: CanvasRenderingContext2D, px: number, py: number, camo: CamoId) {
  const pal = PALETTES[camo];
  const baseHex = `rgb(${pal.base.r},${pal.base.g},${pal.base.b})`;
  const hiHex = `rgb(${pal.highlight.r},${pal.highlight.g},${pal.highlight.b})`;
  const shadowHex = `rgb(${pal.shadow.r},${pal.shadow.g},${pal.shadow.b})`;

  // 1. Fill transparent fighting compartment & nose deck gaps left after cutting out the turret/barrel
  for (let y = 7; y <= 36; y++) {
    for (let x = 44; x <= 105; x++) {
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      if (pixel[3] < 20) {
        const c = getCamoColor(camo, x, y, false, 44);
        ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // 2. Restore subtle front hull seam lines and driver's central armored hood
  ctx.fillStyle = shadowHex;
  ctx.fillRect(86, 17, 15, 9);
  ctx.fillStyle = baseHex;
  ctx.fillRect(87, 18, 13, 7);
  ctx.fillStyle = '#151812';
  ctx.fillRect(86, 17, 15, 1);
  ctx.fillRect(86, 25, 15, 1);
  ctx.fillRect(86, 17, 1, 9);
  ctx.fillRect(100, 17, 1, 9);
  ctx.fillStyle = hiHex;
  ctx.fillRect(88, 19, 10, 1);

  // 3. Refine BT-5 wide rear MTO radiator grilles (hx = 16..28, y = 10..33) with louver slats
  for (let y = 11; y <= 17; y += 2) {
    ctx.fillStyle = '#2B2F27';
    ctx.fillRect(17, y, 11, 1);
  }
  for (let y = 26; y <= 32; y += 2) {
    ctx.fillStyle = '#2B2F27';
    ctx.fillRect(17, y, 11, 1);
  }
  for (let y = 20; y <= 23; y += 2) {
    ctx.fillStyle = '#2B2F27';
    ctx.fillRect(17, y, 11, 1);
  }

  // 4. Draw hull roof armor seams
  ctx.fillStyle = '#181B15';
  ctx.fillRect(48, 7, 1, 30);
  ctx.fillRect(82, 7, 1, 30);

  // 5. Circular BT-5 turret ring raceway (погон башни)
  const outerR = 13;
  const innerR = 10;
  for (let y = py - outerR - 1; y <= py + outerR + 1; y++) {
    for (let x = px - outerR - 1; x <= px + outerR + 1; x++) {
      const d = Math.hypot(x - px, y - py);
      if (d <= outerR + 0.5 && d >= outerR - 0.8) {
        ctx.fillStyle = '#121510';
        ctx.fillRect(x, y, 1, 1);
      } else if (d < outerR - 0.8 && d >= innerR) {
        ctx.fillStyle = d > outerR - 1.8 ? '#585F52' : '#2C3028';
        ctx.fillRect(x, y, 1, 1);
      } else if (d < innerR) {
        ctx.fillStyle = Math.hypot(x - (px + 2), y - (py - 2)) < 5 ? '#1B1E18' : '#10120F';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  // Turret ring bolts
  ctx.fillStyle = '#7A8073';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.fillRect(Math.round(px + Math.cos(a) * 11.4), Math.round(py + Math.sin(a) * 11.4), 1, 1);
  }
  ctx.fillStyle = '#2A2520';
  ctx.fillRect(px - 6, py - 4, 4, 8);
  ctx.fillStyle = '#3B342C';
  ctx.fillRect(px + 2, py - 3, 4, 6);
}

/**
 * Draws the iconic BT-5 commander's handrail radio antenna (поручневая антенна)
 * looping around the turret sides and rear bustle for the upgraded level-2 turret (+20% view range).
 */
function drawBt5HandrailAntenna(ctx: CanvasRenderingContext2D, px: number, py: number) {
  const rail = '#B8BFA9';
  const railDark = '#1A1D16';
  const pts: Array<[number, number]> = [
    [px + 10, py - 12],
    [px + 4, py - 15],
    [px - 6, py - 15],
    [px - 17, py - 12],
    [px - 22, py - 7],
    [px - 22, py + 7],
    [px - 17, py + 12],
    [px - 6, py + 15],
    [px + 4, py + 15],
    [px + 10, py + 12],
  ];

  // Shadow outline
  ctx.strokeStyle = railDark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();

  // Metallic handrail tube
  ctx.strokeStyle = rail;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();

  // Insulator mounting brackets on turret sides
  ctx.fillStyle = '#D4882A';
  for (const [bx, by] of [
    [px + 9, py - 12],
    [px - 6, py - 14],
    [px - 21, py],
    [px - 6, py + 14],
    [px + 9, py + 12],
  ]) {
    ctx.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 2, 2);
  }
}
