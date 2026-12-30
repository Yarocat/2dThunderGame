import React, { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  AmmoLoadout,
  AmmoRackSlot,
  BattleSummary,
  BT5_SPECS,
  CamoId,
  CrewState,
  GameMode,
  getVehicleSpec,
  HitCamReport,
  PlayerProfile,
  SHELL_SPECS,
  ShellType,
  T26_SPECS,
  TankId,
} from '../game/types';
import { getProcessedTankSprites, ProcessedTankSprites } from '../game/spriteProcessor';
import {
  consumeShellFromRacks,
  createInitialAmmoRacks,
  getVehicleHitboxes,
  integrateBodyDrift,
  MassPhysicsBody,
  moduleStatusColor,
  resolveMassOBBCollision,
  segmentIntersectsOBB,
} from '../game/physics';
import {
  applyFireTick,
  countAliveCrew,
  createTargetAmmoRacks,
  evaluateLocalImpact,
  freshCrew,
  freshModules,
  isTankMobilityDisabled,
  isTankTurretJammed,
  LocalTargetTank,
  normalizeAngle,
} from '../game/ballistics';
import { tankAudio } from '../game/audio';
import { HitCamPanel } from './HitCamPanel';
import { ArrowLeft, Eye, Flame, RotateCcw, UserPlus, Volume2, VolumeX, Wrench } from 'lucide-react';

