import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import {
  getOrCreatePlayer,
  getPlayerProfileById,
  purchaseUpgrade,
  purchaseOrEquipCamo,
  selectTank,
  awardBattleRewards,
  getLeaderboard,
  UPGRADE_CATALOG,
  CAMO_CATALOG,
} from './database.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: (origin, cb) => cb(null, true),
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

app.set('trust proxy', 1);
app.use(express.json({ limit: '64kb' }));

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const ASSETS_DIR = path.resolve(PUBLIC_DIR, 'assets');
fs.mkdirSync(ASSETS_DIR, { recursive: true });

const ALLOWED_ASSET_FILES = new Set([
  't26_hull.png',
  't26_turret.png',
  'bt5_hull.png',
  'bt5_turret.png',
]);
const PNG_MAGIC = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_ASSET_BYTES = 2 * 1024 * 1024; // 2 MB cap per PNG

function setNoCacheHeaders(res: express.Response) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

app.get('/t26_raw.png', (_req, res) => {
  const spritePath = path.resolve(PUBLIC_DIR, 't26_raw.png');
  if (!spritePath.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(spritePath)) {
    res.status(404).send('Sprite not found');
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  setNoCacheHeaders(res);
  res.sendFile(spritePath);
});

app.get('/bt5_raw.png', (_req, res) => {
  const spritePath = path.resolve(PUBLIC_DIR, 'bt5_raw.png');
  if (!spritePath.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(spritePath)) {
    res.status(404).send('Sprite not found');
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  setNoCacheHeaders(res);
  res.sendFile(spritePath);
});

app.get('/assets/:filename', (req, res) => {
  const rawName = String(req.params.filename || '');
  if (path.basename(rawName) !== rawName || !ALLOWED_ASSET_FILES.has(rawName)) {
    res.status(404).send('Asset not found');
    return;
  }
  const assetPath = path.resolve(ASSETS_DIR, rawName);
  if (!assetPath.startsWith(ASSETS_DIR + path.sep) || !fs.existsSync(assetPath)) {
    res.status(404).send('Asset not found');
    return;
  }
  res.setHeader('Content-Type', 'image/png');
  setNoCacheHeaders(res);
  res.sendFile(assetPath);
});

app.post('/api/save-assets', express.json({ limit: '6mb' }), (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Некорректное тело запроса.' });
    return;
  }

  const overwrite = body.overwrite !== false;
  const entries: Array<[string, string]> = [];

  if (body.files && typeof body.files === 'object' && !Array.isArray(body.files)) {
    for (const [k, v] of Object.entries(body.files as Record<string, unknown>)) {
      if (typeof v === 'string') entries.push([k, v]);
    }
  } else if (typeof body.filename === 'string' && typeof body.dataUrl === 'string') {
    entries.push([body.filename, body.dataUrl]);
  }

  if (entries.length === 0) {
    res.status(400).json({ error: 'Не переданы файлы PNG для сохранения.' });
    return;
  }

  // Validate ALL entries strictly before writing anything to disk
  const validated: Array<{ name: string; targetPath: string; buffer: Buffer }> = [];
  for (const [rawName, dataUrl] of entries) {
    if (path.basename(rawName) !== rawName || !ALLOWED_ASSET_FILES.has(rawName)) {
      res.status(400).json({ error: `Недопустимое имя файла: ${rawName}` });
      return;
    }
    const targetPath = path.resolve(ASSETS_DIR, rawName);
    if (!targetPath.startsWith(ASSETS_DIR + path.sep)) {
      res.status(400).json({ error: `Недопустимый путь файла: ${rawName}` });
      return;
    }
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
    if (!match) {
      res.status(400).json({ error: `Некорректный формат PNG base64: ${rawName}` });
      return;
    }
    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length < 24 || buffer.length > MAX_ASSET_BYTES || !buffer.subarray(0, 8).equals(PNG_MAGIC)) {
      res.status(400).json({ error: `Повреждённый или слишком большой PNG: ${rawName}` });
      return;
    }
    validated.push({ name: rawName, targetPath, buffer });
  }

  const saved: string[] = [];
  const skipped: string[] = [];
  try {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
    for (const item of validated) {
      if (!overwrite && fs.existsSync(item.targetPath)) {
        skipped.push(item.name);
        continue;
      }
      const tmpPath = `${item.targetPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, item.buffer);
      fs.renameSync(tmpPath, item.targetPath);
      saved.push(item.name);
    }
    res.json({ ok: true, dir: 'public/assets', saved, skipped });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Ошибка записи PNG на диск.' });
  }
});

// --- REST API for SQLite Hangar Progression ---
app.get('/api/catalog', (_req, res) => {
  res.json({ upgrades: UPGRADE_CATALOG, camos: CAMO_CATALOG });
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({ players: getLeaderboard(10) });
});

app.post('/api/auth/login', (req, res) => {
  try {
    const profile = getOrCreatePlayer(req.body?.nickname);
    res.json({ profile });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Ошибка входа.' });
  }
});

app.get('/api/player/:id', (req, res) => {
  const profile = getPlayerProfileById(Number(req.params.id));
  if (!profile) {
    res.status(404).json({ error: 'Профиль не найден.' });
    return;
  }
  res.json({ profile });
});

app.post('/api/player/:id/upgrade', (req, res) => {
  try {
    const profile = purchaseUpgrade(Number(req.params.id), req.body?.tankId || 't26', req.body?.slot);
    res.json({ profile });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Не удалось купить модуль.' });
  }
});

app.post('/api/player/:id/camo', (req, res) => {
  try {
    const profile = purchaseOrEquipCamo(Number(req.params.id), req.body?.tankId || 't26', req.body?.camo);
    res.json({ profile });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Не удалось применить камуфляж.' });
  }
});

app.post('/api/player/:id/select-tank', (req, res) => {
  try {
    const profile = selectTank(Number(req.params.id), req.body?.tankId);
    res.json({ profile });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Не удалось выбрать машину.' });
  }
});

const lastTrainingReward = new Map<number, number>();
app.post('/api/player/:id/training-reward', (req, res) => {
  const id = Number(req.params.id);
  const now = Date.now();
  const prev = lastTrainingReward.get(id) || 0;
  if (now - prev < 10_000) {
    const existing = getPlayerProfileById(id);
    res.json({ profile: existing, throttled: true });
    return;
  }
  lastTrainingReward.set(id, now);
  const hits = Math.max(0, Math.min(20, Math.floor(Number(req.body?.hits) || 0)));
  const kills = Math.max(0, Math.min(5, Math.floor(Number(req.body?.kills) || 0)));
  const xp = hits * 10 + kills * 25;
  const silver = hits * 80 + kills * 200;
  const profile = awardBattleRewards(id, { xp, silver, isBattle: false, kills: 0 });
  if (!profile) {
    res.status(404).json({ error: 'Профиль не найден.' });
    return;
  }
  res.json({ profile, awarded: { xp, silver } });
});

// --- Server-Authoritative Multiplayer Room ("open-field") ---
const WORLD_W = 2400;
const WORLD_H = 1600;
const ROOM_ID = 'open-field';
const MIN_TOTAL_COMBATANTS = 6;
const MAX_PERSISTENT_WRECKS = 24;

// Allied crew replenishment zones in Open Field
const REPLENISH_ZONES: Record<1 | 2, { x: number; y: number; r: number }> = {
  1: { x: 290, y: 800, r: 155 },
  2: { x: WORLD_W - 290, y: 800, r: 155 },
};

type TankId = 't26' | 'bt5';

const VEHICLE_CONFIGS: Record<TankId, {
  halfL: number;
  halfW: number;
  mass: number;
  turretOffsetX: number;
  minCrewToOperate: number;
  maxAmmo: number;
  reloadSec: number;
  hullFront: number;
  hullFrontSlopeMult: number;
  hullSide: number;
  hullRear: number;
  turretArmorStock: number;
  turretArmorTop: number;
  mantletStock: number;
  mantletTop: number;
  stockTurretLabel: string;
  topTurretLabel: string;
  botMaxSpeedStock: number;
  botMaxSpeedTop: number;
  botTurnSpeedStock: number;
  botTurnSpeedTop: number;
  viewRangeTopMult: number;
  repairSecStock: number;
  repairSecTop: number;
}> = {
  t26: {
    halfL: 37.5,
    halfW: 19.5,
    mass: 9.4,
    turretOffsetX: 0,
    minCrewToOperate: 2,
    maxAmmo: 48,
    reloadSec: 3.8,
    hullFront: 15,
    hullFrontSlopeMult: 1.0,
    hullSide: 15,
    hullRear: 15,
    turretArmorStock: 15,
    turretArmorTop: 18,
    mantletStock: 20,
    mantletTop: 25,
    stockTurretLabel: 'Цилиндрическая башня',
    topTurretLabel: 'Коническая башня',
    botMaxSpeedStock: 76,
    botMaxSpeedTop: 92,
    botTurnSpeedStock: 1.35,
    botTurnSpeedTop: 1.7,
    viewRangeTopMult: 1.0,
    repairSecStock: 4.5,
    repairSecTop: 3.2,
  },
  bt5: {
    halfL: 56,
    halfW: 22.5,
    mass: 11.5,
    turretOffsetX: 8.5,
    minCrewToOperate: 2,
    maxAmmo: 48,
    reloadSec: 3.6,
    hullFront: 13,
    hullFrontSlopeMult: 1.24,
    hullSide: 13,
    hullRear: 10,
    turretArmorStock: 13,
    turretArmorTop: 13,
    mantletStock: 15,
    mantletTop: 15,
    stockTurretLabel: 'Башня БТ-5 (сток)',
    topTurretLabel: 'Башня с поручневой антенной',
    botMaxSpeedStock: 118,
    botMaxSpeedTop: 130,
    botTurnSpeedStock: 1.65,
    botTurnSpeedTop: 1.98,
    viewRangeTopMult: 1.2,
    repairSecStock: 4.3,
    repairSecTop: 3.0,
  },
};

function getVehicleCfg(tankId?: string | null) {
  return tankId === 'bt5' ? VEHICLE_CONFIGS.bt5 : VEHICLE_CONFIGS.t26;
}

interface OBB {
  x: number;
  y: number;
  angle: number;
  halfL: number;
  halfW: number;
}

interface LocalBox {
  id: string;
  label: string;
  x: number;
  y: number;
  halfL: number;
  halfW: number;
  inTurret?: boolean;
  isTrack?: boolean;
  isAmmoRack?: boolean;
}

interface LocalCrewCircle {
  id: 'driver' | 'gunner' | 'commander_loader';
  label: string;
  x: number;
  y: number;
  r: number;
  inTurret?: boolean;
}

const T26_HULL_HITBOXES: LocalBox[] = [
  { id: 'track_l', label: 'Левая гусеница', x: 0, y: -16.8, halfL: 36.8, halfW: 3.4, isTrack: true },
  { id: 'track_r', label: 'Правая гусеница', x: 0, y: 16.8, halfL: 36.8, halfW: 3.4, isTrack: true },
  { id: 'engine', label: 'Двигатель', x: -22.5, y: 0, halfL: 7.5, halfW: 6.2 },
  { id: 'fuel_tank', label: 'Топливный бак', x: -19.5, y: -9.8, halfL: 5.5, halfW: 3.2 },
  { id: 'transmission', label: 'Трансмиссия', x: 26.5, y: 0, halfL: 4.5, halfW: 7.0 },
  { id: 'ammo_rack_l', label: 'БК левый борт', x: -5, y: -10.5, halfL: 7.4, halfW: 2.8, isAmmoRack: true },
  { id: 'ammo_rack_r', label: 'БК правый борт', x: -5, y: 10.5, halfL: 7.4, halfW: 2.8, isAmmoRack: true },
];

const T26_TURRET_HITBOXES: LocalBox[] = [
  { id: 'turret_drive', label: 'Привод башни', x: -0.5, y: 0, halfL: 6.4, halfW: 6.8, inTurret: true },
  { id: 'breech', label: 'Казённик орудия', x: 3.5, y: 0, halfL: 4.8, halfW: 3.4, inTurret: true },
  { id: 'barrel', label: 'Ствол', x: 20.0, y: 0, halfL: 12.0, halfW: 1.8, inTurret: true },
  { id: 'ammo_rack_turret', label: 'БК башни', x: -8.5, y: 0, halfL: 3.2, halfW: 5.6, inTurret: true, isAmmoRack: true },
];

const T26_CREW_HITBOXES: LocalCrewCircle[] = [
  { id: 'driver', label: 'Мехвод', x: 15.0, y: 5.8, r: 3.8 },
  { id: 'gunner', label: 'Наводчик', x: -2.0, y: 5.4, r: 3.6, inTurret: true },
  { id: 'commander_loader', label: 'Командир / Заряж.', x: -2.0, y: -5.4, r: 3.6, inTurret: true },
];

const BT5_HULL_HITBOXES: LocalBox[] = [
  { id: 'track_l', label: 'Левая гусеница', x: 0, y: -19.2, halfL: 55.0, halfW: 3.4, isTrack: true },
  { id: 'track_r', label: 'Правая гусеница', x: 0, y: 19.2, halfL: 55.0, halfW: 3.4, isTrack: true },
  { id: 'engine', label: 'Двигатель М-5', x: -24.5, y: 0, halfL: 12.0, halfW: 9.0 },
  { id: 'fuel_tank', label: 'Топливные баки', x: -8.0, y: -11.5, halfL: 7.5, halfW: 3.6 },
  { id: 'transmission', label: 'Трансмиссия', x: -43.0, y: 0, halfL: 6.5, halfW: 9.0 },
  { id: 'ammo_rack_l', label: 'БК левый борт', x: 10.5, y: -12.0, halfL: 9.0, halfW: 3.1, isAmmoRack: true },
  { id: 'ammo_rack_r', label: 'БК правый борт', x: 10.5, y: 12.0, halfL: 9.0, halfW: 3.1, isAmmoRack: true },
];

const BT5_TURRET_HITBOXES: LocalBox[] = [
  { id: 'turret_drive', label: 'Привод башни', x: -0.5, y: 0, halfL: 7.0, halfW: 7.2, inTurret: true },
  { id: 'breech', label: 'Казённик орудия', x: 4.5, y: 0, halfL: 5.2, halfW: 3.6, inTurret: true },
  { id: 'barrel', label: 'Ствол', x: 24.0, y: 0, halfL: 13.5, halfW: 1.9, inTurret: true },
  { id: 'ammo_rack_turret', label: 'БК кормы башни', x: -11.0, y: 0, halfL: 4.6, halfW: 5.8, inTurret: true, isAmmoRack: true },
];

const BT5_CREW_HITBOXES: LocalCrewCircle[] = [
  { id: 'driver', label: 'Мехвод', x: 35.0, y: 0, r: 4.2 },
  { id: 'gunner', label: 'Наводчик', x: -1.5, y: 5.6, r: 3.8, inTurret: true },
  { id: 'commander_loader', label: 'Командир / Заряж.', x: -1.5, y: -5.6, r: 3.8, inTurret: true },
];

function getVehicleHitboxes(tankId: TankId) {
  return tankId === 'bt5'
    ? { hull: BT5_HULL_HITBOXES, turret: BT5_TURRET_HITBOXES, crew: BT5_CREW_HITBOXES }
    : { hull: T26_HULL_HITBOXES, turret: T26_TURRET_HITBOXES, crew: T26_CREW_HITBOXES };
}

interface ServerCrewState {
  driver: number;
  gunner: number;
  commander_loader: number;
}

interface ServerAmmoRack {
  id: 'ammo_rack_l' | 'ammo_rack_r' | 'ammo_rack_turret';
  label: string;
  hp: number;
  shells: number;
  capacity: number;
  inTurret: boolean;
}

interface ServerModuleState {
  engine: number;
  transmission: number;
  fuel_tank: number;
  turret_drive: number;
  breech: number;
  barrel: number;
  track_l: number;
  track_r: number;
  ammo_rack_l: number;
  ammo_rack_r: number;
  ammo_rack_turret: number;
}

interface ServerAmmoCounts {
  br240: number;
  br240p: number;
  of240: number;
}

/**
 * UNIFIED TankEntity CLASS — shared identically by BOTH live players and AI bots.
 * Zero shortcuts or separate HP logic for bots!
 */
class TankEntity {
  public id: string;
  public tankId: TankId;
  public halfL: number;
  public halfW: number;
  public turretOffsetX: number;
  public playerId: number | null;
  public nickname: string;
  public team: 1 | 2;
  public isBot: boolean;
  public minCrewToOperate: number;
  public x: number;
  public y: number;
  public hullAngle: number;
  public turretAngle: number;
  public speed = 0;
  public mass: number;
  public vx = 0; // residual push/slide velocity X
  public vy = 0; // residual push/slide velocity Y
  public angVel = 0; // angular velocity from off-center ram torque
  public turretLevel: 1 | 2;
  public engineLevel: 1 | 2;
  public chassisLevel: 1 | 2;
  public camo: '4bo' | 'winter' | 'summer';
  public alive = true;
  public turretBlown = false;
  public onFire = false;
  public fpeCharges = 2; // 2 fire extinguisher charges for players (bots never use FPE!)
  public fpeTimer = 0; // 2s lock during extinguishing
  public reloadTimer = 0;
  public repairTimer = 0;
  public replenishTimer = 0; // 10s crew replenishment timer
  public crewReplenished = false; // 1x per battle
  public respawnTimer = 0;
  public kills = 0;
  public hits = 0;
  public ricochets = 0;
  public deaths = 0;
  public xpEarned = 0;
  public silverEarned = 0;
  public crew: ServerCrewState;
  public modules: ServerModuleState;
  public ammoRacks: ServerAmmoRack[];
  public ammoLoadout: ServerAmmoCounts;
  public ammoRemaining: ServerAmmoCounts;
  public aiWaypointX = WORLD_W / 2;
  public aiWaypointY = WORLD_H / 2;
  public aiThinkTimer = 0;
  public aiStrafeDir = 1;
  public aiReverseTimer = 0;
  public aiReverseDir = 1;
  public aiStuckTimer = 0;
  public lastPosX = WORLD_W / 2;
  public lastPosY = WORLD_H / 2;
  public lastSeen = Date.now();
  public inBush = false;
  public spottedTimer = 0;

  constructor(params: {
    id: string;
    tankId?: TankId;
    playerId: number | null;
    nickname: string;
    team: 1 | 2;
    isBot: boolean;
    x: number;
    y: number;
    angle: number;
    turretLevel: 1 | 2;
    engineLevel: 1 | 2;
    chassisLevel: 1 | 2;
    camo: '4bo' | 'winter' | 'summer';
    loadout: ServerAmmoCounts;
  }) {
    const tid: TankId = params.tankId === 'bt5' ? 'bt5' : 't26';
    const cfg = getVehicleCfg(tid);
    this.id = params.id;
    this.tankId = tid;
    this.halfL = cfg.halfL;
    this.halfW = cfg.halfW;
    this.turretOffsetX = cfg.turretOffsetX;
    this.playerId = params.playerId;
    this.nickname = params.nickname;
    this.team = params.team;
    this.isBot = params.isBot;
    this.fpeCharges = params.isBot ? 0 : 2;
    this.mass = cfg.mass;
    this.minCrewToOperate = cfg.minCrewToOperate;
    this.x = params.x;
    this.y = params.y;
    this.lastPosX = params.x;
    this.lastPosY = params.y;
    this.hullAngle = params.angle;
    this.turretAngle = params.angle;
    this.turretLevel = params.turretLevel;
    this.engineLevel = params.engineLevel;
    this.chassisLevel = params.chassisLevel;
    this.camo = params.camo;
    this.crew = freshCrew();
    this.modules = freshModules();
    this.ammoLoadout = { ...params.loadout };
    this.ammoRemaining = { ...params.loadout };
    this.ammoRacks = createAmmoRacks(
      params.loadout.br240 + params.loadout.br240p + params.loadout.of240
    );
  }

  public aliveCrewCount(): number {
    let n = 0;
    if (this.crew.driver > 0) n++;
    if (this.crew.gunner > 0) n++;
    if (this.crew.commander_loader > 0) n++;
    return n;
  }

  public isMobilityDisabled(): boolean {
    return (
      !this.alive ||
      this.fpeTimer > 0 ||
      this.repairTimer > 0 ||
      this.replenishTimer > 0 ||
      this.crew.driver <= 0 ||
      this.modules.engine <= 34 ||
      this.modules.transmission <= 34 ||
      this.modules.track_l <= 34 ||
      this.modules.track_r <= 34
    );
  }

  public isTurretJammed(): boolean {
    return (
      this.turretBlown ||
      this.crew.gunner <= 0 ||
      this.modules.turret_drive <= 34
    );
  }

  public canFire(): boolean {
    return (
      this.alive &&
      this.reloadTimer <= 0 &&
      this.fpeTimer <= 0 &&
      this.modules.breech > 0 &&
      this.modules.barrel > 0
    );
  }

  public useFireExtinguisher(): boolean {
    // Bots NEVER extinguish fires!
    if (this.isBot || !this.alive || !this.onFire || this.fpeCharges <= 0 || this.fpeTimer > 0) {
      return false;
    }
    this.fpeCharges--;
    this.onFire = false;
    this.fpeTimer = 2.0; // Locks movement & shooting for 2s while crew fights fire
    this.speed = 0;
    return true;
  }

  public startRepair(): boolean {
    if (!this.alive || this.repairTimer > 0 || this.fpeTimer > 0) return false;
    const cfg = getVehicleCfg(this.tankId);
    this.repairTimer = this.chassisLevel === 2 ? cfg.repairSecTop : cfg.repairSecStock;
    this.speed = 0;
    return true;
  }

  public startReplenish(): boolean {
    if (!this.alive || this.crewReplenished || this.replenishTimer > 0) return false;
    if (this.aliveCrewCount() >= 3 || this.aliveCrewCount() < this.minCrewToOperate) return false;
    const z = REPLENISH_ZONES[this.team];
    if (Math.hypot(this.x - z.x, this.y - z.y) > z.r) return false;
    if (Math.abs(this.speed) > 10) return false;
    this.replenishTimer = 10.0;
    this.speed = 0;
    return true;
  }

  public tickStatus(dt: number): { diedByFire: 'ammo_rack' | 'crew_ko' | null; detonatedRackId: string | null } {
    this.reloadTimer = Math.max(0, this.reloadTimer - dt);
    this.fpeTimer = Math.max(0, this.fpeTimer - dt);
    this.spottedTimer = Math.max(0, this.spottedTimer - dt);

    // Unified fire damage: harms adjacent modules, crew, and can detonate non-empty ammo racks!
    if (this.onFire) {
      this.modules.engine = Math.max(0, this.modules.engine - 10 * dt);
      this.modules.fuel_tank = Math.max(0, this.modules.fuel_tank - 12 * dt);
      this.modules.transmission = Math.max(0, this.modules.transmission - 4.5 * dt);
      this.modules.ammo_rack_l = Math.max(0, this.modules.ammo_rack_l - 8.5 * dt);
      this.modules.ammo_rack_r = Math.max(0, this.modules.ammo_rack_r - 8.5 * dt);
      this.modules.ammo_rack_turret = Math.max(0, this.modules.ammo_rack_turret - 5.5 * dt);
      this.crew.driver = Math.max(0, this.crew.driver - 5.5 * dt);
      this.crew.gunner = Math.max(0, this.crew.gunner - 4.5 * dt);
      this.crew.commander_loader = Math.max(0, this.crew.commander_loader - 4.5 * dt);

      for (const r of this.ammoRacks) {
        r.hp = this.modules[r.id];
        if (r.shells > 0 && r.hp <= 30) {
          this.alive = false;
          this.turretBlown = true;
          this.onFire = false;
          this.respawnTimer = 4.5;
          this.deaths++;
          return { diedByFire: 'ammo_rack', detonatedRackId: r.id };
        }
      }

      if (this.aliveCrewCount() < this.minCrewToOperate) {
        this.alive = false;
        this.onFire = false;
        this.respawnTimer = 4.5;
        this.deaths++;
        return { diedByFire: 'crew_ko', detonatedRackId: null };
      }
    }

    // Repair tick (does NOT extinguish fires — fires require FPE key 6!)
    if (this.repairTimer > 0) {
      this.repairTimer = Math.max(0, this.repairTimer - dt);
      if (this.repairTimer === 0) {
        this.modules.track_l = Math.max(this.modules.track_l, 85);
        this.modules.track_r = Math.max(this.modules.track_r, 85);
        this.modules.turret_drive = Math.max(this.modules.turret_drive, 85);
        this.modules.breech = Math.max(this.modules.breech, 80);
        this.modules.barrel = Math.max(this.modules.barrel, 80);
        this.modules.transmission = Math.max(this.modules.transmission, 80);
        this.modules.engine = Math.max(this.modules.engine, 75);
      }
    }

    // Crew replenishment tick (10s -> restores 1 knocked-out crew member)
    if (this.replenishTimer > 0) {
      this.replenishTimer = Math.max(0, this.replenishTimer - dt);
      if (this.replenishTimer === 0) {
        if (this.crew.driver <= 0) this.crew.driver = 100;
        else if (this.crew.gunner <= 0) this.crew.gunner = 100;
        else if (this.crew.commander_loader <= 0) this.crew.commander_loader = 100;
        this.crewReplenished = true;
      }
    }

    return { diedByFire: null, detonatedRackId: null };
  }

  public resetForRespawn(sp: { x: number; y: number; angle: number }) {
    this.x = sp.x;
    this.y = sp.y;
    this.hullAngle = sp.angle;
    this.turretAngle = sp.angle;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
    this.angVel = 0;
    this.aiReverseTimer = 0;
    this.aiStuckTimer = 0;
    this.lastPosX = sp.x;
    this.lastPosY = sp.y;
    this.alive = true;
    this.turretBlown = false;
    this.onFire = false;
    this.fpeCharges = this.isBot ? 0 : 2;
    this.fpeTimer = 0;
    this.reloadTimer = 0;
    this.repairTimer = 0;
    this.replenishTimer = 0;
    this.crewReplenished = false;
    this.respawnTimer = 0;
    this.crew = freshCrew();
    this.modules = freshModules();
    this.ammoRemaining = { ...this.ammoLoadout };
    this.ammoRacks = createAmmoRacks(
      this.ammoLoadout.br240 + this.ammoLoadout.br240p + this.ammoLoadout.of240
    );
  }
}

interface ServerWreck {
  id: string;
  tankId: TankId;
  x: number;
  y: number;
  hullAngle: number;
  turretAngle: number;
  turretBlown: boolean;
  camo: '4bo' | 'winter' | 'summer';
  turretLevel: 1 | 2;
  halfL: number;
  halfW: number;
  mass: number;
  vx: number;
  vy: number;
  angVel: number;
  isStaticProp?: boolean;
}

interface ServerProjectile {
  id: string;
  ownerId: string;
  ownerTeam: 1 | 2;
  shellType: 'br240' | 'br240p' | 'of240';
  x: number;
  y: number;
  vx: number;
  vy: number;
  penetration: number;
  life: number;
  ricochets?: number;
  lastRicochetId?: string;
}

interface StaticProp {
  id: string;
  kind: 'bush' | 'crater';
  x: number;
  y: number;
  radius: number;
  angle: number;
}

function getOBBCorners(obb: OBB) {
  const c = Math.cos(obb.angle);
  const s = Math.sin(obb.angle);
  return [
    { x: obb.x + obb.halfL * c - obb.halfW * s, y: obb.y + obb.halfL * s + obb.halfW * c },
    { x: obb.x + obb.halfL * c + obb.halfW * s, y: obb.y + obb.halfL * s - obb.halfW * c },
    { x: obb.x - obb.halfL * c + obb.halfW * s, y: obb.y - obb.halfL * s - obb.halfW * c },
    { x: obb.x - obb.halfL * c - obb.halfW * s, y: obb.y - obb.halfL * s + obb.halfW * c },
  ];
}

function testOBBCollision(
  a: OBB,
  b: OBB
): { collided: boolean; nx: number; ny: number; depth: number; contactX: number; contactY: number } {
  const ca = Math.cos(a.angle);
  const sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle);
  const sb = Math.sin(b.angle);
  const axes = [
    { x: ca, y: sa },
    { x: -sa, y: ca },
    { x: cb, y: sb },
    { x: -sb, y: cb },
  ];
  const cornersA = getOBBCorners(a);
  const cornersB = getOBBCorners(b);
  let minOverlap = Infinity;
  let bestNx = 1;
  let bestNy = 0;

  for (const ax of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const pr = p.x * ax.x + p.y * ax.y;
      if (pr < minA) minA = pr;
      if (pr > maxA) maxA = pr;
    }
    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const pr = p.x * ax.x + p.y * ax.y;
      if (pr < minB) minB = pr;
      if (pr > maxB) maxB = pr;
    }
    const ov = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (ov <= 0) return { collided: false, nx: 0, ny: 0, depth: 0, contactX: 0, contactY: 0 };
    if (ov < minOverlap) {
      minOverlap = ov;
      bestNx = ax.x;
      bestNy = ax.y;
    }
  }
  if ((a.x - b.x) * bestNx + (a.y - b.y) * bestNy < 0) {
    bestNx = -bestNx;
    bestNy = -bestNy;
  }

  // Contact point estimated from deepest penetrating corners along MTV normal
  const eps = 1.5;
  let minProjA = Infinity;
  for (const p of cornersA) {
    const pr = p.x * bestNx + p.y * bestNy;
    if (pr < minProjA) minProjA = pr;
  }
  const supA = cornersA.filter((p) => p.x * bestNx + p.y * bestNy <= minProjA + eps);
  let maxProjB = -Infinity;
  for (const p of cornersB) {
    const pr = p.x * bestNx + p.y * bestNy;
    if (pr > maxProjB) maxProjB = pr;
  }
  const supB = cornersB.filter((p) => p.x * bestNx + p.y * bestNy >= maxProjB - eps);
  const avgA = supA.reduce((acc, p) => ({ x: acc.x + p.x / supA.length, y: acc.y + p.y / supA.length }), { x: 0, y: 0 });
  const avgB = supB.reduce((acc, p) => ({ x: acc.x + p.x / supB.length, y: acc.y + p.y / supB.length }), { x: 0, y: 0 });
  return {
    collided: true,
    nx: bestNx,
    ny: bestNy,
    depth: minOverlap,
    contactX: (avgA.x + avgB.x) * 0.5,
    contactY: (avgA.y + avgB.y) * 0.5,
  };
}

function segmentIntersectsOBB(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obb: OBB
): { x: number; y: number; t: number; nx: number; ny: number } | null {
  const cos = Math.cos(-obb.angle);
  const sin = Math.sin(-obb.angle);
  const lx1 = (x1 - obb.x) * cos - (y1 - obb.y) * sin;
  const ly1 = (x1 - obb.x) * sin + (y1 - obb.y) * cos;
  const lx2 = (x2 - obb.x) * cos - (y2 - obb.y) * sin;
  const ly2 = (x2 - obb.x) * sin + (y2 - obb.y) * cos;
  const dx = lx2 - lx1;
  const dy = ly2 - ly1;

  let tmin = 0;
  let tmax = 1;
  let lnx = 0;
  let lny = 0;

  if (Math.abs(dx) < 1e-8) {
    if (lx1 < -obb.halfL || lx1 > obb.halfL) return null;
  } else {
    let t1 = (-obb.halfL - lx1) / dx;
    let t2 = (obb.halfL - lx1) / dx;
    let nx = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      nx = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      lnx = nx;
      lny = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (ly1 < -obb.halfW || ly1 > obb.halfW) return null;
  } else {
    let t1 = (-obb.halfW - ly1) / dy;
    let t2 = (obb.halfW - ly1) / dy;
    let ny = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      ny = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      lnx = 0;
      lny = ny;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmin < 0 || tmin > 1) return null;
  if (lnx === 0 && lny === 0) {
    const distX = obb.halfL - Math.abs(lx1);
    const distY = obb.halfW - Math.abs(ly1);
    if (distX < distY) lnx = lx1 >= 0 ? 1 : -1;
    else lny = ly1 >= 0 ? 1 : -1;
  }
  const wc = Math.cos(obb.angle);
  const ws = Math.sin(obb.angle);
  return {
    x: x1 + (x2 - x1) * tmin,
    y: y1 + (y2 - y1) * tmin,
    t: tmin,
    nx: lnx * wc - lny * ws,
    ny: lnx * ws + lny * wc,
  };
}

function lineIntersectsCircle(x1: number, y1: number, x2: number, y2: number, cx: number, cy: number, r: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(cx - x1, cy - y1) <= r;
  let t = ((cx - x1) * dx + (cy - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy)) <= r;
}

function createOpenFieldProps(): StaticProp[] {
  const props: StaticProp[] = [];
  const bushes = [
    [520, 420, 58], [640, 390, 48], [920, 540, 62], [1480, 510, 64],
    [1760, 420, 52], [1880, 460, 56], [480, 1140, 60], [610, 1190, 50],
    [980, 1080, 62], [1420, 1050, 60], [1740, 1160, 56], [1190, 790, 56],
    [320, 780, 58], [2060, 820, 58], [1200, 300, 54], [1200, 1300, 54],
  ];
  bushes.forEach(([x, y, r], i) =>
    props.push({ id: `bush_${i}`, kind: 'bush', x, y, radius: r, angle: (i * 1.1) % (Math.PI * 2) })
  );
  const craters = [
    [760, 760, 34], [1120, 640, 28], [1340, 880, 36], [1640, 760, 32],
    [880, 960, 26], [1500, 1260, 30], [720, 320, 28], [1620, 340, 30],
    [1040, 1240, 34], [420, 960, 24],
  ];
  craters.forEach(([x, y, r], i) =>
    props.push({ id: `crater_${i}`, kind: 'crater', x, y, radius: r, angle: (i * 0.7) % (Math.PI * 2) })
  );
  return props;
}

function createInitialWrecks(): ServerWreck[] {
  const layout: Array<[number, number, number]> = [
    [840, 640, 0.4], [1540, 920, 2.5], [1190, 520, 1.3],
    [1220, 1100, -0.7], [600, 820, 0.15], [1800, 790, 3.0],
  ];
  return layout.map(([x, y, a], i) => {
    const isBt5 = i % 3 === 1;
    const cfg = isBt5 ? VEHICLE_CONFIGS.bt5 : VEHICLE_CONFIGS.t26;
    return {
      id: `static_wreck_${i}`,
      tankId: isBt5 ? 'bt5' : 't26',
      x,
      y,
      hullAngle: a,
      turretAngle: a + 0.5,
      turretBlown: i % 2 === 0,
      camo: '4bo',
      turretLevel: 1,
      halfL: cfg.halfL,
      halfW: cfg.halfW,
      mass: cfg.mass,
      vx: 0,
      vy: 0,
      angVel: 0,
      isStaticProp: true,
    };
  });
}

const mapProps = createOpenFieldProps();
const wrecks: ServerWreck[] = createInitialWrecks();
const tanks = new Map<string, TankEntity>();
const projectiles = new Map<string, ServerProjectile>();

const BOT_NAMES = [
  'Бот-Василий', 'Бот-Григорий', 'Бот-Алексей', 'Бот-Степан',
  'Бот-Кузьма', 'Бот-Фёдор', 'Бот-Тимофей', 'Бот-Николай',
];

function freshCrew(): ServerCrewState {
  return { driver: 100, gunner: 100, commander_loader: 100 };
}

function freshModules(): ServerModuleState {
  return {
    engine: 100,
    transmission: 100,
    fuel_tank: 100,
    turret_drive: 100,
    breech: 100,
    barrel: 100,
    track_l: 100,
    track_r: 100,
    ammo_rack_l: 100,
    ammo_rack_r: 100,
    ammo_rack_turret: 100,
  };
}

function clampAmmoLoadout(raw: unknown): ServerAmmoCounts {
  const obj = (raw || {}) as Record<string, unknown>;
  let br240 = Math.max(0, Math.min(48, Math.floor(Number(obj.br240) || 20)));
  let br240p = Math.max(0, Math.min(48, Math.floor(Number(obj.br240p) || 10)));
  let of240 = Math.max(0, Math.min(48, Math.floor(Number(obj.of240) || 6)));
  const max = VEHICLE_CONFIGS.t26.maxAmmo;
  while (br240 + br240p + of240 > max) {
    if (of240 > 0) of240--;
    else if (br240p > 0) br240p--;
    else br240--;
  }
  if (br240 + br240p + of240 === 0) br240 = 12;
  return { br240, br240p, of240 };
}

function createAmmoRacks(totalShells: number): ServerAmmoRack[] {
  let rem = Math.max(0, Math.min(VEHICLE_CONFIGS.t26.maxAmmo, Math.floor(totalShells)));
  const turret = Math.min(12, Math.floor(rem * 0.28));
  rem -= turret;
  const left = Math.min(18, Math.ceil(rem / 2));
  rem -= left;
  const right = Math.min(18, rem);
  return [
    { id: 'ammo_rack_l', label: 'БК левый борт', hp: 100, shells: left, capacity: 18, inTurret: false },
    { id: 'ammo_rack_r', label: 'БК правый борт', hp: 100, shells: right, capacity: 18, inTurret: false },
    { id: 'ammo_rack_turret', label: 'БК башни', hp: 100, shells: turret, capacity: 12, inTurret: true },
  ];
}

function consumeOneRackShell(racks: ServerAmmoRack[]) {
  const order: Array<ServerAmmoRack['id']> = ['ammo_rack_turret', 'ammo_rack_r', 'ammo_rack_l'];
  for (const id of order) {
    const r = racks.find((x) => x.id === id);
    if (r && r.shells > 0) {
      r.shells--;
      return;
    }
  }
}

function addCorpseFromTank(t: TankEntity) {
  wrecks.push({
    id: `corpse_${crypto.randomBytes(4).toString('hex')}`,
    tankId: t.tankId,
    x: t.x,
    y: t.y,
    hullAngle: t.hullAngle,
    turretAngle: t.turretAngle,
    turretBlown: t.turretBlown,
    camo: t.camo,
    turretLevel: t.turretLevel,
    halfL: t.halfL,
    halfW: t.halfW,
    mass: t.mass,
    vx: t.vx * 0.4,
    vy: t.vy * 0.4,
    angVel: t.angVel * 0.4,
    isStaticProp: false,
  });
  const dyn = wrecks.filter((w) => !w.isStaticProp);
  if (dyn.length > MAX_PERSISTENT_WRECKS) {
    const idx = wrecks.findIndex((w) => w.id === dyn[0].id);
    if (idx >= 0) wrecks.splice(idx, 1);
  }
}

/**
 * Safe random spawn point finder: verifies NO live tank (player/bot) and NO wreck
 * exists within `radius` pixels of the chosen position. Falls back to the best-spaced
 * candidate if the map is densely populated.
 */
function findSafeSpawnPoint(radius = 125, team?: 1 | 2): { x: number; y: number; angle: number } {
  const minX = team === 1 ? 180 : team === 2 ? WORLD_W - 560 : 180;
  const maxX = team === 1 ? 560 : team === 2 ? WORLD_W - 180 : WORLD_W - 180;
  const minY = team ? 320 : 180;
  const maxY = team ? WORLD_H - 320 : WORLD_H - 180;
  const defaultAngle = team === 1 ? 0 : team === 2 ? Math.PI : Math.random() * Math.PI * 2;

  let bestCandidate = {
    x: (minX + maxX) * 0.5,
    y: (minY + maxY) * 0.5,
    angle: defaultAngle,
  };
  let bestClearance = -1;

  for (let attempt = 0; attempt < 80; attempt++) {
    const cx = minX + Math.random() * Math.max(40, maxX - minX);
    const cy = minY + Math.random() * Math.max(40, maxY - minY);
    let minDist = Infinity;

    for (const t of tanks.values()) {
      if (!t.alive) continue;
      const d = Math.hypot(t.x - cx, t.y - cy);
      if (d < minDist) minDist = d;
    }
    for (const w of wrecks) {
      const d = Math.hypot(w.x - cx, w.y - cy);
      if (d < minDist) minDist = d;
    }

    if (minDist >= radius) {
      return { x: cx, y: cy, angle: defaultAngle };
    }
    if (minDist > bestClearance) {
      bestClearance = minDist;
      bestCandidate = { x: cx, y: cy, angle: defaultAngle };
    }
  }

  return bestCandidate;
}

function getSpawnPoint(team: 1 | 2) {
  return findSafeSpawnPoint(145, team);
}

function spawnBot(team: 1 | 2): TankEntity {
  const id = `bot_${crypto.randomBytes(4).toString('hex')}`;
  const sp = getSpawnPoint(team);
  const used = new Set([...tanks.values()].map((t) => t.nickname));
  const existingTeamBots = [...tanks.values()].filter((t) => t.team === team && t.isBot);
  // Ensure mixed pool of T-26 and BT-5 bots on the battlefield
  const bt5Count = existingTeamBots.filter((b) => b.tankId === 'bt5').length;
  const tankId: TankId = bt5Count < Math.ceil((existingTeamBots.length + 1) / 2) ? 'bt5' : 't26';
  const baseName = BOT_NAMES.find((n) => !used.has(n)) || `Бот-${Math.floor(Math.random() * 99)}`;
  const nickname = tankId === 'bt5' ? `${baseName} [БТ-5]` : baseName;
  const camos: Array<'4bo' | 'winter' | 'summer'> = ['4bo', 'winter', 'summer'];
  const bot = new TankEntity({
    id,
    tankId,
    playerId: null,
    nickname,
    team,
    isBot: true,
    x: sp.x,
    y: sp.y,
    angle: sp.angle,
    turretLevel: Math.random() > 0.5 ? 2 : 1,
    engineLevel: Math.random() > 0.6 ? 2 : 1,
    chassisLevel: 1,
    camo: camos[Math.floor(Math.random() * camos.length)],
    loadout: { br240: 22, br240p: 8, of240: 4 },
  });
  bot.reloadTimer = 1.5 + Math.random() * 2;
  tanks.set(id, bot);
  return bot;
}

function rebalanceBots() {
  const all = [...tanks.values()];
  if (all.filter((t) => !t.isBot).length === 0) {
    for (const t of all) if (t.isBot) tanks.delete(t.id);
    return;
  }
  let team1 = all.filter((t) => t.team === 1).length;
  let team2 = all.filter((t) => t.team === 2).length;
  while ((team1 + team2 < MIN_TOTAL_COMBATANTS || team1 < 3 || team2 < 3) && team1 + team2 < 8) {
    if (team1 <= team2) {
      spawnBot(1);
      team1++;
    } else {
      spawnBot(2);
      team2++;
    }
  }
}

function normalizeAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function shellPenetration(s: 'br240' | 'br240p' | 'of240') {
  return s === 'br240p' ? 98 : s === 'of240' ? 12 : 68;
}

function shellSpeed(s: 'br240' | 'br240p' | 'of240') {
  return s === 'br240p' ? 920 : s === 'of240' ? 540 : 760;
}

function isInBush(x: number, y: number) {
  return mapProps.some((p) => p.kind === 'bush' && Math.hypot(x - p.x, y - p.y) < p.radius + 6);
}

function clampEntity(e: { x: number; y: number }) {
  e.x = Math.max(46, Math.min(WORLD_W - 46, e.x));
  e.y = Math.max(46, Math.min(WORLD_H - 46, e.y));
}

function hasLineOfSight(x1: number, y1: number, x2: number, y2: number) {
  for (const w of wrecks) {
    if (segmentIntersectsOBB(x1, y1, x2, y2, { x: w.x, y: w.y, angle: w.hullAngle, halfL: w.halfL, halfW: w.halfW })) {
      return false;
    }
  }
  return true;
}

/**
 * Strict Line-of-Fire check for AI bots: returns false if ANY burned-out wreck
 * OR ANY other live tank (including allies!) lies between shooter and target.
 */
function hasLineOfFire(shooter: TankEntity, target: TankEntity, allTanks: TankEntity[]): boolean {
  if (!hasLineOfSight(shooter.x, shooter.y, target.x, target.y)) return false;
  for (const other of allTanks) {
    if (!other.alive || other.id === shooter.id || other.id === target.id) continue;
    if (
      segmentIntersectsOBB(shooter.x, shooter.y, target.x, target.y, {
        x: other.x,
        y: other.y,
        angle: other.hullAngle,
        halfL: other.halfL + 2,
        halfW: other.halfW + 2,
      })
    ) {
      return false;
    }
  }
  return true;
}

interface MassBodyRef {
  x: number;
  y: number;
  hullAngle: number;
  halfL: number;
  halfW: number;
  mass: number;
  speed: number;
  vx: number;
  vy: number;
  angVel: number;
  isWreck: boolean;
}

function resolveMassPair(
  a: MassBodyRef,
  b: MassBodyRef
): { collided: boolean; aBlockedByHeavier: boolean; bBlockedByHeavier: boolean } {
  const mtv = testOBBCollision(
    { x: a.x, y: a.y, angle: a.hullAngle, halfL: a.halfL, halfW: a.halfW },
    { x: b.x, y: b.y, angle: b.hullAngle, halfL: b.halfL, halfW: b.halfW }
  );
  if (!mtv.collided) {
    return { collided: false, aBlockedByHeavier: false, bBlockedByHeavier: false };
  }

  const nx = mtv.nx; // points B -> A
  const ny = mtv.ny;
  const mA = Math.max(0.1, a.mass);
  const mB = Math.max(0.1, b.mass);

  const aDirX = Math.cos(a.hullAngle);
  const aDirY = Math.sin(a.hullAngle);
  const bDirX = Math.cos(b.hullAngle);
  const bDirY = Math.sin(b.hullAngle);
  const vAx = (a.isWreck ? 0 : aDirX * a.speed) + a.vx;
  const vAy = (a.isWreck ? 0 : aDirY * a.speed) + a.vy;
  const vBx = (b.isWreck ? 0 : bDirX * b.speed) + b.vx;
  const vBy = (b.isWreck ? 0 : bDirY * b.speed) + b.vy;
  const closing = -((vAx - vBx) * nx + (vAy - vBy) * ny);

  const inertiaA = (mA * (a.halfL * a.halfL + a.halfW * a.halfW)) / 3;
  const inertiaB = (mB * (b.halfL * b.halfL + b.halfW * b.halfW)) / 3;
  const rAx = mtv.contactX - a.x;
  const rAy = mtv.contactY - a.y;
  const rBx = mtv.contactX - b.x;
  const rBy = mtv.contactY - b.y;

  const applyTorque = (body: MassBodyRef, rx: number, ry: number, fx: number, fy: number, inertia: number) => {
    const torque = rx * fy - ry * fx;
    const maxDelta = body.isWreck ? 1.4 : 0.9;
    const dW = Math.max(-maxDelta, Math.min(maxDelta, (torque / Math.max(1, inertia)) * 0.65));
    body.angVel = Math.max(-1.6, Math.min(1.6, body.angVel + dW));
  };

  let aBlockedByHeavier = false;
  let bBlockedByHeavier = false;

  if (mA < mB && !a.isWreck) {
    // A is lighter -> stops against heavier B
    aBlockedByHeavier = true;
    a.x += nx * mtv.depth;
    a.y += ny * mtv.depth;
    const fwdIntoB = aDirX * (-nx) + aDirY * (-ny);
    if (fwdIntoB > 0.1 && a.speed > 0) a.speed = 0;
    else if (fwdIntoB < -0.1 && a.speed < 0) a.speed = 0;
    const vDotN = a.vx * nx + a.vy * ny;
    if (vDotN < 0) {
      a.vx -= vDotN * nx;
      a.vy -= vDotN * ny;
    }
    if (closing > 10) applyTorque(a, rAx, rAy, nx * closing * mA * 0.12, ny * closing * mA * 0.12, inertiaA);
  } else if (mB < mA && !b.isWreck) {
    // B is lighter -> stops against heavier A
    bBlockedByHeavier = true;
    b.x -= nx * mtv.depth;
    b.y -= ny * mtv.depth;
    const fwdIntoA = bDirX * nx + bDirY * ny;
    if (fwdIntoA > 0.1 && b.speed > 0) b.speed = 0;
    else if (fwdIntoA < -0.1 && b.speed < 0) b.speed = 0;
    const vDotN = b.vx * nx + b.vy * ny;
    if (vDotN > 0) {
      b.vx -= vDotN * nx;
      b.vy -= vDotN * ny;
    }
    if (closing > 10) applyTorque(b, rBx, rBy, -nx * closing * mB * 0.12, -ny * closing * mB * 0.12, inertiaB);
  } else if (a.isWreck && !b.isWreck && mB < mA) {
    bBlockedByHeavier = true;
    b.x -= nx * mtv.depth;
    b.y -= ny * mtv.depth;
    const fwdIntoA = bDirX * nx + bDirY * ny;
    if (fwdIntoA > 0.1 && b.speed > 0) b.speed = 0;
    else if (fwdIntoA < -0.1 && b.speed < 0) b.speed = 0;
    b.vx = 0;
    b.vy = 0;
  } else if (b.isWreck && !a.isWreck && mA < mB) {
    aBlockedByHeavier = true;
    a.x += nx * mtv.depth;
    a.y += ny * mtv.depth;
    const fwdIntoB = aDirX * (-nx) + aDirY * (-ny);
    if (fwdIntoB > 0.1 && a.speed > 0) a.speed = 0;
    else if (fwdIntoB < -0.1 && a.speed < 0) a.speed = 0;
    a.vx = 0;
    a.vy = 0;
  } else {
    // Equal or heavier tank pushes target with MTV & impulse ratio = massA / (massA + massB)
    const ratioA = mA / (mA + mB);
    const ratioB = mB / (mA + mB);
    const pushB = b.isWreck ? Math.max(0.5, ratioA) : ratioA;
    const pushA = b.isWreck ? 1 - pushB : ratioB;

    a.x += nx * mtv.depth * pushA;
    a.y += ny * mtv.depth * pushA;
    b.x -= nx * mtv.depth * pushB;
    b.y -= ny * mtv.depth * pushB;

    const impulseStrength = Math.max(0, closing);
    if (impulseStrength > 1) {
      const wreckDamp = b.isWreck || a.isWreck ? 0.62 : 0.78;
      const pushVel = impulseStrength * wreckDamp;
      b.vx -= nx * pushVel * pushB;
      b.vy -= ny * pushVel * pushB;
      a.vx += nx * pushVel * pushA * (b.isWreck ? 0.25 : 0.6);
      a.vy += ny * pushVel * pushA * (b.isWreck ? 0.25 : 0.6);

      const forceMag = impulseStrength * ((mA * mB) / (mA + mB)) * (b.isWreck ? 0.16 : 0.11);
      applyTorque(b, rBx, rBy, -nx * forceMag, -ny * forceMag, inertiaB);
      applyTorque(a, rAx, rAy, nx * forceMag * 0.45, ny * forceMag * 0.45, inertiaA);
    }

    // Smooth deceleration from ground resistance / locked tracks of pushed vehicle
    if (!a.isWreck) {
      const dragA = (b.isWreck ? 0.24 : 0.16) * (mB / (mA + mB)) * 2.0;
      a.speed *= Math.max(0.52, 1 - dragA);
    }
    if (!b.isWreck) {
      const dragB = (a.isWreck ? 0.24 : 0.16) * (mA / (mA + mB)) * 2.0;
      b.speed *= Math.max(0.52, 1 - dragB);
    }
  }

  return { collided: true, aBlockedByHeavier, bBlockedByHeavier };
}

function castBotObstacleSensors(
  bot: TankEntity,
  allTanks: TankEntity[]
): { centerDist: number; leftDist: number; rightDist: number; blocked: boolean } {
  const pad = 6;
  const frontOffset = bot.halfL - 2;
  const fx = bot.x + Math.cos(bot.hullAngle) * frontOffset;
  const fy = bot.y + Math.sin(bot.hullAngle) * frontOffset;

  const cast = (angleOffset: number, maxLen: number): number => {
    const a = bot.hullAngle + angleOffset;
    const ex = fx + Math.cos(a) * maxLen;
    const ey = fy + Math.sin(a) * maxLen;
    let bestDist = maxLen;

    for (const o of allTanks) {
      if (!o.alive || o.id === bot.id) continue;
      if (Math.hypot(o.x - bot.x, o.y - bot.y) > maxLen + bot.halfL + o.halfL + 20) continue;
      const h = segmentIntersectsOBB(fx, fy, ex, ey, {
        x: o.x, y: o.y, angle: o.hullAngle, halfL: o.halfL + pad, halfW: o.halfW + pad,
      });
      if (h) bestDist = Math.min(bestDist, h.t * maxLen);
    }
    for (const w of wrecks) {
      if (Math.hypot(w.x - bot.x, w.y - bot.y) > maxLen + bot.halfL + w.halfL + 20) continue;
      const h = segmentIntersectsOBB(fx, fy, ex, ey, {
        x: w.x, y: w.y, angle: w.hullAngle, halfL: w.halfL + pad, halfW: w.halfW + pad,
      });
      if (h) bestDist = Math.min(bestDist, h.t * maxLen);
    }
    return bestDist;
  };

  const centerDist = cast(0, 155);
  const leftDist = cast(-0.45, 125);
  const rightDist = cast(0.45, 125);
  const blocked = centerDist < 150 || leftDist < 118 || rightDist < 118;
  return { centerDist, leftDist, rightDist, blocked };
}

function triggerBotReverse(bot: TankEntity, preferredTurnDir: number) {
  if (bot.aiReverseTimer > 0.2) return;
  bot.aiReverseTimer = 1.05 + Math.random() * 0.55;
  bot.aiReverseDir = preferredTurnDir >= 0 ? 1 : -1;
  bot.aiStuckTimer = 0;
  // Choose a fresh detour waypoint away from obstacle
  const escapeAngle = normalizeAngle(bot.hullAngle + bot.aiReverseDir * (1.2 + Math.random() * 0.6));
  bot.aiWaypointX = Math.max(150, Math.min(WORLD_W - 150, bot.x + Math.cos(escapeAngle) * 260));
  bot.aiWaypointY = Math.max(150, Math.min(WORLD_H - 150, bot.y + Math.sin(escapeAngle) * 260));
}

function integrateServerDrift(dt: number, allTanks: TankEntity[]) {
  const linTank = Math.exp(-5.0 * dt);
  const angTank = Math.exp(-6.2 * dt);
  for (const t of allTanks) {
    if (!t.alive) continue;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.hullAngle = normalizeAngle(t.hullAngle + t.angVel * dt);
    t.vx *= linTank;
    t.vy *= linTank;
    t.angVel *= angTank;
    if (Math.abs(t.vx) < 0.4) t.vx = 0;
    if (Math.abs(t.vy) < 0.4) t.vy = 0;
    if (Math.abs(t.angVel) < 0.004) t.angVel = 0;
    clampEntity(t);
  }

  // Higher ground friction for wrecks (locked tracks)
  const linWreck = Math.exp(-6.8 * dt);
  const angWreck = Math.exp(-7.4 * dt);
  for (const w of wrecks) {
    const prevAngle = w.hullAngle;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.hullAngle = normalizeAngle(w.hullAngle + w.angVel * dt);
    if (!w.turretBlown) {
      w.turretAngle = normalizeAngle(w.turretAngle + normalizeAngle(w.hullAngle - prevAngle));
    }
    w.vx *= linWreck;
    w.vy *= linWreck;
    w.angVel *= angWreck;
    if (Math.abs(w.vx) < 0.4) w.vx = 0;
    if (Math.abs(w.vy) < 0.4) w.vy = 0;
    if (Math.abs(w.angVel) < 0.004) w.angVel = 0;
    clampEntity(w);
  }
}

function resolveTankCollisions(allTanks: TankEntity[]) {
  const live = allTanks.filter((t) => t.alive);

  // 1. Live tank <-> Live tank (Player<->Player, Player<->Bot, Bot<->Bot)
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > a.halfL + b.halfL + 24) continue;
      const bodyA: MassBodyRef = {
        x: a.x, y: a.y, hullAngle: a.hullAngle, halfL: a.halfL, halfW: a.halfW,
        mass: a.mass, speed: a.speed, vx: a.vx, vy: a.vy, angVel: a.angVel, isWreck: false,
      };
      const bodyB: MassBodyRef = {
        x: b.x, y: b.y, hullAngle: b.hullAngle, halfL: b.halfL, halfW: b.halfW,
        mass: b.mass, speed: b.speed, vx: b.vx, vy: b.vy, angVel: b.angVel, isWreck: false,
      };
      const res = resolveMassPair(bodyA, bodyB);
      if (res.collided) {
        a.x = bodyA.x; a.y = bodyA.y; a.speed = bodyA.speed; a.vx = bodyA.vx; a.vy = bodyA.vy; a.angVel = bodyA.angVel;
        b.x = bodyB.x; b.y = bodyB.y; b.speed = bodyB.speed; b.vx = bodyB.vx; b.vy = bodyB.vy; b.angVel = bodyB.angVel;
        clampEntity(a);
        clampEntity(b);
        if (a.isBot && res.aBlockedByHeavier) triggerBotReverse(a, a.aiStrafeDir);
        if (b.isBot && res.bBlockedByHeavier) triggerBotReverse(b, b.aiStrafeDir);
      }
    }
  }

  // 2. Live tank <-> Burned-out wreck (keeps mass, higher ground friction, off-center torque)
  for (const t of live) {
    for (const w of wrecks) {
      if (Math.hypot(t.x - w.x, t.y - w.y) > t.halfL + w.halfL + 24) continue;
      const prevAngleW = w.hullAngle;
      const bodyA: MassBodyRef = {
        x: t.x, y: t.y, hullAngle: t.hullAngle, halfL: t.halfL, halfW: t.halfW,
        mass: t.mass, speed: t.speed, vx: t.vx, vy: t.vy, angVel: t.angVel, isWreck: false,
      };
      const bodyB: MassBodyRef = {
        x: w.x, y: w.y, hullAngle: w.hullAngle, halfL: w.halfL, halfW: w.halfW,
        mass: w.mass, speed: 0, vx: w.vx, vy: w.vy, angVel: w.angVel, isWreck: true,
      };
      const res = resolveMassPair(bodyA, bodyB);
      if (res.collided) {
        t.x = bodyA.x; t.y = bodyA.y; t.speed = bodyA.speed; t.vx = bodyA.vx; t.vy = bodyA.vy; t.angVel = bodyA.angVel;
        w.x = bodyB.x; w.y = bodyB.y; w.vx = bodyB.vx; w.vy = bodyB.vy; w.angVel = bodyB.angVel;
        if (!w.turretBlown && w.hullAngle !== prevAngleW) {
          w.turretAngle = normalizeAngle(w.turretAngle + normalizeAngle(w.hullAngle - prevAngleW));
        }
        clampEntity(t);
        clampEntity(w);
        if (t.isBot && res.aBlockedByHeavier) triggerBotReverse(t, t.aiStrafeDir);
      }
    }
  }

  // 3. Wreck <-> Wreck (prevent pushed wrecks from stacking inside one another)
  for (let i = 0; i < wrecks.length; i++) {
    for (let j = i + 1; j < wrecks.length; j++) {
      const a = wrecks[i];
      const b = wrecks[j];
      if (Math.hypot(a.x - b.x, a.y - b.y) > a.halfL + b.halfL + 24) continue;
      const bodyA: MassBodyRef = {
        x: a.x, y: a.y, hullAngle: a.hullAngle, halfL: a.halfL, halfW: a.halfW,
        mass: a.mass, speed: 0, vx: a.vx, vy: a.vy, angVel: a.angVel, isWreck: true,
      };
      const bodyB: MassBodyRef = {
        x: b.x, y: b.y, hullAngle: b.hullAngle, halfL: b.halfL, halfW: b.halfW,
        mass: b.mass, speed: 0, vx: b.vx, vy: b.vy, angVel: b.angVel, isWreck: true,
      };
      const res = resolveMassPair(bodyA, bodyB);
      if (res.collided) {
        a.x = bodyA.x; a.y = bodyA.y; a.vx = bodyA.vx; a.vy = bodyA.vy; a.angVel = bodyA.angVel;
        b.x = bodyB.x; b.y = bodyB.y; b.vx = bodyB.vx; b.vy = bodyB.vy; b.angVel = bodyB.angVel;
        clampEntity(a);
        clampEntity(b);
      }
    }
  }
}

function applyServerImpact(
  attacker: TankEntity | undefined,
  target: TankEntity,
  proj: ServerProjectile,
  hitX: number,
  hitY: number,
  hitNx: number,
  hitNy: number
) {
  const cfg = getVehicleCfg(target.tankId);
  const hitboxes = getVehicleHitboxes(target.tankId);
  const tPivotX = target.x + Math.cos(target.hullAngle) * target.turretOffsetX;
  const tPivotY = target.y + Math.sin(target.hullAngle) * target.turretOffsetX;

  const cosH = Math.cos(-target.hullAngle);
  const sinH = Math.sin(-target.hullAngle);
  const dx = hitX - target.x;
  const dy = hitY - target.y;
  const localX = dx * cosH - dy * sinH;
  const localY = dx * sinH + dy * cosH;

  const projAngle = Math.atan2(proj.vy, proj.vx);
  const dirX = Math.cos(projAngle);
  const dirY = Math.sin(projAngle);
  const nLen = Math.hypot(hitNx, hitNy) || 1;
  const dot = Math.max(0.08, Math.min(1, -(dirX * (hitNx / nLen) + dirY * (hitNy / nLen))));
  const impactAngleDeg = Math.round(((Math.acos(dot) * 180) / Math.PI) * 10) / 10;

  let plateName = 'Борт корпуса';
  let baseArmor = cfg.hullSide;
  let slopeBonus = 1.0;
  if (Math.abs(localX) > Math.abs(localY) * 1.45) {
    if (localX > 0) {
      plateName = target.tankId === 'bt5' ? 'Наклонная ВЛД корпуса' : 'ВЛД корпуса';
      baseArmor = cfg.hullFront;
      slopeBonus = cfg.hullFrontSlopeMult;
    } else {
      plateName = 'Корма корпуса';
      baseArmor = cfg.hullRear;
    }
  } else {
    plateName = localY > 0 ? 'Правый борт' : 'Левый борт';
    baseArmor = cfg.hullSide;
  }

  const turretLocalAngle = normalizeAngle(target.turretAngle - target.hullAngle);
  if (Math.hypot(localX - target.turretOffsetX, localY) < 16.5 && !target.turretBlown) {
    const tDiff = Math.abs(normalizeAngle(Math.atan2(localY, localX - target.turretOffsetX) - turretLocalAngle));
    if (tDiff < 0.6) {
      plateName = 'Маска орудия';
      baseArmor = target.turretLevel === 2 ? cfg.mantletTop : cfg.mantletStock;
      slopeBonus = 1.0;
    } else {
      plateName = target.turretLevel === 2 ? cfg.topTurretLabel : cfg.stockTurretLabel;
      baseArmor = target.turretLevel === 2 ? cfg.turretArmorTop : cfg.turretArmorStock;
      slopeBonus = 1.0;
    }
  }

  const effectiveArmor = Math.round(((baseArmor * slopeBonus) / dot) * 10) / 10;
  const damagedModules: Array<{ id: string; label: string; hpAfter: number }> = [];
  const pushDmg = (id: string, label: string, hpAfter: number) => {
    const existing = damagedModules.find((d) => d.id === id);
    if (existing) existing.hpAfter = hpAfter;
    else damagedModules.push({ id, label, hpAfter });
  };

  let outcome: 'ricochet' | 'non_pen' | 'penetration' | 'ammo_rack' | 'crew_ko' | 'he_blast' = 'non_pen';
  let detonatedRackId: string | null = null;
  let fireStarted = false;

  const rsX = hitX - dirX * 14;
  const rsY = hitY - dirY * 14;
  const reX = hitX + dirX * (proj.shellType === 'of240' ? 18 : 82);
  const reY = hitY + dirY * (proj.shellType === 'of240' ? 18 : 82);

  for (const box of hitboxes.hull) {
    if (!box.isTrack) continue;
    const wx = target.x + box.x * Math.cos(target.hullAngle) - box.y * Math.sin(target.hullAngle);
    const wy = target.y + box.x * Math.sin(target.hullAngle) + box.y * Math.cos(target.hullAngle);
    if (segmentIntersectsOBB(rsX, rsY, reX, reY, { x: wx, y: wy, angle: target.hullAngle, halfL: box.halfL, halfW: box.halfW })) {
      const k = box.id as 'track_l' | 'track_r';
      target.modules[k] = Math.max(0, target.modules[k] - (proj.shellType === 'of240' ? 105 : 75));
      pushDmg(k, box.label, target.modules[k]);
      if (proj.shellType === 'of240') plateName = box.label;
    }
  }

  if (proj.shellType === 'of240') {
    outcome = 'he_blast';
    for (const box of [...hitboxes.hull, ...hitboxes.turret]) {
      const ang = box.inTurret ? target.turretAngle : target.hullAngle;
      const baseX = box.inTurret ? tPivotX : target.x;
      const baseY = box.inTurret ? tPivotY : target.y;
      const wx = baseX + box.x * Math.cos(ang) - box.y * Math.sin(ang);
      const wy = baseY + box.x * Math.sin(ang) + box.y * Math.cos(ang);
      if (Math.hypot(hitX - wx, hitY - wy) <= 32 + box.halfW) {
        if (box.isTrack) {
          const k = box.id as 'track_l' | 'track_r';
          target.modules[k] = Math.max(0, target.modules[k] - 85);
          pushDmg(k, box.label, target.modules[k]);
        } else if (box.id === 'barrel') {
          target.modules.barrel = Math.max(0, target.modules.barrel - 65);
          pushDmg('barrel', box.label, target.modules.barrel);
        } else if (box.id === 'fuel_tank') {
          target.modules.fuel_tank = Math.max(0, target.modules.fuel_tank - 45);
          pushDmg('fuel_tank', box.label, target.modules.fuel_tank);
          if (!target.onFire && Math.random() < 0.65) {
            target.onFire = true;
            fireStarted = true;
          }
        }
      }
    }
  } else if (impactAngleDeg > 72) {
    outcome = 'ricochet';
  } else if (proj.penetration < effectiveArmor) {
    outcome = 'non_pen';
  } else {
    outcome = 'penetration';
    const isAPHE = proj.shellType === 'br240';
    const rayAngles = isAPHE ? [0, -0.34, -0.17, 0.17, 0.34] : [0, -0.11, 0.11];
    const rayLen = isAPHE ? 58 : 74;

    for (const off of rayAngles) {
      const a = projAngle + off;
      const rx2 = hitX + Math.cos(a) * rayLen;
      const ry2 = hitY + Math.sin(a) * rayLen;
      const scale = off === 0 ? 1.0 : isAPHE ? 0.62 : 0.42;

      for (const box of hitboxes.hull) {
        if (box.isTrack) continue;
        const wx = target.x + box.x * Math.cos(target.hullAngle) - box.y * Math.sin(target.hullAngle);
        const wy = target.y + box.x * Math.sin(target.hullAngle) + box.y * Math.cos(target.hullAngle);
        if (segmentIntersectsOBB(hitX, hitY, rx2, ry2, { x: wx, y: wy, angle: target.hullAngle, halfL: box.halfL, halfW: box.halfW })) {
          const key = box.id as keyof ServerModuleState;
          const baseDmg = box.isAmmoRack ? 78 : box.id === 'engine' || box.id === 'fuel_tank' ? 76 : 70;
          target.modules[key] = Math.max(0, target.modules[key] - Math.round(baseDmg * scale));
          pushDmg(key, box.label, target.modules[key]);
          if (box.isAmmoRack) {
            const r = target.ammoRacks.find((x) => x.id === box.id);
            if (r) r.hp = target.modules[key];
            if (!target.onFire && Math.random() < 0.45) {
              target.onFire = true;
              fireStarted = true;
            }
          }
          if ((box.id === 'engine' || box.id === 'fuel_tank') && !target.onFire) {
            if (Math.random() < (box.id === 'fuel_tank' ? 0.78 : 0.58) || target.modules[key] <= 34) {
              target.onFire = true;
              fireStarted = true;
            }
          }
        }
      }

      if (!target.turretBlown) {
        for (const box of hitboxes.turret) {
          const wx = tPivotX + box.x * Math.cos(target.turretAngle) - box.y * Math.sin(target.turretAngle);
          const wy = tPivotY + box.x * Math.sin(target.turretAngle) + box.y * Math.cos(target.turretAngle);
          if (segmentIntersectsOBB(hitX, hitY, rx2, ry2, { x: wx, y: wy, angle: target.turretAngle, halfL: box.halfL, halfW: box.halfW })) {
            const key = box.id as keyof ServerModuleState;
            const baseDmg = box.isAmmoRack ? 80 : 72;
            target.modules[key] = Math.max(0, target.modules[key] - Math.round(baseDmg * scale));
            pushDmg(key, box.label, target.modules[key]);
            if (box.isAmmoRack) {
              const r = target.ammoRacks.find((x) => x.id === box.id);
              if (r) r.hp = target.modules[key];
              if (!target.onFire && Math.random() < 0.45) {
                target.onFire = true;
                fireStarted = true;
              }
            }
          }
        }
      }

      for (const crew of hitboxes.crew) {
        const ang = crew.inTurret && !target.turretBlown ? target.turretAngle : target.hullAngle;
        const baseX = crew.inTurret && !target.turretBlown ? tPivotX : target.x;
        const baseY = crew.inTurret && !target.turretBlown ? tPivotY : target.y;
        const wx = baseX + crew.x * Math.cos(ang) - crew.y * Math.sin(ang);
        const wy = baseY + crew.x * Math.sin(ang) + crew.y * Math.cos(ang);
        if (lineIntersectsCircle(hitX, hitY, rx2, ry2, wx, wy, crew.r)) {
          target.crew[crew.id] = Math.max(0, target.crew[crew.id] - Math.round(92 * scale));
          pushDmg(crew.id, crew.label, target.crew[crew.id]);
        }
      }
    }

    // STRICT DESTRUCTION 1: Non-empty Ammo Rack detonation
    for (const rack of target.ammoRacks) {
      if (rack.shells > 0 && rack.hp <= 30 && target.alive) {
        target.alive = false;
        target.turretBlown = true;
        target.onFire = false;
        target.respawnTimer = 4.5;
        target.deaths++;
        detonatedRackId = rack.id;
        outcome = 'ammo_rack';
        addCorpseFromTank(target);
        break;
      }
    }

    // STRICT DESTRUCTION 2: Alive crew < minCrewToOperate (default 2)
    if (target.alive && target.aliveCrewCount() < target.minCrewToOperate) {
      target.alive = false;
      target.onFire = false;
      target.respawnTimer = 4.5;
      target.deaths++;
      outcome = 'crew_ko';
      addCorpseFromTank(target);
    }
  }

  if (attacker && attacker.id !== target.id) {
    if (outcome === 'ricochet') attacker.ricochets++;
    if (outcome === 'penetration' || outcome === 'he_blast' || outcome === 'ammo_rack' || outcome === 'crew_ko') {
      attacker.hits++;
      attacker.xpEarned += 18;
      attacker.silverEarned += 140;
    }
    if (outcome === 'ammo_rack' || outcome === 'crew_ko') {
      attacker.kills++;
      attacker.xpEarned += 65;
      attacker.silverEarned += 520;
    }
  }

  io.to(ROOM_ID).emit('combat:hit', {
    attackerId: proj.ownerId,
    targetId: target.id,
    tankId: target.tankId,
    x: hitX,
    y: hitY,
    shellType: proj.shellType,
    plateName,
    baseArmor,
    effectiveArmor,
    impactAngleDeg,
    penetration: proj.penetration,
    outcome,
    localX,
    localY,
    shellAngle: projAngle - target.hullAngle,
    turretLocalAngle,
    damagedModules,
    ammoRacks: target.ammoRacks.map((r) => ({ ...r })),
    crewState: { ...target.crew },
    moduleState: { ...target.modules },
    minCrewToOperate: target.minCrewToOperate,
    detonatedRackId,
    fireStarted,
    targetTurretBlown: target.turretBlown,
    targetKilled: outcome === 'ammo_rack' || outcome === 'crew_ko',
    targetNickname: target.nickname,
    attackerNickname: attacker?.nickname || 'Неизвестный',
  });
  return outcome;
}

// --- Main 20 Hz Authoritative Simulation Loop ---
let lastTick = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min(0.1, (now - lastTick) / 1000);
  lastTick = now;
  if (tanks.size === 0) return;

  const allTanks = [...tanks.values()];

  for (const t of allTanks) {
    if (!t.alive) {
      t.respawnTimer -= dt;
      if (t.respawnTimer <= 0) t.resetForRespawn(getSpawnPoint(t.team));
      continue;
    }

    t.inBush = isInBush(t.x, t.y);
    const fireRes = t.tickStatus(dt);
    if (fireRes.diedByFire) {
      addCorpseFromTank(t);
      io.to(ROOM_ID).emit('combat:hit', {
        attackerId: t.id,
        targetId: t.id,
        x: t.x,
        y: t.y,
        shellType: 'of240',
        plateName: 'Пожар МТО',
        baseArmor: 0,
        effectiveArmor: 0,
        impactAngleDeg: 0,
        penetration: 0,
        outcome: fireRes.diedByFire,
        localX: 0,
        localY: 0,
        shellAngle: 0,
        turretLocalAngle: normalizeAngle(t.turretAngle - t.hullAngle),
        damagedModules: [],
        ammoRacks: t.ammoRacks.map((r) => ({ ...r })),
        crewState: { ...t.crew },
        moduleState: { ...t.modules },
        minCrewToOperate: t.minCrewToOperate,
        detonatedRackId: fireRes.detonatedRackId,
        targetTurretBlown: t.turretBlown,
        targetKilled: true,
        targetNickname: t.nickname,
        attackerNickname: 'Пожар',
      });
      continue;
    }

    // Unified AI Bot Control (uses SAME TankEntity mobility & turret jam gates as players!)
    if (t.isBot) {
      const botCfg = getVehicleCfg(t.tankId);
      const sightMult = t.turretLevel === 2 ? botCfg.viewRangeTopMult : 1.0;
      t.aiThinkTimer -= dt;
      const enemies = allTanks.filter((e) => e.alive && e.team !== t.team);
      let nearest: TankEntity | null = null;
      let nearestDist = Infinity;
      for (const e of enemies) {
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        const maxSight = (e.inBush ? 280 : 880) * sightMult;
        // Strict Line of Sight: bots CANNOT detect or lock enemies behind ANY tank or wreck
        if (d < nearestDist && d < maxSight && hasLineOfFire(t, e, allTanks)) {
          nearestDist = d;
          nearest = e;
        }
      }

      if (!t.isMobilityDisabled()) {
        const baseMax = t.engineLevel === 2 ? botCfg.botMaxSpeedTop : botCfg.botMaxSpeedStock;
        const speedMult = t.modules.engine <= 69 || t.modules.transmission <= 69 ? 0.52 : 1.0;
        const turnSpeed = t.chassisLevel === 2 ? botCfg.botTurnSpeedTop : botCfg.botTurnSpeedStock;

        // Forward 3-ray obstacle sensors (live tanks + burned-out wrecks)
        const sensors = castBotObstacleSensors(t, allTanks);

        if (t.aiReverseTimer > 0) {
          // Backing off & turning away after getting stuck / blocked
          t.aiReverseTimer = Math.max(0, t.aiReverseTimer - dt);
          t.hullAngle = normalizeAngle(t.hullAngle + t.aiReverseDir * turnSpeed * 0.9 * dt);
          t.speed = -baseMax * speedMult * 0.55;
          t.x += Math.cos(t.hullAngle) * t.speed * dt;
          t.y += Math.sin(t.hullAngle) * t.speed * dt;
          clampEntity(t);
        } else {
          if (t.aiThinkTimer <= 0) {
            t.aiThinkTimer = 2.2 + Math.random() * 2.5;
            if (nearest) {
              const perp = Math.atan2(nearest.y - t.y, nearest.x - t.x) + (Math.PI / 2) * t.aiStrafeDir;
              t.aiWaypointX = Math.max(140, Math.min(WORLD_W - 140, t.x + Math.cos(perp) * 180));
              t.aiWaypointY = Math.max(140, Math.min(WORLD_H - 140, t.y + Math.sin(perp) * 180));
              if (Math.random() < 0.35) t.aiStrafeDir *= -1;
            } else {
              t.aiWaypointX = 280 + Math.random() * (WORLD_W - 560);
              t.aiWaypointY = 240 + Math.random() * (WORLD_H - 480);
            }
          }

          const toWp = Math.atan2(t.aiWaypointY - t.y, t.aiWaypointX - t.x);
          let diff = normalizeAngle(toWp - t.hullAngle);
          let obstacleSlow = 1.0;

          if (sensors.blocked) {
            // Smoothly steer toward the clearer flanking ray & slow down
            const steerDir = sensors.leftDist < sensors.rightDist ? 1 : -1;
            const urgency = Math.max(0.35, 1 - Math.min(sensors.centerDist, sensors.leftDist, sensors.rightDist) / 155);
            diff = steerDir * Math.max(0.7, urgency * 1.45);
            obstacleSlow = Math.max(0.32, Math.min(1, sensors.centerDist / 130));
          }

          t.hullAngle = normalizeAngle(t.hullAngle + Math.max(-turnSpeed * dt, Math.min(turnSpeed * dt, diff)));
          t.speed = baseMax * speedMult * obstacleSlow * (Math.abs(diff) < 0.7 ? 1 : 0.42);
          t.x += Math.cos(t.hullAngle) * t.speed * dt;
          t.y += Math.sin(t.hullAngle) * t.speed * dt;
          clampEntity(t);

          // Stuck detector: if trying to move forward but barely progressing, back up and reroute!
          const moved = Math.hypot(t.x - t.lastPosX, t.y - t.lastPosY);
          t.lastPosX = t.x;
          t.lastPosY = t.y;
          if (Math.abs(t.speed) > 12 && moved < 14 * dt) {
            t.aiStuckTimer += dt;
            if (t.aiStuckTimer > 0.7) {
              const turnDir = sensors.leftDist > sensors.rightDist ? -1 : 1;
              triggerBotReverse(t, turnDir);
            }
          } else {
            t.aiStuckTimer = Math.max(0, t.aiStuckTimer - dt * 1.5);
          }
        }
      } else {
        t.speed = 0;
        // Bots repair critical modules, but NEVER extinguish fire (onFire stays burning!)
        if (!t.onFire && t.repairTimer <= 0 && (t.modules.engine <= 34 || t.modules.transmission <= 34 || t.modules.track_l <= 34 || t.modules.track_r <= 34 || t.modules.turret_drive <= 34)) {
          t.startRepair();
        }
      }

      // Turret rotation blocked when turret_drive is red/black or gunner KO'd!
      if (!t.isTurretJammed() && nearest) {
        const clearLine = hasLineOfFire(t, nearest, allTanks);
        const aimAngle = Math.atan2(nearest.y - t.y, nearest.x - t.x);
        const tDiff = normalizeAngle(aimAngle - t.turretAngle);
        t.turretAngle = normalizeAngle(t.turretAngle + Math.max(-1.6 * dt, Math.min(1.6 * dt, tDiff)));

        if (!clearLine && !t.isMobilityDisabled() && t.aiReverseTimer <= 0) {
          // Blocked by a wreck or allied tank: hold fire & reposition for a clean shot!
          if (t.aiThinkTimer > 0.65) t.aiThinkTimer = 0.65;
          const perp = aimAngle + (Math.PI / 2) * t.aiStrafeDir;
          t.aiWaypointX = Math.max(150, Math.min(WORLD_W - 150, t.x + Math.cos(perp) * 190));
          t.aiWaypointY = Math.max(150, Math.min(WORLD_H - 150, t.y + Math.sin(perp) * 190));
        }

        const hasAnyAmmo = t.ammoRemaining.br240 + t.ammoRemaining.br240p + t.ammoRemaining.of240 > 0;
        if (clearLine && Math.abs(tDiff) < 0.14 && t.canFire() && hasAnyAmmo) {
          const baseReload = getVehicleCfg(t.tankId).reloadSec;
          t.reloadTimer = t.crew.commander_loader > 0 ? baseReload : baseReload * 1.42;
          const shellType: 'br240' | 'br240p' | 'of240' = t.ammoRemaining.br240 > 0 ? 'br240' : t.ammoRemaining.br240p > 0 ? 'br240p' : 'of240';
          t.ammoRemaining[shellType]--;
          consumeOneRackShell(t.ammoRacks);
          const spd = shellSpeed(shellType);
          const pid = `p_${crypto.randomBytes(4).toString('hex')}`;
          const tpx = t.x + Math.cos(t.hullAngle) * t.turretOffsetX;
          const tpy = t.y + Math.sin(t.hullAngle) * t.turretOffsetX;
          const mx = tpx + Math.cos(t.turretAngle) * 18;
          const my = tpy + Math.sin(t.turretAngle) * 18;
          projectiles.set(pid, {
            id: pid,
            ownerId: t.id,
            ownerTeam: t.team,
            shellType,
            x: mx,
            y: my,
            vx: Math.cos(t.turretAngle) * spd,
            vy: Math.sin(t.turretAngle) * spd,
            penetration: shellPenetration(shellType),
            life: 2.0,
          });
          io.to(ROOM_ID).emit('combat:fire', {
            id: pid,
            ownerId: t.id,
            shellType,
            x: mx,
            y: my,
            vx: Math.cos(t.turretAngle) * spd,
            vy: Math.sin(t.turretAngle) * spd,
            angle: t.turretAngle,
          });
        }
      } else if (!t.isTurretJammed()) {
        const tDiff = normalizeAngle(t.hullAngle - t.turretAngle);
        t.turretAngle = normalizeAngle(t.turretAngle + Math.max(-0.9 * dt, Math.min(0.9 * dt, tDiff)));
      }
    }
  }

  integrateServerDrift(dt, allTanks);
  resolveTankCollisions(allTanks);

  for (const t of allTanks) {
    if (!t.alive) continue;
    for (const e of allTanks) {
      if (!e.alive || e.team === t.team) continue;
      // Strict spotting Line of Sight: occluded by wrecks AND all other tanks (+20% view range with BT-5 top antenna turret)
      const spotMult = e.turretLevel === 2 ? getVehicleCfg(e.tankId).viewRangeTopMult : 1.0;
      if (Math.hypot(e.x - t.x, e.y - t.y) < (t.inBush ? 270 : 760) * spotMult && hasLineOfFire(e, t, allTanks)) {
        t.spottedTimer = 1.6;
        break;
      }
    }
  }

  for (const [pid, proj] of projectiles.entries()) {
    const prevX = proj.x;
    const prevY = proj.y;
    proj.x += proj.vx * dt;
    proj.y += proj.vy * dt;
    proj.life -= dt;
    if (proj.life <= 0 || proj.x < 0 || proj.x > WORLD_W || proj.y < 0 || proj.y > WORLD_H) {
      projectiles.delete(pid);
      continue;
    }

    // Continuous swept raycast against ALL wrecks and ALL live tanks (including allies!)
    // Zero pass-through guaranteed: the shell stops, breaks, detonates, or deflects on FIRST OBB hit.
    let bestT = Infinity;
    let hitWreck = false;
    let hitTank: TankEntity | null = null;
    let hitX = proj.x;
    let hitY = proj.y;
    let hitNx = 0;
    let hitNy = 0;

    for (const w of wrecks) {
      const h = segmentIntersectsOBB(prevX, prevY, proj.x, proj.y, {
        x: w.x, y: w.y, angle: w.hullAngle, halfL: w.halfL, halfW: w.halfW,
      });
      if (h && h.t < bestT) {
        bestT = h.t;
        hitWreck = true;
        hitTank = null;
        hitX = h.x;
        hitY = h.y;
        hitNx = h.nx;
        hitNy = h.ny;
      }
    }

    for (const target of allTanks) {
      if (!target.alive) continue;
      if (target.id === proj.ownerId && (proj.ricochets || 0) === 0) continue;
      if (target.id === proj.lastRicochetId) continue;
      const h = segmentIntersectsOBB(prevX, prevY, proj.x, proj.y, {
        x: target.x, y: target.y, angle: target.hullAngle, halfL: target.halfL, halfW: target.halfW,
      });
      if (h && h.t < bestT) {
        bestT = h.t;
        hitWreck = false;
        hitTank = target;
        hitX = h.x;
        hitY = h.y;
        hitNx = h.nx;
        hitNy = h.ny;
      }
    }

    if (hitWreck) {
      // Wrecks act as full solid armor cover — shell ALWAYS stops on impact
      io.to(ROOM_ID).emit('combat:prop_hit', { x: hitX, y: hitY, kind: 'wreck' });
      projectiles.delete(pid);
    } else if (hitTank) {
      if (hitTank.team === proj.ownerTeam) {
        // Allied tank physically blocks the shell so it can NEVER shoot through teammates!
        io.to(ROOM_ID).emit('combat:prop_hit', { x: hitX, y: hitY, kind: 'ally' });
        projectiles.delete(pid);
      } else {
        const outcome = applyServerImpact(tanks.get(proj.ownerId), hitTank, proj, hitX, hitY, hitNx, hitNy);
        if (outcome === 'ricochet' && (proj.ricochets || 0) < 1) {
          // Deflect shell outward along reflection vector with reduced speed & penetration
          const nLen = Math.hypot(hitNx, hitNy) || 1;
          const nnx = hitNx / nLen;
          const nny = hitNy / nLen;
          const dotVN = proj.vx * nnx + proj.vy * nny;
          proj.vx = (proj.vx - 2 * dotVN * nnx) * 0.72;
          proj.vy = (proj.vy - 2 * dotVN * nny) * 0.72;
          proj.x = hitX + nnx * 4;
          proj.y = hitY + nny * 4;
          proj.penetration = Math.round(proj.penetration * 0.55);
          proj.ricochets = (proj.ricochets || 0) + 1;
          proj.lastRicochetId = hitTank.id;
          proj.life = Math.min(proj.life, 0.75);
          io.to(ROOM_ID).emit('combat:ricochet', {
            id: pid,
            ownerId: proj.ownerId,
            shellType: proj.shellType,
            x: proj.x,
            y: proj.y,
            vx: proj.vx,
            vy: proj.vy,
          });
        } else {
          projectiles.delete(pid);
        }
      }
    }
  }

  io.to(ROOM_ID).emit('room:snapshot', {
    wrecks: wrecks.map((w) => ({
      id: w.id,
      tankId: w.tankId,
      x: Math.round(w.x * 10) / 10,
      y: Math.round(w.y * 10) / 10,
      hullAngle: Math.round(w.hullAngle * 1000) / 1000,
      turretAngle: Math.round(w.turretAngle * 1000) / 1000,
      turretBlown: w.turretBlown,
      camo: w.camo,
      turretLevel: w.turretLevel,
      halfL: w.halfL,
      halfW: w.halfW,
      mass: w.mass,
    })),
    tanks: allTanks.map((t) => ({
      id: t.id,
      tankId: t.tankId,
      halfL: t.halfL,
      halfW: t.halfW,
      nickname: t.nickname,
      team: t.team,
      isBot: t.isBot,
      minCrewToOperate: t.minCrewToOperate,
      mass: t.mass,
      x: Math.round(t.x * 10) / 10,
      y: Math.round(t.y * 10) / 10,
      hullAngle: Math.round(t.hullAngle * 1000) / 1000,
      turretAngle: Math.round(t.turretAngle * 1000) / 1000,
      speed: Math.round(t.speed),
      turretLevel: t.turretLevel,
      engineLevel: t.engineLevel,
      chassisLevel: t.chassisLevel,
      camo: t.camo,
      alive: t.alive,
      turretBlown: t.turretBlown,
      onFire: t.onFire,
      fpeCharges: t.fpeCharges,
      fpeTimer: Math.round(t.fpeTimer * 10) / 10,
      repairTimer: Math.round(t.repairTimer * 10) / 10,
      replenishTimer: Math.round(t.replenishTimer * 10) / 10,
      crewReplenished: t.crewReplenished,
      respawnTimer: Math.round(t.respawnTimer * 10) / 10,
      kills: t.kills,
      hits: t.hits,
      ricochets: t.ricochets,
      deaths: t.deaths,
      inBush: t.inBush,
      spotted: t.spottedTimer > 0,
      crew: t.crew,
      modules: t.modules,
      ammoRacks: t.ammoRacks,
      ammoRemaining: t.ammoRemaining,
      xpEarned: t.xpEarned,
      silverEarned: t.silverEarned,
    })),
  });
}, 50);

// --- Socket.IO Event Handlers ---
io.on('connection', (socket) => {
  let joinedTankId: string | null = null;

  socket.on('room:join', (payload) => {
    try {
      const profile = getPlayerProfileById(Number(payload?.playerId));
      if (!profile) {
        socket.emit('room:error', { message: 'Сначала войдите в ангар.' });
        return;
      }
      socket.join(ROOM_ID);
      if (joinedTankId && tanks.has(joinedTankId)) tanks.delete(joinedTankId);

      const t1 = [...tanks.values()].filter((t) => t.team === 1 && !t.isBot).length;
      const t2 = [...tanks.values()].filter((t) => t.team === 2 && !t.isBot).length;
      const team: 1 | 2 = t1 <= t2 ? 1 : 2;
      const sp = getSpawnPoint(team);

      const selectedTank: TankId = profile.selectedTank === 'bt5' ? 'bt5' : 't26';
      const byTank = (profile.upgradesByTank || {}) as Partial<Record<TankId, typeof profile.upgrades>>;
      const activeUpgrades = byTank[selectedTank] || profile.upgrades;
      const playerTank = new TankEntity({
        id: socket.id,
        tankId: selectedTank,
        playerId: profile.id,
        nickname: profile.nickname,
        team,
        isBot: false,
        x: sp.x,
        y: sp.y,
        angle: sp.angle,
        turretLevel: activeUpgrades.turretLevel === 2 ? 2 : 1,
        engineLevel: activeUpgrades.engineLevel === 2 ? 2 : 1,
        chassisLevel: activeUpgrades.chassisLevel === 2 ? 2 : 1,
        camo: activeUpgrades.camo,
        loadout: clampAmmoLoadout(payload?.ammoLoadout),
      });

      tanks.set(socket.id, playerTank);
      joinedTankId = socket.id;
      rebalanceBots();

      socket.emit('room:init', {
        selfId: socket.id,
        team,
        worldW: WORLD_W,
        worldH: WORLD_H,
        props: mapProps,
        wrecks,
        replenishZone: REPLENISH_ZONES[team],
      });
    } catch {
      socket.emit('room:error', { message: 'Не удалось подключиться к бою.' });
    }
  });

  socket.on('player:state', (state) => {
    const t = tanks.get(socket.id);
    if (!t || !t.alive) return;
    t.lastSeen = Date.now();
    if (!t.isMobilityDisabled() && Number.isFinite(state?.x) && Number.isFinite(state?.y)) {
      if (Math.hypot(state.x - t.x, state.y - t.y) < 140) {
        t.x = state.x;
        t.y = state.y;
        clampEntity(t);
      }
      if (Number.isFinite(state?.hullAngle)) t.hullAngle = normalizeAngle(state.hullAngle);
    }
    if (!t.isTurretJammed() && Number.isFinite(state?.turretAngle)) {
      t.turretAngle = normalizeAngle(state.turretAngle);
    }
    if (Number.isFinite(state?.speed)) {
      t.speed = t.isMobilityDisabled() ? 0 : Math.max(-140, Math.min(200, state.speed));
    }
  });

  socket.on('player:repair', () => {
    tanks.get(socket.id)?.startRepair();
  });

  socket.on('player:fpe', () => {
    tanks.get(socket.id)?.useFireExtinguisher();
  });

  socket.on('player:replenish', () => {
    tanks.get(socket.id)?.startReplenish();
  });

  socket.on('player:fire', (payload) => {
    const t = tanks.get(socket.id);
    if (!t || !t.canFire()) return;
    const rawShell = payload?.shellType;
    const shellType: 'br240' | 'br240p' | 'of240' =
      rawShell === 'br240p' || rawShell === 'of240' ? rawShell : 'br240';
    if (t.ammoRemaining[shellType] <= 0) return;

    const angle = !t.isTurretJammed() && Number.isFinite(payload?.angle) ? Number(payload.angle) : t.turretAngle;
    const baseReload = getVehicleCfg(t.tankId).reloadSec;
    t.reloadTimer = t.crew.commander_loader > 0 ? baseReload : baseReload * 1.42;
    t.turretAngle = angle;
    t.spottedTimer = Math.max(t.spottedTimer, 3.0);
    t.ammoRemaining[shellType]--;
    consumeOneRackShell(t.ammoRacks);

    const spd = shellSpeed(shellType);
    const pid = `p_${crypto.randomBytes(4).toString('hex')}`;
    const tpx = t.x + Math.cos(t.hullAngle) * t.turretOffsetX;
    const tpy = t.y + Math.sin(t.hullAngle) * t.turretOffsetX;
    const mx = tpx + Math.cos(angle) * 18;
    const my = tpy + Math.sin(angle) * 18;
    projectiles.set(pid, {
      id: pid,
      ownerId: t.id,
      ownerTeam: t.team,
      shellType,
      x: mx,
      y: my,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      penetration: shellPenetration(shellType),
      life: 2.2,
      ricochets: 0,
    });
    io.to(ROOM_ID).emit('combat:fire', {
      id: pid,
      ownerId: t.id,
      shellType,
      x: mx,
      y: my,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      angle,
    });
  });

  function persistAndRemove() {
    if (!joinedTankId) return;
    const t = tanks.get(joinedTankId);
    if (t && !t.isBot && t.playerId) {
      const bonusXp = t.hits > 0 || t.kills > 0 ? 20 : 10;
      const bonusSilver = t.hits > 0 || t.kills > 0 ? 150 : 80;
      const updated = awardBattleRewards(t.playerId, {
        xp: t.xpEarned + bonusXp,
        silver: t.silverEarned + bonusSilver,
        isBattle: true,
        kills: t.kills,
      });
      socket.emit('room:summary', {
        kills: t.kills,
        hits: t.hits,
        ricochets: t.ricochets,
        deaths: t.deaths,
        xpEarned: t.xpEarned + bonusXp,
        silverEarned: t.silverEarned + bonusSilver,
        profile: updated,
      });
    }
    tanks.delete(joinedTankId);
    joinedTankId = null;
    rebalanceBots();
  }

  socket.on('room:leave', () => {
    persistAndRemove();
    socket.leave(ROOM_ID);
  });

  socket.on('disconnect', () => {
    persistAndRemove();
  });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`T-26 Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