interface BattleViewProps {
  profile: PlayerProfile;
  mode: GameMode;
  ammoLoadout: AmmoLoadout;
  onExit: (summary: BattleSummary | null, updatedProfile?: PlayerProfile | null) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FlyingTurret {
  tankId?: TankId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  vAngle: number;
  camo: CamoId;
  turretLevel: 1 | 2;
  life: number;
}

interface Projectile {
  id: string;
  ownerId: string;
  shellType: ShellType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  ricochets?: number;
  lastRicochetId?: string;
}

interface MapProp {
  id: string;
  kind: 'bush' | 'crater';
  x: number;
  y: number;
  radius: number;
  angle: number;
}

interface WreckEntity {
  id: string;
  tankId?: TankId;
  x: number;
  y: number;
  hullAngle: number;
  turretAngle: number;
  turretBlown: boolean;
  camo: CamoId;
  turretLevel: 1 | 2;
  mass?: number;
  halfL?: number;
  halfW?: number;
  vx?: number;
  vy?: number;
  angVel?: number;
}

interface NetTank {
  id: string;
  tankId?: TankId;
  nickname: string;
  team: 1 | 2;
  isBot: boolean;
  minCrewToOperate: number;
  mass?: number;
  halfL?: number;
  halfW?: number;
  x: number;
  y: number;
  hullAngle: number;
  turretAngle: number;
  speed: number;
  turretLevel: 1 | 2;
  engineLevel: 1 | 2;
  chassisLevel: 1 | 2;
  camo: CamoId;
  alive: boolean;
  turretBlown: boolean;
  onFire: boolean;
  fpeCharges: number;
  fpeTimer: number;
  repairTimer: number;
  replenishTimer: number;
  crewReplenished: boolean;
  respawnTimer: number;
  kills: number;
  hits: number;
  ricochets: number;
  deaths: number;
  inBush: boolean;
  spotted: boolean;
  crew: CrewState;
  modules: ReturnType<typeof freshModules>;
  ammoRacks: AmmoRackSlot[];
  ammoRemaining: AmmoLoadout;
  xpEarned: number;
  silverEarned: number;
}

const TRAINING_W = 1900;
const TRAINING_H = 1200;
const TRAINING_REPLENISH_ZONE = { x: 410, y: 590, r: 135 };

function findSafeTrainingSpawnPoint(
  radius: number,
  obstacles: Array<{ x: number; y: number }>,
  worldW = TRAINING_W,
  worldH = TRAINING_H
): { x: number; y: number } {
  const minX = 180;
  const maxX = worldW - 180;
  const minY = 170;
  const maxY = worldH - 170;
  let best = { x: 1100, y: 860 };
  let bestDist = -1;

  for (let attempt = 0; attempt < 90; attempt++) {
    const cx = minX + Math.random() * (maxX - minX);
    const cy = minY + Math.random() * (maxY - minY);
    let minDist = Infinity;
    for (const o of obstacles) {
      const d = Math.hypot(o.x - cx, o.y - cy);
      if (d < minDist) minDist = d;
    }
    if (minDist >= radius) return { x: cx, y: cy };
    if (minDist > bestDist) {
      bestDist = minDist;
      best = { x: cx, y: cy };
    }
  }
  return best;
}

function buildTrainingTargets(initialPlayerPos = { x: 420, y: 590 }, existingWrecks: WreckEntity[] = []): LocalTargetTank[] {
  const baseX = 560;
  const targets: LocalTargetTank[] = [
    {
      id: 'tgt_100_0',
      nickname: 'Мишень 100 м (0°)',
      label: '100 м · 0° (Лоб)',
      x: baseX + 260,
      y: 360,
      hullAngle: Math.PI,
      turretAngle: Math.PI,
      turretLevel: 1,
      camo: '4bo',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 260,
      patrolBaseY: 360,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(36),
      shellCycleIdx: 0,
    },
    {
      id: 'tgt_100_45',
      nickname: 'Мишень 100 м (45°)',
      label: '100 м · 45° (Угол)',
      x: baseX + 260,
      y: 590,
      hullAngle: Math.PI + Math.PI / 4,
      turretAngle: Math.PI + Math.PI / 4,
      turretLevel: 1,
      camo: 'summer',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 260,
      patrolBaseY: 590,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(36),
      shellCycleIdx: 0,
    },
    {
      id: 'tgt_200_75',
      nickname: 'Мишень 200 м (75°)',
      label: '200 м · 75° (Рикошет)',
      x: baseX + 520,
      y: 475,
      hullAngle: Math.PI + (75 * Math.PI) / 180,
      turretAngle: Math.PI,
      turretLevel: 2,
      camo: 'winter',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 520,
      patrolBaseY: 475,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(30),
      shellCycleIdx: 0,
    },
    {
      id: 'tgt_200_side',
      nickname: 'Мишень 200 м (Борт)',
      label: '200 м · Борт (БК)',
      x: baseX + 520,
      y: 780,
      hullAngle: Math.PI / 2,
      turretAngle: Math.PI / 2,
      turretLevel: 1,
      camo: '4bo',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 520,
      patrolBaseY: 780,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(48),
      shellCycleIdx: 0,
    },
    {
      id: 'tgt_400_move',
      nickname: 'Движущаяся Т-26',
      label: '400 м · Движется',
      x: baseX + 940,
      y: 590,
      hullAngle: Math.PI / 2,
      turretAngle: Math.PI,
      turretLevel: 2,
      camo: 'summer',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: true,
      patrolBaseX: baseX + 940,
      patrolBaseY: 590,
      patrolPhase: 0,
      patrolAmp: 230,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(36),
      shellCycleIdx: 0,
    },
    {
      id: 'tgt_bt5_demo',
      tankId: 'bt5',
      nickname: 'Мишень БТ-5 (Кристи)',
      label: 'БТ-5 · 11.5 т (борт)',
      x: baseX + 760,
      y: 920,
      hullAngle: Math.PI,
      turretAngle: Math.PI,
      turretLevel: 2,
      camo: '4bo',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 0,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 760,
      patrolBaseY: 920,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: BT5_SPECS.minCrewToOperate,
      mass: BT5_SPECS.mass,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(36),
      shellCycleIdx: 0,
    },
    // Active Aggressive Firing-Point Bot on Training Ground!
    {
      id: 'bot_firing_point',
      nickname: '[ОГНЕВАЯ ТОЧКА / БОТ]',
      label: '[ОГНЕВАЯ ТОЧКА / БОТ]',
      isBot: true,
      isFiringPoint: true,
      x: baseX + 490,
      y: 235,
      hullAngle: Math.PI - 0.35,
      turretAngle: Math.PI - 0.35,
      turretLevel: 2,
      camo: 'winter',
      alive: true,
      turretBlown: false,
      onFire: false,
      fireAccum: 0,
      reloadTimer: 2.8,
      repairTimer: 0,
      respawnTimer: 0,
      isMoving: false,
      patrolBaseX: baseX + 490,
      patrolBaseY: 235,
      patrolPhase: 0,
      patrolAmp: 0,
      minCrewToOperate: T26_SPECS.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createTargetAmmoRacks(42),
      shellCycleIdx: 0,
    },
  ];

  // Spawn a circular-patrolling shooting bot in a safe random clear zone!
  const occupied = [
    initialPlayerPos,
    ...targets.map((t) => ({ x: t.x, y: t.y })),
    ...existingWrecks.map((w) => ({ x: w.x, y: w.y })),
  ];
  const patrolSpot = findSafeTrainingSpawnPoint(180, occupied, TRAINING_W, TRAINING_H);
  const startAngle = Math.random() * Math.PI * 2;
  targets.push({
    id: 'bot_patrol',
    nickname: '[ПАТРУЛЬНЫЙ БОТ]',
    label: '[ПАТРУЛЬНЫЙ БОТ]',
    isBot: true,
    isFiringPoint: true,
    isPatrolBot: true,
    x: patrolSpot.x,
    y: patrolSpot.y,
    hullAngle: startAngle,
    turretAngle: startAngle,
    turretLevel: 2,
    camo: 'summer',
    alive: true,
    turretBlown: false,
    onFire: false,
    fireAccum: 0,
    reloadTimer: 3.0,
    repairTimer: 0,
    respawnTimer: 0,
    isMoving: true,
    patrolBaseX: patrolSpot.x,
    patrolBaseY: patrolSpot.y,
    patrolPhase: startAngle,
    patrolAmp: 0,
    patrolRadius: 135,
    minCrewToOperate: T26_SPECS.minCrewToOperate,
    crew: freshCrew(),
    modules: freshModules(),
    ammoRacks: createTargetAmmoRacks(42),
    shellCycleIdx: 0,
    mass: T26_SPECS.mass,
    speed: 0,
    vx: 0,
    vy: 0,
    angVel: 0,
    aiReverseTimer: 0,
    aiReverseDir: 1,
    aiStuckTimer: 0,
    lastPosX: patrolSpot.x,
    lastPosY: patrolSpot.y,
  });

  return targets;
}

function drawXRayTankOverlay(
  ctx: CanvasRenderingContext2D,
  tankId: TankId | undefined,
  hullAngle: number,
  turretAngle: number,
  crew: CrewState,
  modules: ReturnType<typeof freshModules>,
  ammoRacks: AmmoRackSlot[],
  turretBlown: boolean
) {
  const spec = getVehicleSpec(tankId);
  const hitboxes = getVehicleHitboxes(tankId);
  const hL = spec.obbHalfLength;
  const hW = spec.obbHalfWidth;

  ctx.save();
  ctx.rotate(hullAngle);
  ctx.fillStyle = 'rgba(10, 12, 9, 0.8)';
  ctx.fillRect(-hL, -hW, hL * 2, hW * 2);
  ctx.strokeStyle = 'rgba(236, 232, 220, 0.35)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(-hL, -hW, hL * 2, hW * 2);

  for (const box of hitboxes.hull) {
    const rx = box.x - box.halfL;
    const ry = box.y - box.halfW;
    const rw = box.halfL * 2;
    const rh = box.halfW * 2;
    if (box.isAmmoRack) {
      const rack = ammoRacks.find((r) => r.id === box.id);
      ctx.fillStyle = 'rgba(20, 22, 18, 0.9)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = rack ? moduleStatusColor(rack.hp) : '#52524C';
      ctx.strokeRect(rx, ry, rw, rh);
      if (rack) {
        const cols = 6;
        const rows = Math.ceil(rack.capacity / cols);
        const cw = (rw - 1.5) / cols;
        const ch = (rh - 1.5) / rows;
        for (let i = 0; i < rack.capacity; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          ctx.fillStyle =
            i < rack.shells
              ? rack.hp <= 34
                ? '#EF4444'
                : rack.hp <= 69
                ? '#EAB308'
                : '#E59C3C'
              : 'rgba(255,255,255,0.08)';
          ctx.fillRect(rx + 0.75 + c * cw, ry + 0.75 + r * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
        }
      }
      continue;
    }
    const hp = modules[box.id as keyof ReturnType<typeof freshModules>] ?? 100;
    ctx.fillStyle = moduleStatusColor(hp);
    ctx.globalAlpha = box.isTrack ? 0.65 : 0.85;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = hp <= 0 ? '#EF4444' : '#0F120E';
    ctx.strokeRect(rx, ry, rw, rh);
  }

  for (const d of hitboxes.crew.filter((cr) => !cr.inTurret)) {
    ctx.fillStyle = moduleStatusColor(crew[d.id]);
    ctx.beginPath();
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = crew[d.id] <= 0 ? '#EF4444' : '#0F120E';
    ctx.stroke();
  }

  if (!turretBlown) {
    ctx.save();
    ctx.translate(spec.turretOffsetX, 0);
    ctx.rotate(turretAngle - hullAngle);
    for (const box of hitboxes.turret) {
      const rx = box.x - box.halfL;
      const ry = box.y - box.halfW;
      const rw = box.halfL * 2;
      const rh = box.halfW * 2;
      if (box.isAmmoRack) {
        const rack = ammoRacks.find((r) => r.id === box.id);
        ctx.fillStyle = 'rgba(20, 22, 18, 0.9)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = rack ? moduleStatusColor(rack.hp) : '#52524C';
        ctx.strokeRect(rx, ry, rw, rh);
        if (rack) {
          const cols = 3;
          const rows = Math.ceil(rack.capacity / cols);
          const cw = (rw - 1.2) / cols;
          const ch = (rh - 1.2) / rows;
          for (let i = 0; i < rack.capacity; i++) {
            const c = i % cols;
            const r = Math.floor(i / cols);
            ctx.fillStyle = i < rack.shells ? (rack.hp <= 34 ? '#EF4444' : '#E59C3C') : 'rgba(255,255,255,0.08)';
            ctx.fillRect(rx + 0.6 + c * cw, ry + 0.6 + r * ch, Math.max(1, cw - 0.5), Math.max(1, ch - 0.5));
          }
        }
        continue;
      }
      const hp = modules[box.id as keyof ReturnType<typeof freshModules>] ?? 100;
      ctx.fillStyle = moduleStatusColor(hp);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = hp <= 0 ? '#EF4444' : '#0F120E';
      ctx.strokeRect(rx, ry, rw, rh);
    }
    for (const c of hitboxes.crew.filter((cr) => cr.inTurret)) {
      ctx.fillStyle = moduleStatusColor(crew[c.id]);
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = crew[c.id] <= 0 ? '#EF4444' : '#0F120E';
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export const BattleView: React.FC<BattleViewProps> = ({ profile, mode, ammoLoadout, onExit }) => {
  const playerTankId: TankId = profile.selectedTank === 'bt5' ? 'bt5' : 't26';
  const playerSpec = getVehicleSpec(playerTankId);
  const playerUpgrades = profile.upgradesByTank?.[playerTankId] || profile.upgrades;
  const playerCamo = playerUpgrades.camo;
  const playerTurretLevel: 1 | 2 = playerUpgrades.turretLevel === 2 ? 2 : 1;
  const playerEngineLevel: 1 | 2 = playerUpgrades.engineLevel === 2 ? 2 : 1;
  const playerChassisLevel: 1 | 2 = playerUpgrades.chassisLevel === 2 ? 2 : 1;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const resetTriggerRef = useRef<(() => void) | null>(null);
  const fpeTriggerRef = useRef<(() => void) | null>(null);
  const replenishTriggerRef = useRef<(() => void) | null>(null);
  const repairTriggerRef = useRef<(() => void) | null>(null);

  const initialAmmo: AmmoLoadout =
    ammoLoadout.br240 + ammoLoadout.br240p + ammoLoadout.of240 > 0
      ? { ...ammoLoadout }
      : { br240: 12, br240p: 0, of240: 0 };

  const [shellType, setShellType] = useState<ShellType>(
    initialAmmo.br240 > 0 ? 'br240' : initialAmmo.br240p > 0 ? 'br240p' : 'of240'
  );
  const [xrayOn, setXrayOn] = useState(false);
  const [reloadLeft, setReloadLeft] = useState(0);
  const [repairLeft, setRepairLeft] = useState(0);
  const [fpeCharges, setFpeCharges] = useState(2);
  const [fpeLeft, setFpeLeft] = useState(0);
  const [replenishLeft, setReplenishLeft] = useState(0);
  const [crewReplenished, setCrewReplenished] = useState(false);
  const [inReplenishZone, setInReplenishZone] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [aliveCrew, setAliveCrew] = useState(3);
  const [selfModules, setSelfModules] = useState(freshModules());
  const [selfCrew, setSelfCrew] = useState(freshCrew());
  const [selfAmmoLeft, setSelfAmmoLeft] = useState<AmmoLoadout>(initialAmmo);
  const [selfAlive, setSelfAlive] = useState(true);
  const [selfRespawn, setSelfRespawn] = useState(0);
  const [selfOnFire, setSelfOnFire] = useState(false);
  const [selfSpotted, setSelfSpotted] = useState(false);
  const [inBushNow, setInBushNow] = useState(false);
  const [hitCam, setHitCam] = useState<HitCamReport | null>(null);
  const [killFeed, setKillFeed] = useState<string[]>([]);
  const [stats, setStats] = useState({ hits: 0, kills: 0, ricochets: 0, deaths: 0 });
  const [muted, setMuted] = useState(tankAudio.muted);
  const [netStatus, setNetStatus] = useState<'connecting' | 'connected' | 'local'>(
    mode === 'multiplayer' ? 'connecting' : 'local'
  );
  const [combatantsCount, setCombatantsCount] = useState(0);
  const [summaryModal, setSummaryModal] = useState<{
    summary: BattleSummary;
    updatedProfile: PlayerProfile | null;
  } | null>(null);

  const shellRef = useRef<ShellType>(shellType);
  const xrayRef = useRef(false);
  shellRef.current = shellType;
  xrayRef.current = xrayOn;

  const statsRef = useRef({ hits: 0, kills: 0, ricochets: 0, deaths: 0 });

  useEffect(() => {
    let disposed = false;
    let raf = 0;

    const spriteMap = new Map<string, ProcessedTankSprites>();
    const tankIds: TankId[] = ['t26', 'bt5'];
    const camos: CamoId[] = ['4bo', 'winter', 'summer'];
    const levels: Array<1 | 2> = [1, 2];
    Promise.all(
      tankIds.flatMap((tid) =>
        camos.flatMap((c) =>
          levels.map(async (lvl) => {
            const sp = await getProcessedTankSprites(tid, c, lvl);
            spriteMap.set(`${tid}_${c}_${lvl}`, sp);
          })
        )
      )
    );

    let worldW = mode === 'training' ? TRAINING_W : 2400;
    let worldH = mode === 'training' ? TRAINING_H : 1600;
    let selfId = 'local_player';
    let selfTeam: 1 | 2 = 1;
    let replenishZone = mode === 'training' ? TRAINING_REPLENISH_ZONE : { x: 290, y: 800, r: 155 };

    const totalInitialShells = initialAmmo.br240 + initialAmmo.br240p + initialAmmo.of240;
    const myTank = {
      tankId: playerTankId,
      x: mode === 'training' ? 420 : 320,
      y: mode === 'training' ? 590 : 800,
      hullAngle: 0,
      turretAngle: 0,
      speed: 0,
      mass: playerSpec.mass,
      halfL: playerSpec.obbHalfLength,
      halfW: playerSpec.obbHalfWidth,
      turretOffsetX: playerSpec.turretOffsetX,
      vx: 0,
      vy: 0,
      angVel: 0,
      reloadTimer: 0,
      repairTimer: 0,
      fpeCharges: 2,
      fpeTimer: 0,
      replenishTimer: 0,
      crewReplenished: false,
      recoil: 0,
      alive: true,
      turretBlown: false,
      onFire: false,
      respawnTimer: 0,
      minCrewToOperate: playerSpec.minCrewToOperate,
      crew: freshCrew(),
      modules: freshModules(),
      ammoRacks: createInitialAmmoRacks(totalInitialShells),
      ammoRemaining: { ...initialAmmo },
    };

    let mapProps: MapProp[] = [];
    let wrecks: WreckEntity[] = [];
    let trainingTargets: LocalTargetTank[] = mode === 'training' ? buildTrainingTargets() : [];
    let netTanks: NetTank[] = [];
    const projectiles: Projectile[] = [];
    const particles: Particle[] = [];
    const flyingTurrets: FlyingTurret[] = [];
    let screenShake = 0;

    const keys = new Set<string>();
    const mouse = { sx: 640, sy: 360, down: false };
    let cameraX = myTank.x;
    let cameraY = myTank.y;

    const pushFeed = (msg: string) => setKillFeed((prev) => [msg, ...prev].slice(0, 4));

    const spawnSparks = (x: number, y: number, color: string, count: number, speedScale = 1) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (55 + Math.random() * 145) * speedScale;
        particles.push({
          x, y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.28 + Math.random() * 0.35,
          maxLife: 0.63,
          size: 2 + Math.random() * 2.5,
          color,
        });
      }
    };

    const spawnFireSmoke = (x: number, y: number, hullAngle: number) => {
      // Flames & dense black smoke billowing from rear engine deck (МТО)
      const ex = x - Math.cos(hullAngle) * 18;
      const ey = y - Math.sin(hullAngle) * 18;
      if (Math.random() < 0.72) {
        particles.push({
          x: ex + (Math.random() - 0.5) * 14,
          y: ey + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 20,
          vy: -35 - Math.random() * 35,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          size: 4 + Math.random() * 3.5,
          color: Math.random() > 0.35 ? '#F97316' : '#FDE047',
        });
      }
      if (Math.random() < 0.55) {
        particles.push({
          x: ex + (Math.random() - 0.5) * 12,
          y: ey + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 18,
          vy: -24 - Math.random() * 26,
          life: 0.7 + Math.random() * 0.5,
          maxLife: 1.2,
          size: 6 + Math.random() * 5,
          color: '#1C1C1A',
        });
      }
    };

    const spawnExplosion = (x: number, y: number, big = false) => {
      spawnSparks(x, y, '#F59E0B', big ? 30 : 12, big ? 1.55 : 1);
      spawnSparks(x, y, '#EF4444', big ? 24 : 8, big ? 1.25 : 0.8);
      spawnSparks(x, y, '#52524C', big ? 18 : 8, big ? 0.6 : 0.5);
    };

    const spawnFirePillar = (x: number, y: number) => {
      for (let i = 0; i < 42; i++) {
        particles.push({
          x: x + (Math.random() - 0.5) * 20,
          y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 90,
          vy: -80 - Math.random() * 185,
          life: 0.5 + Math.random() * 0.65,
          maxLife: 1.15,
          size: 4 + Math.random() * 5,
          color: i % 2 === 0 ? '#F97316' : '#FDE047',
        });
      }
    };

    const spawnFlyingTurret = (x: number, y: number, camo: CamoId, turretLevel: 1 | 2, tankId: TankId = 't26') => {
      const a = Math.random() * Math.PI * 2;
      flyingTurrets.push({
        tankId,
        x, y, z: 12,
        vx: Math.cos(a) * (48 + Math.random() * 48),
        vy: Math.sin(a) * (48 + Math.random() * 48),
        vz: 155 + Math.random() * 55,
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() > 0.5 ? 1 : -1) * (4.5 + Math.random() * 4),
        camo, turretLevel, life: 9.0,
      });
    };

    const resetTrainingAll = () => {
      myTank.x = 420;
      myTank.y = 590;
      myTank.hullAngle = 0;
      myTank.turretAngle = 0;
      myTank.speed = 0;
      myTank.vx = 0;
      myTank.vy = 0;
      myTank.angVel = 0;
      myTank.alive = true;
      myTank.turretBlown = false;
      myTank.onFire = false;
      myTank.fpeCharges = 2;
      myTank.fpeTimer = 0;
      myTank.reloadTimer = 0;
      myTank.repairTimer = 0;
      myTank.replenishTimer = 0;
      myTank.crewReplenished = false;
      myTank.crew = freshCrew();
      myTank.modules = freshModules();
      myTank.ammoRemaining = { ...initialAmmo };
      myTank.ammoRacks = createInitialAmmoRacks(totalInitialShells);
      trainingTargets = buildTrainingTargets({ x: myTank.x, y: myTank.y }, []);
      wrecks = [];
      projectiles.length = 0;
      flyingTurrets.length = 0;
      setSelfCrew({ ...myTank.crew });
      setSelfModules({ ...myTank.modules });
      setAliveCrew(3);
      setSelfAlive(true);
      setSelfOnFire(false);
      setFpeCharges(2);
      setFpeLeft(0);
      setRepairLeft(0);
      setReplenishLeft(0);
      setCrewReplenished(false);
      setSelfAmmoLeft({ ...myTank.ammoRemaining });
      pushFeed('Полигон перезапущен: техника и мишени восстановлены');
    };
    resetTriggerRef.current = resetTrainingAll;

    const triggerFPE = () => {
      tankAudio.playUiClick();
      if (mode === 'multiplayer') {
        socket?.emit('player:fpe');
        return;
      }
      if (myTank.alive && myTank.onFire && myTank.fpeCharges > 0 && myTank.fpeTimer <= 0) {
        myTank.fpeCharges--;
        myTank.onFire = false;
        myTank.fpeTimer = 2.0;
        myTank.speed = 0;
        setFpeCharges(myTank.fpeCharges);
        setSelfOnFire(false);
        setFpeLeft(2.0);
        pushFeed('Пожар потушен огнетушителем (ППО)');
      }
    };
    fpeTriggerRef.current = triggerFPE;

    const triggerRepair = () => {
      tankAudio.playUiClick();
      if (mode === 'multiplayer') {
        socket?.emit('player:repair');
        return;
      }
      if (myTank.alive && myTank.repairTimer <= 0 && myTank.fpeTimer <= 0) {
        myTank.repairTimer = playerChassisLevel === 2 ? playerSpec.repairSec.top : playerSpec.repairSec.stock;
        myTank.speed = 0;
        setRepairLeft(myTank.repairTimer);
      }
    };
    repairTriggerRef.current = triggerRepair;

    const triggerReplenish = () => {
      tankAudio.playUiClick();
      if (mode === 'multiplayer') {
        socket?.emit('player:replenish');
        return;
      }
      const inZone = Math.hypot(myTank.x - replenishZone.x, myTank.y - replenishZone.y) <= replenishZone.r;
      const aliveC = countAliveCrew(myTank.crew);
      if (
        myTank.alive &&
        !myTank.crewReplenished &&
        myTank.replenishTimer <= 0 &&
        aliveC < 3 &&
        aliveC >= myTank.minCrewToOperate &&
        inZone &&
        Math.abs(myTank.speed) < 12
      ) {
        myTank.replenishTimer = 10.0;
        myTank.speed = 0;
        setReplenishLeft(10.0);
        pushFeed('Начато пополнение экипажа (10 с)');
      }
    };
    replenishTriggerRef.current = triggerReplenish;

    let socket: Socket | null = null;
    if (mode === 'multiplayer') {
      socket = io({ transports: ['websocket', 'polling'] });
      socketRef.current = socket;

      socket.on('connect', () => {
        setNetStatus('connected');
        socket?.emit('room:join', { playerId: profile.id, ammoLoadout: initialAmmo });
      });

      socket.on('disconnect', () => setNetStatus('connecting'));

      socket.on('room:init', (init) => {
        selfId = init.selfId;
        selfTeam = init.team;
        worldW = init.worldW;
        worldH = init.worldH;
        mapProps = init.props || [];
        wrecks = init.wrecks || [];
        if (init.replenishZone) replenishZone = init.replenishZone;
        myTank.x = selfTeam === 1 ? 300 : worldW - 300;
        myTank.y = worldH / 2;
        myTank.hullAngle = selfTeam === 1 ? 0 : Math.PI;
        myTank.turretAngle = myTank.hullAngle;
      });

      socket.on('room:snapshot', (snap) => {
        const list: NetTank[] = snap.tanks || [];
        netTanks = list;
        if (Array.isArray(snap.wrecks)) wrecks = snap.wrecks;
        setCombatantsCount(list.length);
        const me = list.find((t) => t.id === selfId);
        if (me) {
          myTank.crew = me.crew;
          myTank.modules = me.modules;
          myTank.ammoRacks = me.ammoRacks || myTank.ammoRacks;
          myTank.ammoRemaining = me.ammoRemaining || myTank.ammoRemaining;
          myTank.alive = me.alive;
          myTank.turretBlown = me.turretBlown;
          myTank.onFire = me.onFire;
          myTank.fpeCharges = me.fpeCharges;
          myTank.fpeTimer = me.fpeTimer;
          myTank.repairTimer = me.repairTimer;
          myTank.replenishTimer = me.replenishTimer;
          myTank.crewReplenished = me.crewReplenished;
          myTank.respawnTimer = me.respawnTimer;
          setSelfCrew({ ...me.crew });
          setSelfModules({ ...me.modules });
          setSelfAmmoLeft({ ...myTank.ammoRemaining });
          setAliveCrew(countAliveCrew(me.crew));
          setSelfAlive(me.alive);
          setSelfRespawn(me.respawnTimer);
          setSelfOnFire(me.onFire);
          setFpeCharges(me.fpeCharges);
          setFpeLeft(me.fpeTimer);
          setRepairLeft(me.repairTimer);
          setReplenishLeft(me.replenishTimer);
          setCrewReplenished(me.crewReplenished);
          setSelfSpotted(me.spotted);
          setInBushNow(me.inBush);
          statsRef.current = { hits: me.hits, kills: me.kills, ricochets: me.ricochets, deaths: me.deaths };
          setStats({ ...statsRef.current });
          if (Math.hypot(myTank.x - me.x, myTank.y - me.y) > 190) {
            myTank.x = me.x;
            myTank.y = me.y;
            myTank.hullAngle = me.hullAngle;
          }
        }
      });

      socket.on('combat:fire', (ev) => {
        if (ev.ownerId === selfId) return;
        projectiles.push({ id: ev.id, ownerId: ev.ownerId, shellType: ev.shellType, x: ev.x, y: ev.y, vx: ev.vx, vy: ev.vy, life: 2.0 });
        spawnSparks(ev.x, ev.y, '#FDE68A', 5, 0.5);
        if (Math.hypot(ev.x - myTank.x, ev.y - myTank.y) < 900) tankAudio.playCannonFire(false);
      });

      socket.on('combat:prop_hit', (ev) => {
        const distNear = projectiles.findIndex((p) => Math.hypot(p.x - ev.x, p.y - ev.y) < 70);
        if (distNear >= 0) projectiles.splice(distNear, 1);
        spawnSparks(ev.x, ev.y, ev.kind === 'ally' ? '#FBBF24' : '#B8B0A0', ev.kind === 'ally' ? 10 : 8, 0.75);
      });

      socket.on('combat:ricochet', (ev) => {
        const existing = projectiles.find((p) => p.id === ev.id);
        if (existing) {
          existing.x = ev.x;
          existing.y = ev.y;
          existing.vx = ev.vx;
          existing.vy = ev.vy;
          existing.ricochets = (existing.ricochets || 0) + 1;
        } else {
          projectiles.push({
            id: ev.id,
            ownerId: ev.ownerId,
            shellType: ev.shellType,
            x: ev.x,
            y: ev.y,
            vx: ev.vx,
            vy: ev.vy,
            life: 0.75,
            ricochets: 1,
          });
        }
        spawnSparks(ev.x, ev.y, '#38BDF8', 12, 1.1);
      });

      socket.on('combat:hit', (ev) => {
        const distNear = projectiles.findIndex((p) => Math.hypot(p.x - ev.x, p.y - ev.y) < 60);
        if (distNear >= 0) projectiles.splice(distNear, 1);

        if (ev.outcome === 'ricochet') {
          spawnSparks(ev.x, ev.y, '#38BDF8', 12, 1.1);
          if (ev.attackerId === selfId || ev.targetId === selfId) tankAudio.playRicochet();
        } else if (ev.outcome === 'ammo_rack') {
          spawnExplosion(ev.x, ev.y, true);
          spawnFirePillar(ev.x, ev.y);
          screenShake = Math.max(screenShake, 12);
          const tgt = netTanks.find((t) => t.id === ev.targetId);
          spawnFlyingTurret(ev.x, ev.y, tgt?.camo || '4bo', tgt?.turretLevel || 1, tgt?.tankId || ev.tankId || 't26');
          tankAudio.playAmmoRackExplosion();
          pushFeed(`${ev.attackerNickname} → ДЕТОНАЦИЯ БК: ${ev.targetNickname}`);
        } else if (ev.outcome === 'crew_ko') {
          spawnExplosion(ev.x, ev.y, true);
          screenShake = Math.max(screenShake, 7);
          tankAudio.playPenetration();
          pushFeed(`${ev.attackerNickname} → экипаж выведен: ${ev.targetNickname}`);
        } else if (ev.outcome === 'penetration' || ev.outcome === 'he_blast') {
          spawnExplosion(ev.x, ev.y, false);
          if (ev.attackerId === selfId || ev.targetId === selfId) tankAudio.playPenetration();
        } else {
          spawnSparks(ev.x, ev.y, '#E2E8F0', 7, 0.6);
        }

        if (ev.fireStarted && (ev.attackerId === selfId || ev.targetId === selfId)) {
          pushFeed(`ПОЖАР: ${ev.targetNickname}`);
        }

        if (ev.attackerId === selfId || ev.targetId === selfId) {
          setHitCam({
            id: `${Date.now()}_${Math.random()}`,
            timestamp: Date.now(),
            tankId: ev.tankId || 't26',
            targetNickname: ev.targetNickname,
            attackerNickname: ev.attackerNickname,
            shellType: ev.shellType,
            plateName: ev.plateName,
            baseArmor: ev.baseArmor,
            effectiveArmor: ev.effectiveArmor,
            impactAngleDeg: ev.impactAngleDeg,
            penetration: ev.penetration,
            outcome: ev.outcome,
            localX: ev.localX,
            localY: ev.localY,
            shellAngle: ev.shellAngle,
            turretLocalAngle: ev.turretLocalAngle,
            damagedModules: ev.damagedModules || [],
            ammoRacks: ev.ammoRacks,
            crewState: ev.crewState,
            moduleState: ev.moduleState,
            minCrewToOperate: ev.minCrewToOperate,
            detonatedRackId: ev.detonatedRackId,
            fireStarted: ev.fireStarted,
            isOutgoing: ev.attackerId === selfId,
          });
        }
      });

      socket.on('room:summary', (sum) => {
        setSummaryModal({
          summary: {
            mode: 'multiplayer',
            kills: sum.kills,
            hits: sum.hits,
            ricochets: sum.ricochets,
            deaths: sum.deaths,
            xpEarned: sum.xpEarned,
            silverEarned: sum.silverEarned,
          },
          updatedProfile: sum.profile || null,
        });
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keys.add(code);
      if (code === 'Digit1') setShellType('br240');
      if (code === 'Digit2') setShellType('br240p');
      if (code === 'Digit3') setShellType('of240');
      if (code === 'Digit6') triggerFPE();
      if (code === 'Equal') triggerReplenish();
      if (code === 'KeyO') setXrayOn((v) => !v);
      if (code === 'KeyR') triggerRepair();
      if (code === 'Space') {
        e.preventDefault();
        tryFire();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
    const onMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      mouse.sx = e.clientX - rect.left;
      mouse.sy = e.clientY - rect.top;
    };
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      mouse.down = true;
      tryFire();
    };
    const onMouseUp = () => {
      mouse.down = false;
    };

    const tryFire = () => {
      if (!myTank.alive || myTank.reloadTimer > 0 || myTank.fpeTimer > 0) return;
      if (myTank.modules.breech <= 0 || myTank.modules.barrel <= 0) return;
      const sType = shellRef.current;
      if (myTank.ammoRemaining[sType] <= 0) return;

      const spec = SHELL_SPECS[sType];
      const baseReload = playerSpec.reloadSec;
      myTank.reloadTimer = myTank.crew.commander_loader > 0 ? baseReload : baseReload * 1.42;
      myTank.recoil = 7;
      screenShake = Math.max(screenShake, 3.5);
      tankAudio.playCannonFire(sType === 'of240');

      const turretWX = myTank.x + Math.cos(myTank.hullAngle) * myTank.turretOffsetX;
      const turretWY = myTank.y + Math.sin(myTank.hullAngle) * myTank.turretOffsetX;
      const muzzleDist = playerTankId === 'bt5' ? 44 : 34;
      const muzzleX = turretWX + Math.cos(myTank.turretAngle) * muzzleDist;
      const muzzleY = turretWY + Math.sin(myTank.turretAngle) * muzzleDist;
      // Spawn physics ray slightly closer to turret center so point-blank bumper contact cannot skip an OBB
      const sx = turretWX + Math.cos(myTank.turretAngle) * 18;
      const sy = turretWY + Math.sin(myTank.turretAngle) * 18;
      spawnSparks(muzzleX, muzzleY, '#FDE68A', 8, 0.7);
      spawnSparks(muzzleX, muzzleY, '#9CA3AF', 6, 0.45);

      if (mode === 'multiplayer' && socket) {
        socket.emit('player:fire', { shellType: sType, angle: myTank.turretAngle });
        projectiles.push({
          id: `opt_${Date.now()}`, ownerId: selfId, shellType: sType,
          x: sx, y: sy, vx: Math.cos(myTank.turretAngle) * spec.speed, vy: Math.sin(myTank.turretAngle) * spec.speed, life: 2.0,
        });
      } else {
        myTank.ammoRemaining[sType]--;
        consumeShellFromRacks(myTank.ammoRacks);
        setSelfAmmoLeft({ ...myTank.ammoRemaining });
        projectiles.push({
          id: `loc_${Date.now()}_${Math.random()}`, ownerId: selfId, shellType: sType,
          x: sx, y: sy, vx: Math.cos(myTank.turretAngle) * spec.speed, vy: Math.sin(myTank.turretAngle) * spec.speed, life: 2.2,
          ricochets: 0,
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onMouseUp);
    const canvasEl = canvasRef.current;
    canvasEl?.addEventListener('mousemove', onMouseMove);
    canvasEl?.addEventListener('mousedown', onMouseDown);

    const drawTank = (
      ctx: CanvasRenderingContext2D,
      opts: {
        tankId?: TankId;
        x: number; y: number; hullAngle: number; turretAngle: number;
        camo: CamoId; turretLevel: 1 | 2; alive: boolean; turretBlown: boolean;
        onFire: boolean; recoil?: number; label?: string; labelColor?: string;
        alpha?: number; crew: CrewState; modules: ReturnType<typeof freshModules>;
        ammoRacks?: AmmoRackSlot[];
      }
    ) => {
      const tid: TankId = opts.tankId === 'bt5' ? 'bt5' : 't26';
      const vSpec = getVehicleSpec(tid);
      const sp = spriteMap.get(`${tid}_${opts.camo}_${opts.turretLevel}`) || spriteMap.get(`${tid}_4bo_1`) || spriteMap.get('t26_4bo_1');
      if (!sp) return;
      const scale = vSpec.spriteScale;
      const hullDrawX = tid === 'bt5' ? -sp.width * 0.5 * scale : -sp.hullPivotX * scale;
      const hullDrawY = tid === 'bt5' ? -sp.height * 0.5 * scale : -sp.hullPivotY * scale;
      const turretShiftX = tid === 'bt5' ? (sp.hullPivotX - sp.width * 0.5) * scale : 0;

      ctx.save();
      ctx.globalAlpha = opts.alpha ?? 1;
      ctx.translate(opts.x, opts.y);

      ctx.save();
      ctx.rotate(opts.hullAngle);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fillRect(hullDrawX + 3, hullDrawY + 4, sp.width * scale, sp.height * scale);
      ctx.drawImage(sp.hullCanvas, hullDrawX, hullDrawY, sp.width * scale, sp.height * scale);
      if (!opts.alive) {
        ctx.fillStyle = 'rgba(12, 12, 10, 0.68)';
        ctx.fillRect(hullDrawX, hullDrawY, sp.width * scale, sp.height * scale);
      }
      ctx.restore();

      if (!opts.turretBlown && !xrayRef.current) {
        const tx = Math.cos(opts.hullAngle) * turretShiftX;
        const ty = Math.sin(opts.hullAngle) * turretShiftX;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(opts.turretAngle);
        const rec = opts.recoil || 0;
        ctx.drawImage(sp.turretCanvas, -sp.turretPivotX * scale - rec, -sp.turretPivotY * scale, sp.turretCanvas.width * scale, sp.turretCanvas.height * scale);
        if (!opts.alive) {
          ctx.fillStyle = 'rgba(12, 12, 10, 0.6)';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (xrayRef.current && opts.alive) {
        drawXRayTankOverlay(ctx, tid, opts.hullAngle, opts.turretAngle, opts.crew, opts.modules, opts.ammoRacks || [], opts.turretBlown);
      }

      if (opts.label) {
        ctx.font = '600 11px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillText(opts.label, 1, -(vSpec.obbHalfWidth + 14));
        ctx.fillStyle = opts.labelColor || '#ECE8DC';
        ctx.fillText(opts.label, 0, -(vSpec.obbHalfWidth + 15));
      }
      ctx.restore();
    };

    let lastTime = performance.now();
    let lastNetSend = 0;

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const canvas = canvasRef.current;
      if (!canvas) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const parentW = canvas.clientWidth || window.innerWidth;
      const parentH = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== parentW || canvas.height !== parentH) {
        canvas.width = parentW;
        canvas.height = parentH;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;

      myTank.reloadTimer = Math.max(0, myTank.reloadTimer - dt);
      myTank.recoil = Math.max(0, myTank.recoil - 28 * dt);
      screenShake = Math.max(0, screenShake - 18 * dt);

      // Local Training Ground player status ticks (fire, repair, fpe, replenish)
      if (mode === 'training') {
        myTank.fpeTimer = Math.max(0, myTank.fpeTimer - dt);
        setFpeLeft(myTank.fpeTimer);

        if (!myTank.alive) {
          myTank.respawnTimer -= dt;
          setSelfRespawn(myTank.respawnTimer);
          if (myTank.respawnTimer <= 0) resetTrainingAll();
        } else {
          const fireOut = applyFireTick(myTank, dt);
          if (fireOut.ammoDetonated) {
            spawnExplosion(myTank.x, myTank.y, true);
            spawnFirePillar(myTank.x, myTank.y);
            spawnFlyingTurret(myTank.x, myTank.y, playerCamo, playerTurretLevel, playerTankId);
            tankAudio.playAmmoRackExplosion();
            myTank.respawnTimer = 4.5;
            setSelfAlive(false);
            pushFeed('Пожар вызвал ДЕТОНАЦИЮ БК вашей машины!');
          } else if (fireOut.crewKO) {
            spawnExplosion(myTank.x, myTank.y, true);
            tankAudio.playPenetration();
            myTank.respawnTimer = 4.5;
            setSelfAlive(false);
            pushFeed('Экипаж погиб от пожара!');
          }

          if (myTank.repairTimer > 0) {
            myTank.repairTimer = Math.max(0, myTank.repairTimer - dt);
            setRepairLeft(myTank.repairTimer);
            if (myTank.repairTimer === 0) {
              myTank.modules.track_l = Math.max(myTank.modules.track_l, 85);
              myTank.modules.track_r = Math.max(myTank.modules.track_r, 85);
              myTank.modules.turret_drive = Math.max(myTank.modules.turret_drive, 85);
              myTank.modules.breech = Math.max(myTank.modules.breech, 80);
              myTank.modules.barrel = Math.max(myTank.modules.barrel, 80);
              myTank.modules.transmission = Math.max(myTank.modules.transmission, 80);
              myTank.modules.engine = Math.max(myTank.modules.engine, 75);
            }
          }

          if (myTank.replenishTimer > 0) {
            myTank.replenishTimer = Math.max(0, myTank.replenishTimer - dt);
            setReplenishLeft(myTank.replenishTimer);
            if (myTank.replenishTimer === 0) {
              if (myTank.crew.driver <= 0) myTank.crew.driver = 100;
              else if (myTank.crew.gunner <= 0) myTank.crew.gunner = 100;
              else if (myTank.crew.commander_loader <= 0) myTank.crew.commander_loader = 100;
              myTank.crewReplenished = true;
              setCrewReplenished(true);
              pushFeed('Новый член экипажа занял место (+1)');
            }
          }

          setSelfCrew({ ...myTank.crew });
          setSelfModules({ ...myTank.modules });
          setAliveCrew(countAliveCrew(myTank.crew));
          setSelfOnFire(myTank.onFire);
        }
      }

      // Check replenishment zone presence
      setInReplenishZone(Math.hypot(myTank.x - replenishZone.x, myTank.y - replenishZone.y) <= replenishZone.r);

      // Fire visual effects for burning tanks
      if (myTank.alive && myTank.onFire) spawnFireSmoke(myTank.x, myTank.y, myTank.hullAngle);
      if (mode === 'multiplayer') {
        for (const t of netTanks) {
          if (t.alive && t.onFire && t.id !== selfId) spawnFireSmoke(t.x, t.y, t.hullAngle);
        }
      }

      // Unified mobility & turret-jam rules for player
      if (myTank.alive) {
        const disabled =
          myTank.fpeTimer > 0 ||
          myTank.repairTimer > 0 ||
          myTank.replenishTimer > 0 ||
          isTankMobilityDisabled(myTank.modules, myTank.crew);
        const speedMult = myTank.modules.engine <= 69 || myTank.modules.transmission <= 69 ? 0.52 : 1.0;
        const maxFwd = (playerEngineLevel === 2 ? playerSpec.worldSpeedFwd.top : playerSpec.worldSpeedFwd.stock) * speedMult;
        const maxRev = playerSpec.worldSpeedRev * speedMult;
        const turnRate = playerChassisLevel === 2 ? playerSpec.turnRate.top : playerSpec.turnRate.stock;
        const throttle =
          (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
          (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        const steer =
          (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
          (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);

        if (disabled) {
          myTank.speed = 0;
        } else {
          myTank.hullAngle = normalizeAngle(myTank.hullAngle + steer * turnRate * dt);
          const targetSpd = throttle >= 0 ? throttle * maxFwd : throttle * maxRev;
          myTank.speed += (targetSpd - myTank.speed) * Math.min(1, playerSpec.accelRate * dt);
        }

        myTank.x = Math.max(52, Math.min(worldW - 52, myTank.x + Math.cos(myTank.hullAngle) * myTank.speed * dt));
        myTank.y = Math.max(52, Math.min(worldH - 52, myTank.y + Math.sin(myTank.hullAngle) * myTank.speed * dt));

        // Integrate push drift velocity & off-center angular torque on player hull
        const myBody: MassPhysicsBody = {
          x: myTank.x,
          y: myTank.y,
          hullAngle: myTank.hullAngle,
          halfL: myTank.halfL,
          halfW: myTank.halfW,
          mass: myTank.mass,
          speed: myTank.speed,
          vx: myTank.vx,
          vy: myTank.vy,
          angVel: myTank.angVel,
          isWreck: false,
          isImmobilized: disabled,
        };
        integrateBodyDrift(myBody, dt, worldW, worldH);
        myTank.x = myBody.x;
        myTank.y = myBody.y;
        myTank.hullAngle = myBody.hullAngle;
        myTank.vx = myBody.vx;
        myTank.vy = myBody.vy;
        myTank.angVel = myBody.angVel;

        // In multiplayer mode, predict player collisions against remote authoritative tanks & wrecks.
        // In training mode, the unified resolveTankCollisions() below handles ALL live tanks (player + bots) & wrecks identically!
        if (mode === 'multiplayer') {
          for (const other of netTanks) {
            if (other.id === selfId || !other.alive) continue;
            const oSpec = getVehicleSpec(other.tankId);
            const oHalfL = other.halfL ?? oSpec.obbHalfLength;
            const oHalfW = other.halfW ?? oSpec.obbHalfWidth;
            if (Math.hypot(myTank.x - other.x, myTank.y - other.y) > myTank.halfL + oHalfL + 24) continue;
            const otherBody: MassPhysicsBody = {
              x: other.x, y: other.y, hullAngle: other.hullAngle, halfL: oHalfL, halfW: oHalfW,
              mass: other.mass ?? oSpec.mass, speed: other.speed ?? 0, vx: 0, vy: 0, angVel: 0, isWreck: false,
            };
            const aBody: MassPhysicsBody = {
              x: myTank.x, y: myTank.y, hullAngle: myTank.hullAngle, halfL: myTank.halfL, halfW: myTank.halfW,
              mass: myTank.mass, speed: myTank.speed, vx: myTank.vx, vy: myTank.vy, angVel: myTank.angVel, isWreck: false,
            };
            const res = resolveMassOBBCollision(aBody, otherBody, { moveB: false });
            if (res.collided) {
              myTank.x = Math.max(52, Math.min(worldW - 52, aBody.x));
              myTank.y = Math.max(52, Math.min(worldH - 52, aBody.y));
              myTank.speed = aBody.speed; myTank.vx = aBody.vx; myTank.vy = aBody.vy; myTank.angVel = aBody.angVel;
            }
          }
          for (const w of wrecks) {
            const wSpec = getVehicleSpec(w.tankId);
            const wHalfL = w.halfL ?? wSpec.obbHalfLength;
            const wHalfW = w.halfW ?? wSpec.obbHalfWidth;
            if (Math.hypot(myTank.x - w.x, myTank.y - w.y) > myTank.halfL + wHalfL + 24) continue;
            const wBody: MassPhysicsBody = {
              x: w.x, y: w.y, hullAngle: w.hullAngle, halfL: wHalfL, halfW: wHalfW,
              mass: w.mass ?? wSpec.mass, speed: 0, vx: 0, vy: 0, angVel: 0, isWreck: true,
            };
            const aBody: MassPhysicsBody = {
              x: myTank.x, y: myTank.y, hullAngle: myTank.hullAngle, halfL: myTank.halfL, halfW: myTank.halfW,
              mass: myTank.mass, speed: myTank.speed, vx: myTank.vx, vy: myTank.vy, angVel: myTank.angVel, isWreck: false,
            };
            const res = resolveMassOBBCollision(aBody, wBody, { moveB: false });
            if (res.collided) {
              myTank.x = Math.max(52, Math.min(worldW - 52, aBody.x));
              myTank.y = Math.max(52, Math.min(worldH - 52, aBody.y));
              myTank.speed = aBody.speed; myTank.vx = aBody.vx; myTank.vy = aBody.vy; myTank.angVel = aBody.angVel;
            }
          }
        }

        if (Math.abs(myTank.speed) > 25 && Math.random() < 0.35) {
          particles.push({
            x: myTank.x - Math.cos(myTank.hullAngle) * 28 + (Math.random() - 0.5) * 22,
            y: myTank.y - Math.sin(myTank.hullAngle) * 28 + (Math.random() - 0.5) * 22,
            vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14,
            life: 0.45, maxLife: 0.45, size: 3.5, color: '#6C6653',
          });
        }

        // Turret rotation completely jams when turret_drive <= 34 or gunner KO'd!
        if (!isTankTurretJammed(myTank.modules, myTank.crew)) {
          const aimWorldX = cameraX - canvas.width / 2 + mouse.sx;
          const aimWorldY = cameraY - canvas.height / 2 + mouse.sy;
          const twx = myTank.x + Math.cos(myTank.hullAngle) * myTank.turretOffsetX;
          const twy = myTank.y + Math.sin(myTank.hullAngle) * myTank.turretOffsetX;
          const desiredTurret = Math.atan2(aimWorldY - twy, aimWorldX - twx);
          const tDiff = normalizeAngle(desiredTurret - myTank.turretAngle);
          myTank.turretAngle = normalizeAngle(myTank.turretAngle + Math.max(-3.1 * dt, Math.min(3.1 * dt, tDiff)));
        }

        if (mouse.down && myTank.reloadTimer <= 0) tryFire();
      }

      if (mode === 'multiplayer' && socket?.connected && now - lastNetSend > 50) {
        lastNetSend = now;
        socket.emit('player:state', {
          x: myTank.x, y: myTank.y,
          hullAngle: myTank.hullAngle,
          turretAngle: myTank.turretAngle,
          speed: myTank.speed,
        });
      }

      // Training targets & AGGRESSIVE FIRING-POINT BOT update (unified fire/jam/damage rules!)
      if (mode === 'training') {
        for (const tgt of trainingTargets) {
          if (!tgt.alive) {
            tgt.respawnTimer -= dt;
            if (tgt.respawnTimer <= 0) {
              if (tgt.isPatrolBot) {
                // Respawn patrol bot in a new random safe free point avoiding players, bots & wrecks
                const occupied = [
                  ...(myTank.alive ? [{ x: myTank.x, y: myTank.y }] : []),
                  ...trainingTargets.filter((o) => o.alive && o.id !== tgt.id).map((o) => ({ x: o.x, y: o.y })),
                  ...wrecks.map((w) => ({ x: w.x, y: w.y })),
                ];
                const spot = findSafeTrainingSpawnPoint(145, occupied, worldW, worldH);
                tgt.x = spot.x;
                tgt.y = spot.y;
                tgt.patrolBaseX = spot.x;
                tgt.patrolBaseY = spot.y;
                tgt.lastPosX = spot.x;
                tgt.lastPosY = spot.y;
                tgt.patrolPhase = Math.random() * Math.PI * 2;
                tgt.hullAngle = tgt.patrolPhase;
                tgt.turretAngle = tgt.patrolPhase;
                tgt.aiReverseTimer = 0;
                tgt.aiStuckTimer = 0;
              }
              tgt.speed = 0;
              tgt.vx = 0;
              tgt.vy = 0;
              tgt.angVel = 0;
              tgt.alive = true;
              tgt.turretBlown = false;
              tgt.onFire = false;
              tgt.crew = freshCrew();
              tgt.modules = freshModules();
              tgt.ammoRacks = createTargetAmmoRacks(tgt.isFiringPoint ? 42 : 36);
              tgt.reloadTimer = 2.8;
            }
            continue;
          }

          if (tgt.onFire) {
            spawnFireSmoke(tgt.x, tgt.y, tgt.hullAngle);
            // Bots NEVER extinguish fires!
            const fRes = applyFireTick(tgt, dt);
            if (fRes.ammoDetonated) {
              const tSpec = getVehicleSpec(tgt.tankId);
              tgt.respawnTimer = 4.5;
              spawnExplosion(tgt.x, tgt.y, true);
              spawnFirePillar(tgt.x, tgt.y);
              spawnFlyingTurret(tgt.x, tgt.y, tgt.camo, tgt.turretLevel, tgt.tankId || 't26');
              tankAudio.playAmmoRackExplosion();
              statsRef.current.kills++;
              setStats({ ...statsRef.current });
              pushFeed(`Пожар → ДЕТОНАЦИЯ БК: ${tgt.nickname}`);
              wrecks.push({ id: `tr_w_${Date.now()}`, tankId: tgt.tankId || 't26', x: tgt.x, y: tgt.y, hullAngle: tgt.hullAngle, turretAngle: tgt.turretAngle, turretBlown: true, camo: tgt.camo, turretLevel: tgt.turretLevel, mass: tgt.mass ?? tSpec.mass, halfL: tSpec.obbHalfLength, halfW: tSpec.obbHalfWidth, vx: 0, vy: 0, angVel: 0 });
              continue;
            } else if (fRes.crewKO) {
              tgt.respawnTimer = 4.5;
              spawnExplosion(tgt.x, tgt.y, true);
              tankAudio.playPenetration();
              statsRef.current.kills++;
              setStats({ ...statsRef.current });
              pushFeed(`Пожар вывел экипаж: ${tgt.nickname}`);
              continue;
            }
          }

          if (tgt.isPatrolBot) {
            if (isTankMobilityDisabled(tgt.modules, tgt.crew)) {
              tgt.speed = 0;
            } else {
              const botSpec = getVehicleSpec(tgt.tankId);
              const turnSpeed = 1.45;
              const baseMax = tgt.modules.engine <= 69 || tgt.modules.transmission <= 69 ? 46 : 78;
              const pad = 6;
              const frontX = tgt.x + Math.cos(tgt.hullAngle) * (botSpec.obbHalfLength - 2);
              const frontY = tgt.y + Math.sin(tgt.hullAngle) * (botSpec.obbHalfLength - 2);

              const castRay = (offset: number, maxLen: number): number => {
                const a = tgt.hullAngle + offset;
                const ex = frontX + Math.cos(a) * maxLen;
                const ey = frontY + Math.sin(a) * maxLen;
                let best = maxLen;
                if (myTank.alive && Math.hypot(myTank.x - tgt.x, myTank.y - tgt.y) < maxLen + botSpec.obbHalfLength + myTank.halfL + 20) {
                  const h = segmentIntersectsOBB(frontX, frontY, ex, ey, {
                    x: myTank.x, y: myTank.y, angle: myTank.hullAngle,
                    halfL: myTank.halfL + pad, halfW: myTank.halfW + pad,
                  });
                  if (h) best = Math.min(best, h.t * maxLen);
                }
                for (const o of trainingTargets) {
                  if (!o.alive || o.id === tgt.id) continue;
                  const oSpec = getVehicleSpec(o.tankId);
                  if (Math.hypot(o.x - tgt.x, o.y - tgt.y) > maxLen + botSpec.obbHalfLength + oSpec.obbHalfLength + 20) continue;
                  const h = segmentIntersectsOBB(frontX, frontY, ex, ey, {
                    x: o.x, y: o.y, angle: o.hullAngle,
                    halfL: oSpec.obbHalfLength + pad, halfW: oSpec.obbHalfWidth + pad,
                  });
                  if (h) best = Math.min(best, h.t * maxLen);
                }
                for (const w of wrecks) {
                  const wSpec = getVehicleSpec(w.tankId);
                  const wHalfL = w.halfL ?? wSpec.obbHalfLength;
                  const wHalfW = w.halfW ?? wSpec.obbHalfWidth;
                  if (Math.hypot(w.x - tgt.x, w.y - tgt.y) > maxLen + botSpec.obbHalfLength + wHalfL + 20) continue;
                  const h = segmentIntersectsOBB(frontX, frontY, ex, ey, {
                    x: w.x, y: w.y, angle: w.hullAngle,
                    halfL: wHalfL + pad, halfW: wHalfW + pad,
                  });
                  if (h) best = Math.min(best, h.t * maxLen);
                }
                return best;
              };

              const cDist = castRay(0, 150);
              const lDist = castRay(-0.45, 120);
              const rDist = castRay(0.45, 120);
              const blocked = cDist < 145 || lDist < 112 || rDist < 112;

              if ((tgt.aiReverseTimer ?? 0) > 0) {
                tgt.aiReverseTimer = Math.max(0, (tgt.aiReverseTimer ?? 0) - dt);
                tgt.hullAngle = normalizeAngle(tgt.hullAngle + (tgt.aiReverseDir ?? 1) * turnSpeed * 0.9 * dt);
                tgt.speed = -baseMax * 0.55;
              } else {
                // Orbit smoothly in a circle around (patrolBaseX, patrolBaseY)
                const radius = tgt.patrolRadius ?? 135;
                tgt.patrolPhase = (tgt.patrolPhase + dt * 0.55) % (Math.PI * 2);
                const wpX = Math.max(150, Math.min(worldW - 150, tgt.patrolBaseX + Math.cos(tgt.patrolPhase) * radius));
                const wpY = Math.max(150, Math.min(worldH - 150, tgt.patrolBaseY + Math.sin(tgt.patrolPhase) * radius));
                let diff = normalizeAngle(Math.atan2(wpY - tgt.y, wpX - tgt.x) - tgt.hullAngle);
                let slow = 1.0;

                if (blocked) {
                  const steerDir = lDist < rDist ? 1 : -1;
                  const urgency = Math.max(0.35, 1 - Math.min(cDist, lDist, rDist) / 150);
                  diff = steerDir * Math.max(0.75, urgency * 1.45);
                  slow = Math.max(0.32, Math.min(1, cDist / 125));
                }

                tgt.hullAngle = normalizeAngle(tgt.hullAngle + Math.max(-turnSpeed * dt, Math.min(turnSpeed * dt, diff)));
                tgt.speed = baseMax * slow * (Math.abs(diff) < 0.75 ? 1 : 0.45);
              }

              tgt.x = Math.max(46, Math.min(worldW - 46, tgt.x + Math.cos(tgt.hullAngle) * (tgt.speed ?? 0) * dt));
              tgt.y = Math.max(46, Math.min(worldH - 46, tgt.y + Math.sin(tgt.hullAngle) * (tgt.speed ?? 0) * dt));

              if ((tgt.aiReverseTimer ?? 0) <= 0) {
                const moved = Math.hypot(tgt.x - (tgt.lastPosX ?? tgt.x), tgt.y - (tgt.lastPosY ?? tgt.y));
                tgt.lastPosX = tgt.x;
                tgt.lastPosY = tgt.y;
                if (Math.abs(tgt.speed ?? 0) > 12 && moved < 14 * dt) {
                  tgt.aiStuckTimer = (tgt.aiStuckTimer ?? 0) + dt;
                  if (tgt.aiStuckTimer > 0.7) {
                    tgt.aiReverseTimer = 1.05;
                    tgt.aiReverseDir = lDist > rDist ? -1 : 1;
                    tgt.aiStuckTimer = 0;
                  }
                } else {
                  tgt.aiStuckTimer = Math.max(0, (tgt.aiStuckTimer ?? 0) - dt * 1.5);
                }
              }
            }
          } else if (tgt.isMoving && !isTankMobilityDisabled(tgt.modules, tgt.crew)) {
            tgt.patrolPhase += dt * 0.55;
            const prevY = tgt.y;
            tgt.y = tgt.patrolBaseY + Math.sin(tgt.patrolPhase) * tgt.patrolAmp;
            tgt.hullAngle = tgt.y >= prevY ? Math.PI / 2 : -Math.PI / 2;
          }

          // Aggressive Firing-Point Bot: strict Line-of-Sight raycast against wrecks AND all other target tanks!
          if (tgt.isFiringPoint && myTank.alive) {
            tgt.reloadTimer = Math.max(0, tgt.reloadTimer - dt);
            if (!isTankTurretJammed(tgt.modules, tgt.crew)) {
              let hasClearLoS = true;
              for (const w of wrecks) {
                const wSpec = getVehicleSpec(w.tankId);
                if (segmentIntersectsOBB(tgt.x, tgt.y, myTank.x, myTank.y, {
                  x: w.x, y: w.y, angle: w.hullAngle, halfL: w.halfL ?? wSpec.obbHalfLength, halfW: w.halfW ?? wSpec.obbHalfWidth,
                })) {
                  hasClearLoS = false;
                  break;
                }
              }
              if (hasClearLoS) {
                for (const other of trainingTargets) {
                  if (!other.alive || other.id === tgt.id) continue;
                  const oSpec = getVehicleSpec(other.tankId);
                  if (segmentIntersectsOBB(tgt.x, tgt.y, myTank.x, myTank.y, {
                    x: other.x, y: other.y, angle: other.hullAngle, halfL: oSpec.obbHalfLength + 2, halfW: oSpec.obbHalfWidth + 2,
                  })) {
                    hasClearLoS = false;
                    break;
                  }
                }
              }

              if (hasClearLoS) {
                const aim = Math.atan2(myTank.y - tgt.y, myTank.x - tgt.x);
                const tDiff = normalizeAngle(aim - tgt.turretAngle);
                tgt.turretAngle = normalizeAngle(tgt.turretAngle + Math.max(-1.4 * dt, Math.min(1.4 * dt, tDiff)));

                if (Math.abs(tDiff) < 0.1 && tgt.reloadTimer <= 0 && tgt.modules.breech > 0 && tgt.modules.barrel > 0) {
                  const cycle: ShellType[] = ['br240', 'of240', 'br240p'];
                  const sType = cycle[tgt.shellCycleIdx % cycle.length];
                  tgt.shellCycleIdx++;
                  tgt.reloadTimer = tgt.crew.commander_loader > 0 ? 4.6 : 6.2;
                  consumeShellFromRacks(tgt.ammoRacks);
                  const spd = SHELL_SPECS[sType].speed;
                  const sx = tgt.x + Math.cos(tgt.turretAngle) * 18;
                  const sy = tgt.y + Math.sin(tgt.turretAngle) * 18;
                  const fx = tgt.x + Math.cos(tgt.turretAngle) * 34;
                  const fy = tgt.y + Math.sin(tgt.turretAngle) * 34;
                  projectiles.push({
                    id: `bot_p_${Date.now()}_${Math.random()}`,
                    ownerId: tgt.id,
                    shellType: sType,
                    x: sx, y: sy,
                    vx: Math.cos(tgt.turretAngle) * spd,
                    vy: Math.sin(tgt.turretAngle) * spd,
                    life: 2.2,
                    ricochets: 0,
                  });
                  spawnSparks(fx, fy, '#FDE68A', 6, 0.55);
                  tankAudio.playCannonFire(sType === 'of240');
                }
              }
            }
          }

          // Integrate push/torque drift on training targets
          if ((tgt.vx ?? 0) !== 0 || (tgt.vy ?? 0) !== 0 || (tgt.angVel ?? 0) !== 0) {
            const tSpec = getVehicleSpec(tgt.tankId);
            const tb: MassPhysicsBody = {
              x: tgt.x, y: tgt.y, hullAngle: tgt.hullAngle,
              halfL: tSpec.obbHalfLength, halfW: tSpec.obbHalfWidth,
              mass: tgt.mass ?? tSpec.mass, speed: tgt.speed ?? 0,
              vx: tgt.vx ?? 0, vy: tgt.vy ?? 0, angVel: tgt.angVel ?? 0, isWreck: false,
            };
            integrateBodyDrift(tb, dt, worldW, worldH);
            tgt.x = tb.x; tgt.y = tb.y; tgt.hullAngle = tb.hullAngle;
            tgt.vx = tb.vx; tgt.vy = tb.vy; tgt.angVel = tb.angVel;
          }
        }

        // Integrate locked-track friction drift & wreck-vs-wreck OBB push in training mode
        for (const w of wrecks) {
          if ((w.vx ?? 0) !== 0 || (w.vy ?? 0) !== 0 || (w.angVel ?? 0) !== 0) {
            const wSpec = getVehicleSpec(w.tankId);
            const prevA = w.hullAngle;
            const wb: MassPhysicsBody = {
              x: w.x, y: w.y, hullAngle: w.hullAngle,
              halfL: w.halfL ?? wSpec.obbHalfLength, halfW: w.halfW ?? wSpec.obbHalfWidth,
              mass: w.mass ?? wSpec.mass, speed: 0,
              vx: w.vx ?? 0, vy: w.vy ?? 0, angVel: w.angVel ?? 0, isWreck: true,
            };
            integrateBodyDrift(wb, dt, worldW, worldH);
            w.x = wb.x; w.y = wb.y; w.hullAngle = wb.hullAngle;
            w.vx = wb.vx; w.vy = wb.vy; w.angVel = wb.angVel;
            if (!w.turretBlown && w.hullAngle !== prevA) {
              w.turretAngle = normalizeAngle(w.turretAngle + normalizeAngle(w.hullAngle - prevA));
            }
          }
        }
        // UNIFIED resolveTankCollisions() for Training Ground:
        // Player, ALL bots/targets, and ALL wrecks follow the EXACT SAME mass/friction/torque physics!
        interface UnifiedRef {
          body: MassPhysicsBody;
          apply: () => void;
          onBlockedBot?: () => void;
        }
        const liveRefs: UnifiedRef[] = [];
        if (myTank.alive) {
          const b: MassPhysicsBody = {
            x: myTank.x, y: myTank.y, hullAngle: myTank.hullAngle, halfL: myTank.halfL, halfW: myTank.halfW,
            mass: myTank.mass, speed: myTank.speed, vx: myTank.vx, vy: myTank.vy, angVel: myTank.angVel, isWreck: false,
          };
          liveRefs.push({
            body: b,
            apply: () => {
              myTank.x = Math.max(52, Math.min(worldW - 52, b.x));
              myTank.y = Math.max(52, Math.min(worldH - 52, b.y));
              myTank.speed = b.speed; myTank.vx = b.vx; myTank.vy = b.vy; myTank.angVel = b.angVel;
            },
          });
        }
        for (const tgt of trainingTargets) {
          if (!tgt.alive) continue;
          const tSpec = getVehicleSpec(tgt.tankId);
          const b: MassPhysicsBody = {
            x: tgt.x, y: tgt.y, hullAngle: tgt.hullAngle, halfL: tSpec.obbHalfLength, halfW: tSpec.obbHalfWidth,
            mass: tgt.mass ?? tSpec.mass, speed: tgt.speed ?? 0, vx: tgt.vx ?? 0, vy: tgt.vy ?? 0, angVel: tgt.angVel ?? 0, isWreck: false,
          };
          liveRefs.push({
            body: b,
            apply: () => {
              tgt.x = Math.max(52, Math.min(worldW - 52, b.x));
              tgt.y = Math.max(52, Math.min(worldH - 52, b.y));
              tgt.speed = b.speed; tgt.vx = b.vx; tgt.vy = b.vy; tgt.angVel = b.angVel;
            },
            onBlockedBot: tgt.isPatrolBot
              ? () => {
                  if ((tgt.aiReverseTimer ?? 0) <= 0.1) {
                    tgt.aiReverseTimer = 1.05;
                    tgt.aiReverseDir = (tgt.aiReverseDir ?? 1) * -1;
                    tgt.aiStuckTimer = 0;
                  }
                }
              : undefined,
          });
        }

        // Live <-> Live (Player<->Bot, Bot<->Bot)
        for (let i = 0; i < liveRefs.length; i++) {
          for (let j = i + 1; j < liveRefs.length; j++) {
            const a = liveRefs[i];
            const b = liveRefs[j];
            if (Math.hypot(a.body.x - b.body.x, a.body.y - b.body.y) > a.body.halfL + b.body.halfL + 24) continue;
            const r = resolveMassOBBCollision(a.body, b.body, { moveB: true });
            if (r.collided) {
              a.apply();
              b.apply();
              if (r.aBlockedByHeavier && a.onBlockedBot) a.onBlockedBot();
              if (r.bBlockedByHeavier && b.onBlockedBot) b.onBlockedBot();
            }
          }
        }

        // Live <-> Wreck (identical mass/friction/torque laws for players AND bots!)
        for (const tRef of liveRefs) {
          for (const w of wrecks) {
            const wSpec = getVehicleSpec(w.tankId);
            const wHalfL = w.halfL ?? wSpec.obbHalfLength;
            const wHalfW = w.halfW ?? wSpec.obbHalfWidth;
            if (Math.hypot(tRef.body.x - w.x, tRef.body.y - w.y) > tRef.body.halfL + wHalfL + 24) continue;
            const prevA = w.hullAngle;
            const wb: MassPhysicsBody = {
              x: w.x, y: w.y, hullAngle: w.hullAngle, halfL: wHalfL, halfW: wHalfW,
              mass: w.mass ?? wSpec.mass, speed: 0, vx: w.vx ?? 0, vy: w.vy ?? 0, angVel: w.angVel ?? 0, isWreck: true,
            };
            const r = resolveMassOBBCollision(tRef.body, wb, { moveB: true });
            if (r.collided) {
              tRef.apply();
              w.x = Math.max(52, Math.min(worldW - 52, wb.x));
              w.y = Math.max(52, Math.min(worldH - 52, wb.y));
              w.vx = wb.vx; w.vy = wb.vy; w.angVel = wb.angVel;
              if (!w.turretBlown && w.hullAngle !== prevA) {
                w.turretAngle = normalizeAngle(w.turretAngle + normalizeAngle(w.hullAngle - prevA));
              }
              if (r.aBlockedByHeavier && tRef.onBlockedBot) tRef.onBlockedBot();
            }
          }
        }

        // Wreck <-> Wreck
        for (let i = 0; i < wrecks.length; i++) {
          for (let j = i + 1; j < wrecks.length; j++) {
            const a = wrecks[i];
            const b = wrecks[j];
            const aSpec = getVehicleSpec(a.tankId);
            const bSpec = getVehicleSpec(b.tankId);
            const aHalfL = a.halfL ?? aSpec.obbHalfLength;
            const bHalfL = b.halfL ?? bSpec.obbHalfLength;
            if (Math.hypot(a.x - b.x, a.y - b.y) > aHalfL + bHalfL + 24) continue;
            const ba: MassPhysicsBody = {
              x: a.x, y: a.y, hullAngle: a.hullAngle, halfL: aHalfL, halfW: a.halfW ?? aSpec.obbHalfWidth,
              mass: a.mass ?? aSpec.mass, speed: 0, vx: a.vx ?? 0, vy: a.vy ?? 0, angVel: a.angVel ?? 0, isWreck: true,
            };
            const bb: MassPhysicsBody = {
              x: b.x, y: b.y, hullAngle: b.hullAngle, halfL: bHalfL, halfW: b.halfW ?? bSpec.obbHalfWidth,
              mass: b.mass ?? bSpec.mass, speed: 0, vx: b.vx ?? 0, vy: b.vy ?? 0, angVel: b.angVel ?? 0, isWreck: true,
            };
            const r = resolveMassOBBCollision(ba, bb, { moveB: true });
            if (r.collided) {
              a.x = Math.max(52, Math.min(worldW - 52, ba.x)); a.y = Math.max(52, Math.min(worldH - 52, ba.y));
              a.vx = ba.vx; a.vy = ba.vy; a.angVel = ba.angVel;
              b.x = Math.max(52, Math.min(worldW - 52, bb.x)); b.y = Math.max(52, Math.min(worldH - 52, bb.y));
              b.vx = bb.vx; b.vy = bb.vy; b.angVel = bb.angVel;
            }
          }
        }
      }

      // Projectiles update
      for (let i = projectiles.length - 1; i >= 0; i--) {
        const p = projectiles[i];
        const prevX = p.x;
        const prevY = p.y;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
        if (p.life <= 0 || p.x < 0 || p.x > worldW || p.y < 0 || p.y > worldH) {
          projectiles.splice(i, 1);
          continue;
        }

        if (mode === 'training') {
          const angle = Math.atan2(p.vy, p.vx);
          // Unified closest-OBB continuous raycast across ALL wrecks, ALL targets, and player — ZERO pass-through!
          let bestT = Infinity;
          let hitKind: 'none' | 'wreck' | 'player' | 'target' = 'none';
          let hitTarget: LocalTargetTank | null = null;
          let hitX = p.x;
          let hitY = p.y;
          let hitNx = 0;
          let hitNy = 0;

          for (const w of wrecks) {
            const wSpec = getVehicleSpec(w.tankId);
            const wh = segmentIntersectsOBB(prevX, prevY, p.x, p.y, {
              x: w.x, y: w.y, angle: w.hullAngle, halfL: w.halfL ?? wSpec.obbHalfLength, halfW: w.halfW ?? wSpec.obbHalfWidth,
            });
            if (wh && wh.t < bestT) {
              bestT = wh.t;
              hitKind = 'wreck';
              hitTarget = null;
              hitX = wh.x; hitY = wh.y; hitNx = wh.nx; hitNy = wh.ny;
            }
          }

          if (myTank.alive && p.ownerId !== selfId && p.lastRicochetId !== selfId) {
            const ph = segmentIntersectsOBB(prevX, prevY, p.x, p.y, {
              x: myTank.x, y: myTank.y, angle: myTank.hullAngle, halfL: myTank.halfL, halfW: myTank.halfW,
            });
            if (ph && ph.t < bestT) {
              bestT = ph.t;
              hitKind = 'player';
              hitTarget = null;
              hitX = ph.x; hitY = ph.y; hitNx = ph.nx; hitNy = ph.ny;
            }
          }

          for (const tgt of trainingTargets) {
            if (!tgt.alive) continue;
            if (tgt.id === p.ownerId && (p.ricochets || 0) === 0) continue;
            if (tgt.id === p.lastRicochetId) continue;
            const tSpec = getVehicleSpec(tgt.tankId);
            const th = segmentIntersectsOBB(prevX, prevY, p.x, p.y, {
              x: tgt.x, y: tgt.y, angle: tgt.hullAngle, halfL: tSpec.obbHalfLength, halfW: tSpec.obbHalfWidth,
            });
            if (th && th.t < bestT) {
              bestT = th.t;
              hitKind = 'target';
              hitTarget = tgt;
              hitX = th.x; hitY = th.y; hitNx = th.nx; hitNy = th.ny;
            }
          }

          const reflectOnRicochet = (entityId: string) => {
            if ((p.ricochets || 0) >= 1) {
              projectiles.splice(i, 1);
              return;
            }
            const nLen = Math.hypot(hitNx, hitNy) || 1;
            const nnx = hitNx / nLen;
            const nny = hitNy / nLen;
            const dotVN = p.vx * nnx + p.vy * nny;
            p.vx = (p.vx - 2 * dotVN * nnx) * 0.72;
            p.vy = (p.vy - 2 * dotVN * nny) * 0.72;
            p.x = hitX + nnx * 4;
            p.y = hitY + nny * 4;
            p.ricochets = (p.ricochets || 0) + 1;
            p.lastRicochetId = entityId;
            p.life = Math.min(p.life, 0.75);
          };

          if (hitKind === 'wreck') {
            spawnSparks(hitX, hitY, '#B8B0A0', 8, 0.7);
            projectiles.splice(i, 1);
            continue;
          }

          if (hitKind === 'player') {
            const attackerName =
              trainingTargets.find((t) => t.id === p.ownerId)?.nickname || '[ОГНЕВАЯ ТОЧКА / БОТ]';
            const report = evaluateLocalImpact(
              { ...myTank, tankId: playerTankId, nickname: profile.nickname, turretLevel: playerTurretLevel },
              hitX, hitY, hitNx, hitNy, angle, p.shellType, attackerName, false
            );
            setHitCam(report);
            if (report.outcome === 'ricochet') {
              if (report.moduleState) myTank.modules = report.moduleState;
              if (report.crewState) myTank.crew = report.crewState;
              spawnSparks(hitX, hitY, '#38BDF8', 12, 1.1);
              tankAudio.playRicochet();
              pushFeed('Рикошет от вашей брони!');
              reflectOnRicochet(selfId);
            } else if (report.outcome === 'ammo_rack') {
              myTank.alive = false;
              myTank.turretBlown = true;
              myTank.onFire = false;
              myTank.respawnTimer = 4.5;
              spawnExplosion(myTank.x, myTank.y, true);
              spawnFirePillar(myTank.x, myTank.y);
              spawnFlyingTurret(myTank.x, myTank.y, playerCamo, playerTurretLevel, playerTankId);
              tankAudio.playAmmoRackExplosion();
              setSelfAlive(false);
              pushFeed(`${attackerName} → ДЕТОНАЦИЯ ВАШЕГО БК!`);
              projectiles.splice(i, 1);
            } else if (report.outcome === 'crew_ko') {
              myTank.alive = false;
              myTank.onFire = false;
              myTank.respawnTimer = 4.5;
              spawnExplosion(myTank.x, myTank.y, true);
              tankAudio.playPenetration();
              setSelfAlive(false);
              pushFeed(`${attackerName} вывел ваш экипаж!`);
              projectiles.splice(i, 1);
            } else {
              if (report.moduleState) myTank.modules = report.moduleState;
              if (report.crewState) myTank.crew = report.crewState;
              if (report.fireStarted) {
                myTank.onFire = true;
                pushFeed('ВАС ПОДЖЕГЛИ! Нажмите [6] для тушения');
              }
              spawnExplosion(hitX, hitY, false);
              tankAudio.playPenetration();
              projectiles.splice(i, 1);
            }
            continue;
          }

          if (hitKind === 'target' && hitTarget) {
            if (p.ownerId === selfId) {
              const report = evaluateLocalImpact(hitTarget, hitX, hitY, hitNx, hitNy, angle, p.shellType, profile.nickname, true);
              setHitCam(report);
              if (report.outcome === 'ricochet') {
                spawnSparks(hitX, hitY, '#38BDF8', 12, 1.1);
                tankAudio.playRicochet();
                statsRef.current.ricochets++;
                reflectOnRicochet(hitTarget.id);
              } else if (report.outcome === 'ammo_rack') {
                spawnExplosion(hitTarget.x, hitTarget.y, true);
                spawnFirePillar(hitTarget.x, hitTarget.y);
                spawnFlyingTurret(hitTarget.x, hitTarget.y, hitTarget.camo, hitTarget.turretLevel, hitTarget.tankId || 't26');
                screenShake = Math.max(screenShake, 12);
                tankAudio.playAmmoRackExplosion();
                statsRef.current.hits++;
                statsRef.current.kills++;
                pushFeed(`ДЕТОНАЦИЯ БК: ${hitTarget.nickname}`);
                const hSpec = getVehicleSpec(hitTarget.tankId);
                wrecks.push({ id: `tr_wreck_${Date.now()}`, tankId: hitTarget.tankId || 't26', x: hitTarget.x, y: hitTarget.y, hullAngle: hitTarget.hullAngle, turretAngle: hitTarget.turretAngle, turretBlown: true, camo: hitTarget.camo, turretLevel: hitTarget.turretLevel, mass: hitTarget.mass ?? hSpec.mass, halfL: hSpec.obbHalfLength, halfW: hSpec.obbHalfWidth, vx: 0, vy: 0, angVel: 0 });
                if (wrecks.length > 8) wrecks.shift();
                projectiles.splice(i, 1);
              } else if (report.outcome === 'crew_ko') {
                spawnExplosion(hitTarget.x, hitTarget.y, true);
                screenShake = Math.max(screenShake, 7);
                tankAudio.playPenetration();
                statsRef.current.hits++;
                statsRef.current.kills++;
                pushFeed(`Экипаж выведен: ${hitTarget.nickname}`);
                projectiles.splice(i, 1);
              } else if (report.outcome === 'penetration' || report.outcome === 'he_blast') {
                spawnExplosion(hitX, hitY, false);
                tankAudio.playPenetration();
                statsRef.current.hits++;
                if (report.fireStarted) pushFeed(`ПОЖАР: ${hitTarget.nickname}`);
                projectiles.splice(i, 1);
              } else {
                spawnSparks(hitX, hitY, '#E2E8F0', 7, 0.7);
                projectiles.splice(i, 1);
              }
              setStats({ ...statsRef.current });
            } else {
              // Bot shot blocked by another target tank — never passes through!
              spawnSparks(hitX, hitY, '#B8B0A0', 9, 0.75);
              projectiles.splice(i, 1);
            }
            continue;
          }
        }
      }

      // Flying turrets
      for (let i = flyingTurrets.length - 1; i >= 0; i--) {
        const ft = flyingTurrets[i];
        ft.life -= dt;
        if (ft.life <= 0) { flyingTurrets.splice(i, 1); continue; }
        if (ft.z > 0 || ft.vz > 0) {
          ft.x += ft.vx * dt;
          ft.y += ft.vy * dt;
          ft.angle += ft.vAngle * dt;
          ft.vz -= 295 * dt;
          ft.z = Math.max(0, ft.z + ft.vz * dt);
          if (ft.z === 0) {
            ft.vx *= 0.22; ft.vy *= 0.22; ft.vAngle *= 0.2; ft.vz = 0;
            spawnSparks(ft.x, ft.y, '#78716C', 10, 0.5);
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life -= dt;
        if (pt.life <= 0) { particles.splice(i, 1); continue; }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
      }

      cameraX += (myTank.x - cameraX) * Math.min(1, 6.5 * dt);
      cameraY += (myTank.y - cameraY) * Math.min(1, 6.5 * dt);
      setReloadLeft(myTank.reloadTimer);
      setSpeedKmh(Math.round(Math.abs(myTank.speed) * 0.24));

      // --- RENDER SCENE ---
      const shakeX = (Math.random() - 0.5) * screenShake;
      const shakeY = (Math.random() - 0.5) * screenShake;
      ctx.fillStyle = mode === 'training' ? '#3A3E30' : '#353C2D';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(Math.round(canvas.width / 2 - cameraX + shakeX), Math.round(canvas.height / 2 - cameraY + shakeY));

      const tileSize = 128;
      const startX = Math.max(0, Math.floor((cameraX - canvas.width / 2) / tileSize) * tileSize);
      const endX = Math.min(worldW, cameraX + canvas.width / 2 + tileSize);
      const startY = Math.max(0, Math.floor((cameraY - canvas.height / 2) / tileSize) * tileSize);
      const endY = Math.min(worldH, cameraY + canvas.height / 2 + tileSize);

      for (let tx = startX; tx < endX; tx += tileSize) {
        for (let ty = startY; ty < endY; ty += tileSize) {
          const checker = (tx / tileSize + ty / tileSize) % 2 === 0;
          ctx.fillStyle = mode === 'training' ? (checker ? '#4A4E3B' : '#454937') : checker ? '#434C37' : '#3E4733';
          ctx.fillRect(tx, ty, tileSize, tileSize);
        }
      }

      // Replenishment Zone Circle
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
      ctx.fillStyle = 'rgba(74, 222, 128, 0.08)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(replenishZone.x, replenishZone.y, replenishZone.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(134, 239, 172, 0.85)';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ЗОНА ПОПОЛНЕНИЯ [=]', replenishZone.x, replenishZone.y - replenishZone.r - 8);
      ctx.restore();

      ctx.strokeStyle = '#D4882A';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, worldW, worldH);

      if (mode === 'training') {
        const originX = 420;
        for (const mk of [{ dx: 400, text: '100 м' }, { dx: 660, text: '200 м' }, { dx: 1080, text: '400 м' }]) {
          ctx.strokeStyle = 'rgba(236, 232, 220, 0.32)';
          ctx.setLineDash([8, 8]);
          ctx.beginPath();
          ctx.moveTo(originX + mk.dx, 140);
          ctx.lineTo(originX + mk.dx, worldH - 140);
          ctx.stroke();
          ctx.fillStyle = 'rgba(236, 232, 220, 0.72)';
          ctx.font = 'bold 14px Oswald, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(mk.text, originX + mk.dx, 128);
        }
        ctx.setLineDash([]);
      }

      for (const p of mapProps) {
        if (p.kind !== 'crater') continue;
        ctx.fillStyle = '#2B2820';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#534E3F';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      for (const w of wrecks) {
        drawTank(ctx, {
          tankId: w.tankId,
          x: w.x, y: w.y, hullAngle: w.hullAngle, turretAngle: w.turretAngle,
          camo: w.camo, turretLevel: w.turretLevel, alive: false, turretBlown: w.turretBlown, onFire: false,
          crew: { driver: 0, gunner: 0, commander_loader: 0 }, modules: freshModules(),
        });
      }

      if (mode === 'training') {
        for (const tgt of trainingTargets) {
          drawTank(ctx, {
            tankId: tgt.tankId,
            x: tgt.x, y: tgt.y, hullAngle: tgt.hullAngle, turretAngle: tgt.turretAngle,
            camo: tgt.camo, turretLevel: tgt.turretLevel, alive: tgt.alive, turretBlown: tgt.turretBlown, onFire: tgt.onFire,
            label: tgt.alive ? tgt.label : `Восстановление ${Math.ceil(tgt.respawnTimer)} с`,
            labelColor: !tgt.alive ? '#E59C3C' : tgt.isFiringPoint ? '#FCA5A5' : '#ECE8DC',
            crew: tgt.crew, modules: tgt.modules, ammoRacks: tgt.ammoRacks,
          });
        }
      }

      if (mode === 'multiplayer') {
        for (const t of netTanks) {
          if (t.id === selfId) continue;
          const isAlly = t.team === selfTeam;
          if (!isAlly && t.alive && t.inBush && !t.spotted) continue;
          drawTank(ctx, {
            tankId: t.tankId,
            x: t.x, y: t.y, hullAngle: t.hullAngle, turretAngle: t.turretAngle,
            camo: t.camo, turretLevel: t.turretLevel, alive: t.alive, turretBlown: t.turretBlown, onFire: t.onFire,
            alpha: t.inBush ? 0.72 : 1,
            label: t.alive ? t.nickname : `${t.nickname} (уничтожен)`,
            labelColor: isAlly ? '#86EFAC' : '#FCA5A5',
            crew: t.crew, modules: t.modules, ammoRacks: t.ammoRacks,
          });
        }
      }

      drawTank(ctx, {
        tankId: playerTankId,
        x: myTank.x, y: myTank.y, hullAngle: myTank.hullAngle, turretAngle: myTank.turretAngle,
        camo: playerCamo, turretLevel: playerTurretLevel,
        alive: myTank.alive, turretBlown: myTank.turretBlown, onFire: myTank.onFire, recoil: myTank.recoil,
        alpha: inBushNow ? 0.68 : 1, label: `${profile.nickname} [${playerSpec.name}]`, labelColor: '#FDE68A',
        crew: myTank.crew, modules: myTank.modules, ammoRacks: myTank.ammoRacks,
      });

      for (const ft of flyingTurrets) {
        const ftTid: TankId = ft.tankId === 'bt5' ? 'bt5' : 't26';
        const ftSpec = getVehicleSpec(ftTid);
        const sp = spriteMap.get(`${ftTid}_${ft.camo}_${ft.turretLevel}`) || spriteMap.get(`${ftTid}_4bo_1`) || spriteMap.get('t26_4bo_1');
        if (!sp) continue;
        const sc = ftSpec.spriteScale * (1 + ft.z * 0.008);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(ft.x + ft.z * 0.3, ft.y + ft.z * 0.35, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(ft.x, ft.y - ft.z * 0.45);
        ctx.rotate(ft.angle);
        ctx.drawImage(sp.turretCanvas, -sp.turretPivotX * sc, -sp.turretPivotY * sc, sp.turretCanvas.width * sc, sp.turretCanvas.height * sc);
        ctx.restore();
      }

      for (const p of mapProps) {
        if (p.kind !== 'bush') continue;
        ctx.save();
        ctx.globalAlpha = Math.hypot(myTank.x - p.x, myTank.y - p.y) < p.radius + 32 ? 0.45 : 0.88;
        ctx.fillStyle = '#2B3A21';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#384B2A';
        for (let k = 0; k < 5; k++) {
          const a = p.angle + (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(p.x + Math.cos(a) * p.radius * 0.42, p.y + Math.sin(a) * p.radius * 0.42, p.radius * 0.46, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      for (const p of projectiles) {
        const spec = SHELL_SPECS[p.shellType];
        const a = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = spec.color;
        ctx.lineWidth = p.shellType === 'of240' ? 3 : 2.2;
        ctx.beginPath();
        ctx.moveTo(p.x - Math.cos(a) * 18, p.y - Math.sin(a) * 18);
        ctx.lineTo(p.x + Math.cos(a) * 4, p.y + Math.sin(a) * 4);
        ctx.stroke();
      }

      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // Aim reticle
      ctx.save();
      ctx.translate(mouse.sx, mouse.sy);
      const ready = myTank.reloadTimer <= 0 && myTank.fpeTimer <= 0 && myTank.modules.breech > 0 && myTank.modules.barrel > 0 && myTank.ammoRemaining[shellRef.current] > 0;
      ctx.strokeStyle = ready ? '#E59C3C' : '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-20, 0); ctx.lineTo(-8, 0);
      ctx.moveTo(8, 0); ctx.lineTo(20, 0);
      ctx.moveTo(0, -20); ctx.lineTo(0, -8);
      ctx.moveTo(0, 8); ctx.lineTo(0, 20);
      ctx.stroke();
      ctx.restore();

      // Minimap
      const mmW = 148;
      const mmH = Math.round((worldH / worldW) * mmW);
      const mmX = 16;
      const mmY = 66;
      ctx.fillStyle = 'rgba(20, 22, 18, 0.85)';
      ctx.fillRect(mmX, mmY, mmW, mmH);
      ctx.strokeStyle = '#3B4235';
      ctx.strokeRect(mmX, mmY, mmW, mmH);
      ctx.strokeStyle = 'rgba(74,222,128,0.65)';
      ctx.beginPath();
      ctx.arc(mmX + (replenishZone.x / worldW) * mmW, mmY + (replenishZone.y / worldH) * mmH, (replenishZone.r / worldW) * mmW, 0, Math.PI * 2);
      ctx.stroke();
      for (const w of wrecks) {
        ctx.fillStyle = '#57534E';
        ctx.fillRect(mmX + (w.x / worldW) * mmW - 1.5, mmY + (w.y / worldH) * mmH - 1.5, 3, 3);
      }
      if (mode === 'training') {
        for (const tgt of trainingTargets) {
          ctx.fillStyle = !tgt.alive ? '#57534E' : tgt.isFiringPoint ? '#EF4444' : '#FCA5A5';
          ctx.fillRect(mmX + (tgt.x / worldW) * mmW - 2, mmY + (tgt.y / worldH) * mmH - 2, 4, 4);
        }
      } else {
        for (const t of netTanks) {
          if (t.id === selfId || !t.alive) continue;
          const isAlly = t.team === selfTeam;
          if (!isAlly && t.inBush && !t.spotted) continue;
          ctx.fillStyle = isAlly ? '#4ADE80' : '#EF4444';
          ctx.fillRect(mmX + (t.x / worldW) * mmW - 2, mmY + (t.y / worldH) * mmH - 2, 4, 4);
        }
      }
      ctx.fillStyle = '#FDE68A';
      ctx.fillRect(mmX + (myTank.x / worldW) * mmW - 2.5, mmY + (myTank.y / worldH) * mmH - 2.5, 5, 5);

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      canvasEl?.removeEventListener('mousemove', onMouseMove);
      canvasEl?.removeEventListener('mousedown', onMouseDown);
      if (socket) {
        socket.disconnect();
        socketRef.current = null;
      }
    };
  }, [mode, profile.id, profile.nickname, playerTankId, playerSpec, playerCamo, playerChassisLevel, playerEngineLevel, playerTurretLevel]);

  const handleLeave = async () => {
    tankAudio.playUiClick();
    if (mode === 'multiplayer' && socketRef.current) {
      socketRef.current.emit('room:leave');
      setTimeout(() => {
        setSummaryModal((prev) =>
          prev ? prev : {
            summary: { mode: 'multiplayer', kills: statsRef.current.kills, hits: statsRef.current.hits, ricochets: statsRef.current.ricochets, deaths: statsRef.current.deaths, xpEarned: 0, silverEarned: 0 },
            updatedProfile: null,
          }
        );
      }, 600);
      return;
    }

    let updated: PlayerProfile | null = null;
    let xpEarned = 0;
    let silverEarned = 0;
    if (statsRef.current.hits > 0 || statsRef.current.kills > 0) {
      try {
        const res = await fetch(`/api/player/${profile.id}/training-reward`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hits: statsRef.current.hits, kills: statsRef.current.kills }),
        });
        const data = await res.json();
        updated = data.profile || null;
        xpEarned = data.awarded?.xp || 0;
        silverEarned = data.awarded?.silver || 0;
      } catch {
        // Ignore network failure
      }
    }
    setSummaryModal({
      summary: { mode: 'training', kills: statsRef.current.kills, hits: statsRef.current.hits, ricochets: statsRef.current.ricochets, deaths: 0, xpEarned, silverEarned },
      updatedProfile: updated,
    });
  };

  const modColor = (v: number) =>
    v <= 0 ? 'text-[#A1A1AA] line-through' : v <= 34 ? 'text-[#EF4444]' : v <= 69 ? 'text-[#EAB308]' : 'text-[#8FA87C]';

  const immobile = isTankMobilityDisabled(selfModules, selfCrew);
  const turretJammed = isTankTurretJammed(selfModules, selfCrew);
  const canReplenish = selfAlive && !crewReplenished && replenishLeft <= 0 && aliveCrew < 3 && aliveCrew >= playerSpec.minCrewToOperate && inReplenishZone;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#141612] select-none">
      <canvas ref={canvasRef} className="pixelated block w-full h-full cursor-crosshair" />

      {/* Top Battle Bar */}
      <div className="absolute top-3 left-4 right-4 flex items-center justify-between gap-4 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            onClick={handleLeave}
            className="flex items-center gap-2 px-3.5 py-2 bg-[#141612]/90 border border-[#3B4235] text-xs font-medium text-[#ECE8DC] hover:border-[#D4882A] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>В ангар</span>
          </button>

          {mode === 'training' && (
            <button
              onClick={() => resetTriggerRef.current?.()}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#141612]/90 border border-[#3B4235] text-xs font-medium text-[#E59C3C] hover:border-[#E59C3C] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Перезапустить полигон</span>
            </button>
          )}

          <div className="hidden md:block px-3.5 py-2 bg-[#141612]/85 border border-[#2E342A] text-xs font-mono tabular-nums text-[#C8C4B8] whitespace-nowrap">
            {mode === 'training'
              ? 'Полигон · 100 / 200 / 400 м · Бот активен'
              : `Чистое поле · ${netStatus === 'connected' ? `В бою: ${combatantsCount}` : 'Подключение...'}`}
          </div>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="px-3.5 py-2 bg-[#141612]/85 border border-[#2E342A] text-xs font-mono tabular-nums text-[#ECE8DC] whitespace-nowrap">
            Попаданий: {stats.hits} · Рикошетов: {stats.ricochets} · Фрагов: {stats.kills}
          </div>
          <button
            onClick={() => setXrayOn((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 border text-xs font-medium cursor-pointer whitespace-nowrap ${
              xrayOn ? 'bg-[#D4882A] border-[#D4882A] text-[#141612]' : 'bg-[#141612]/90 border-[#3B4235] text-[#ECE8DC]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Рентген (O)</span>
          </button>
          <button
            onClick={() => { tankAudio.muted = !tankAudio.muted; setMuted(tankAudio.muted); }}
            className="p-2 bg-[#141612]/90 border border-[#3B4235] text-[#ECE8DC] cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Kill feed */}
      {killFeed.length > 0 && (
        <div className="absolute top-16 right-4 space-y-1 text-right pointer-events-none">
          {killFeed.map((msg, i) => (
            <div key={`${msg}_${i}`} className="inline-block px-3 py-1 bg-[#141612]/85 border border-[#2E342A] text-xs font-mono text-[#ECE8DC]">
              {msg}
            </div>
          ))}
        </div>
      )}

      {/* Alerts */}
      <div className="absolute top-16 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none">
        {!selfAlive && (
          <div className="px-5 py-2 bg-[#341815]/95 border border-[#EF4444] font-display text-lg font-bold tracking-wider text-[#FCA5A5] tabular-nums">
            МАШИНА УНИЧТОЖЕНА · ВОЗРОЖДЕНИЕ {selfRespawn.toFixed(1)} с
          </div>
        )}
        {selfOnFire && selfAlive && (
          <div className="px-4 py-1.5 bg-[#451A03]/95 border border-[#F97316] text-xs font-mono font-bold text-[#FDBA74]">
            ПОЖАР! НАЖМИТЕ [6] ДЛЯ ТУШЕНИЯ (ППО: {fpeCharges})
          </div>
        )}
        {fpeLeft > 0 && selfAlive && (
          <div className="px-4 py-1 bg-[#141612]/92 border border-[#38BDF8] text-xs font-mono tabular-nums text-[#7DD3FC]">
            Тушение пожара... {fpeLeft.toFixed(1)} с (огонь и ход заблокированы)
          </div>
        )}
        {turretJammed && selfAlive && (
          <div className="px-3.5 py-1 bg-[#341815]/92 border border-[#EF4444] text-xs font-mono font-bold text-[#FCA5A5]">
            ПРИВОД БАШНИ ЗАКЛИНИЛ — РЕМОНТ [R]
          </div>
        )}
        {immobile && selfAlive && fpeLeft <= 0 && replenishLeft <= 0 && repairLeft <= 0 && (
          <div className="px-3.5 py-1 bg-[#341815]/92 border border-[#EF4444] text-xs font-mono font-bold text-[#FCA5A5]">
            МАШИНА ОБЕЗДВИЖЕНА — РЕМОНТ [R]
          </div>
        )}
        {selfSpotted && selfAlive && mode === 'multiplayer' && (
          <div className="px-3.5 py-1 bg-[#2D1F08]/90 border border-[#E59C3C] text-xs font-mono font-bold text-[#FDE68A]">
            ОБНАРУЖЕН
          </div>
        )}
        {repairLeft > 0 && selfAlive && (
          <div className="px-4 py-1.5 bg-[#141612]/90 border border-[#D4882A] text-xs font-mono tabular-nums text-[#E59C3C] flex items-center gap-2">
            <Wrench className="w-3.5 h-3.5" />
            <span>Ремонт: {repairLeft.toFixed(1)} с</span>
          </div>
        )}
        {replenishLeft > 0 && selfAlive && (
          <div className="px-4 py-1.5 bg-[#141612]/90 border border-[#4ADE80] text-xs font-mono tabular-nums text-[#86EFAC] flex items-center gap-2">
            <UserPlus className="w-3.5 h-3.5" />
            <span>Пополнение экипажа: {replenishLeft.toFixed(1)} с</span>
          </div>
        )}
      </div>

      {/* Bottom-Left Modular Status */}
      <div className="absolute bottom-4 left-4 bg-[#141612]/94 border border-[#353B30] p-3 w-[274px] pointer-events-none">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums pb-2 border-b border-[#2A2F26]">
          <span className="text-[#ECE8DC] font-semibold">
            {playerSpec.name} · Экипаж: {aliveCrew}/3 (мин. {playerSpec.minCrewToOperate})
          </span>
          <span className="text-[#C8C4B8]">{speedKmh} км/ч</span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono">
          <span className={modColor(selfCrew.driver)}>Мехвод</span>
          <span className={modColor(selfModules.engine)}>Двигатель</span>
          <span className={modColor(selfCrew.gunner)}>Наводчик</span>
          <span className={modColor(selfModules.transmission)}>Трансмиссия</span>
          <span className={modColor(selfCrew.commander_loader)}>Заряжающий</span>
          <span className={modColor(selfModules.fuel_tank)}>Топлив. бак</span>
          <span className={modColor(selfModules.turret_drive)}>Привод башни</span>
          <span className={modColor(selfModules.breech)}>Казённик</span>
          <span className={modColor(selfModules.track_l)}>Гус. лев.</span>
          <span className={modColor(selfModules.track_r)}>Гус. прав.</span>
        </div>
      </div>

      {/* Bottom-Center Shells + FPE [6] + Repair [R] + Crew Replenish [=] */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
        <div className="px-4 py-1 bg-[#141612]/92 border border-[#2E342A] text-xs font-mono tabular-nums text-[#ECE8DC]">
          {fpeLeft > 0 ? `Тушение ППО: ${fpeLeft.toFixed(1)} с` : reloadLeft > 0 ? `Перезарядка: ${reloadLeft.toFixed(1)} с` : '45-мм 20-К: ГОТОВО'}
        </div>
        <div className="flex items-center gap-1.5 bg-[#141612]/92 border border-[#353B30] p-1.5">
          {(['br240', 'br240p', 'of240'] as ShellType[]).map((id) => {
            const spec = SHELL_SPECS[id];
            const active = shellType === id;
            const left = selfAmmoLeft[id];
            return (
              <button
                key={id}
                onClick={() => setShellType(id)}
                className={`px-3 py-2 border text-left transition-colors cursor-pointer min-w-[112px] ${
                  active ? 'border-[#D4882A] bg-[#242820]' : 'border-[#2E342A] bg-[#181B15] hover:border-[#4A5342]'
                } ${left <= 0 ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between text-xs font-mono font-bold tabular-nums">
                  <span style={{ color: spec.color }}>[{spec.key}] {spec.shortName}</span>
                  <span className="text-[#ECE8DC]">{left}</span>
                </div>
                <div className="text-[10px] text-[#9BA192] truncate mt-0.5">{spec.penetrationMm} мм</div>
              </button>
            );
          })}

          <div className="w-px h-10 bg-[#2E342A] mx-0.5" />

          {/* FPE [6] */}
          <button
            onClick={() => fpeTriggerRef.current?.()}
            disabled={!selfOnFire || fpeCharges <= 0}
            className={`px-2.5 py-2 border text-xs font-mono cursor-pointer flex flex-col items-center min-w-[64px] ${
              selfOnFire && fpeCharges > 0
                ? 'border-[#F97316] bg-[#451A03] text-[#FDBA74]'
                : 'border-[#2E342A] bg-[#181B15] text-[#9BA192] disabled:opacity-45 disabled:cursor-default'
            }`}
          >
            <div className="flex items-center gap-1"><Flame className="w-3 h-3" /><span>[6]</span></div>
            <span className="text-[10px] tabular-nums">ППО {fpeCharges}</span>
          </button>

          {/* Repair [R] */}
          <button
            onClick={() => repairTriggerRef.current?.()}
            className="px-2.5 py-2 border border-[#2E342A] bg-[#181B15] hover:border-[#D4882A] text-xs font-mono text-[#C8C4B8] cursor-pointer flex flex-col items-center min-w-[64px]"
          >
            <div className="flex items-center gap-1"><Wrench className="w-3 h-3" /><span>[R]</span></div>
            <span className="text-[10px]">Ремонт</span>
          </button>

          {/* Crew Replenishment [=] */}
          <button
            onClick={() => replenishTriggerRef.current?.()}
            disabled={!canReplenish}
            className={`px-2.5 py-2 border text-xs font-mono cursor-pointer flex flex-col items-center min-w-[68px] ${
              canReplenish
                ? 'border-[#4ADE80] bg-[#142A1B] text-[#86EFAC]'
                : 'border-[#2E342A] bg-[#181B15] text-[#9BA192] disabled:opacity-45 disabled:cursor-default'
            }`}
          >
            <div className="flex items-center gap-1"><UserPlus className="w-3 h-3" /><span>[=]</span></div>
            <span className="text-[10px]">{crewReplenished ? 'Готово' : 'Экипаж'}</span>
          </button>
        </div>
      </div>

      {/* Bottom-Right Hit-Cam */}
      <div className="absolute bottom-4 right-4">
        <HitCamPanel report={hitCam} />
      </div>

      {/* Summary Modal */}
      {summaryModal && (
        <div className="absolute inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md bg-[#1C1F1A] border border-[#3B4235] p-6">
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#ECE8DC]">
              Итоги выезда
            </h2>
            <p className="mt-1 text-xs text-[#9BA192]">
              {summaryModal.summary.mode === 'multiplayer'
                ? 'Чистое поле (результат сохранён в SQLite)'
                : 'Тренировочный полигон (бонус за мишени сохранён в SQLite)'}
            </p>
            <div className="mt-5 divide-y divide-[#2C3127] text-sm font-mono tabular-nums">
              <div className="py-2 flex justify-between"><span className="text-[#9BA192]">Попаданий</span><span>{summaryModal.summary.hits}</span></div>
              <div className="py-2 flex justify-between"><span className="text-[#9BA192]">Рикошетов</span><span>{summaryModal.summary.ricochets}</span></div>
              <div className="py-2 flex justify-between"><span className="text-[#9BA192]">Уничтожено</span><span>{summaryModal.summary.kills}</span></div>
              <div className="py-2 flex justify-between text-[#E59C3C]"><span>Начислено опыта</span><span>+{summaryModal.summary.xpEarned} XP</span></div>
              <div className="py-2 flex justify-between text-[#86EFAC]"><span>Начислено серебра</span><span>+{summaryModal.summary.silverEarned} сер.</span></div>
            </div>
            <button
              onClick={() => onExit(summaryModal.summary, summaryModal.updatedProfile)}
              className="mt-6 w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] text-[#141612] font-display text-base font-bold tracking-wider cursor-pointer"
            >
              Вернуться в ангар
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
