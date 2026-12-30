export type TankId = 't26' | 'bt5';
export type CamoId = '4bo' | 'winter' | 'summer';
export type ShellType = 'br240' | 'br240p' | 'of240';
export type GameMode = 'training' | 'multiplayer';
export type ScreenMode = 'login' | 'hangar' | 'battle';
export type HangarTab = 'overview' | 'research' | 'appearance';

export interface PlayerUpgrades {
  tankId: TankId | string;
  turretLevel: number;
  engineLevel: number;
  chassisLevel: number;
  camo: CamoId;
  ownedCamos: CamoId[];
}

export interface PlayerProfile {
  id: number;
  nickname: string;
  xp: number;
  silver: number;
  selectedTank: TankId;
  ownedTanks?: TankId[];
  battles: number;
  kills: number;
  upgrades: PlayerUpgrades;
  upgradesByTank?: Record<TankId, PlayerUpgrades>;
}

export interface CrewState {
  driver: number;
  gunner: number;
  commander_loader: number;
}

export interface AmmoRackSlot {
  id: 'ammo_rack_l' | 'ammo_rack_r' | 'ammo_rack_turret';
  label: string;
  hp: number; // 0..100 (<= 30 = red/black detonation risk when non-empty)
  shells: number;
  capacity: number;
  inTurret: boolean;
}

export interface ModuleState {
  engine: number; // <= 34 red/black = stalled & immobilized; 35..69 yellow = reduced speed
  transmission: number; // <= 34 red/black = immobilized
  fuel_tank: number; // high fire ignition chance on hit
  turret_drive: number; // <= 34 red/black = turret jammed (no rotation for players or bots!)
  breech: number;
  barrel: number;
  track_l: number; // <= 34 red/black = critical track damage, immobilized until repair
  track_r: number; // <= 34 red/black = critical track damage, immobilized until repair
  ammo_rack_l: number;
  ammo_rack_r: number;
  ammo_rack_turret: number;
}

export interface AmmoLoadout {
  br240: number;
  br240p: number;
  of240: number;
}

export const T26_MAX_AMMO = 48;

export const DEFAULT_AMMO_LOADOUT: AmmoLoadout = {
  br240: 20,
  br240p: 10,
  of240: 6,
};

export interface ShellSpec {
  id: ShellType;
  key: '1' | '2' | '3';
  name: string;
  shortName: string;
  kind: string;
  penetrationMm: number;
  speed: number;
  color: string;
  description: string;
}

export const SHELL_SPECS: Record<ShellType, ShellSpec> = {
  br240: {
    id: 'br240',
    key: '1',
    name: 'БР-240',
    shortName: 'БР-240',
    kind: 'Бронебойный каморный',
    penetrationMm: 68,
    speed: 760,
    color: '#F59E0B',
    description: 'После пробития создаёт широкий конус осколков внутри корпуса.',
  },
  br240p: {
    id: 'br240p',
    key: '2',
    name: 'БР-240П',
    shortName: 'БР-240П',
    kind: 'Подкалиберный (APCR)',
    penetrationMm: 98,
    speed: 920,
    color: '#38BDF8',
    description: 'Высокая начальная скорость и пробитие, узкий конус поражения.',
  },
  of240: {
    id: 'of240',
    key: '3',
    name: 'ОФ-240',
    shortName: 'ОФ-240',
    kind: 'Осколочно-фугасный',
    penetrationMm: 12,
    speed: 540,
    color: '#EF4444',
    description: 'Сбивает гусеницы и повреждает ствол ударной волной.',
  },
};

export interface VehicleSpec {
  id: TankId;
  name: string;
  fullName: string;
  shortDesc: string;
  role: string;
  gun: string;
  reloadSec: number;
  hullArmor: { front: number; side: number; rear: number; frontSlopeMult: number };
  turretArmor: { stock: number; top: number; mantletStock: number; mantletTop: number };
  speedKmh: { stock: number; top: number; reverse: number };
  worldSpeedFwd: { stock: number; top: number };
  worldSpeedRev: number;
  turnRate: { stock: number; top: number };
  accelRate: number;
  repairSec: { stock: number; top: number };
  viewRangeTopMult: number;
  engineHp: { stock: number; top: number };
  crewCount: number;
  minCrewToOperate: number;
  mass: number;
  obbHalfLength: number;
  obbHalfWidth: number;
  spriteScale: number;
  turretOffsetX: number; // local X offset of turret ring ahead of geometric hull center
  maxAmmo: number;
  stockTurretLabel: string;
  topTurretLabel: string;
}

export const T26_SPECS: VehicleSpec = {
  id: 't26',
  name: 'Т-26',
  fullName: 'Т-26 обр. 1936/1938 г.',
  shortDesc: 'Танк поддержки · Раздельный корпус и башня · Погон дорисован процедурно',
  role: 'Лёгкий пехотный танк',
  gun: '45-мм 20-К',
  reloadSec: 3.8,
  hullArmor: { front: 15, side: 15, rear: 15, frontSlopeMult: 1.0 },
  turretArmor: { stock: 15, top: 18, mantletStock: 20, mantletTop: 25 },
  speedKmh: { stock: 30, top: 36, reverse: 10 },
  worldSpeedFwd: { stock: 132, top: 158 },
  worldSpeedRev: 54,
  turnRate: { stock: 1.7, top: 2.15 },
  accelRate: 5.2,
  repairSec: { stock: 4.5, top: 3.2 },
  viewRangeTopMult: 1.0,
  engineHp: { stock: 90, top: 95 },
  crewCount: 3,
  minCrewToOperate: 2,
  mass: 9.4,
  obbHalfLength: 37.5,
  obbHalfWidth: 19.5,
  spriteScale: 0.85,
  turretOffsetX: 0,
  maxAmmo: T26_MAX_AMMO,
  stockTurretLabel: 'Цилиндрическая башня',
  topTurretLabel: 'Коническая башня',
};

export const BT5_SPECS: VehicleSpec = {
  id: 'bt5',
  name: 'БТ-5',
  fullName: 'БТ-5 (быстроходный танк Кристи)',
  shortDesc: 'Скоростной танк · М-5 (400/450 л.с.) · Длинное МТО и подвеска Кристи',
  role: 'Лёгкий быстроходный танк',
  gun: '45-мм 20-К',
  reloadSec: 3.6,
  hullArmor: { front: 13, side: 13, rear: 10, frontSlopeMult: 1.24 },
  turretArmor: { stock: 13, top: 13, mantletStock: 15, mantletTop: 15 },
  speedKmh: { stock: 52, top: 57, reverse: 15 },
  worldSpeedFwd: { stock: 215, top: 236 },
  worldSpeedRev: 78,
  turnRate: { stock: 2.25, top: 2.7 },
  accelRate: 7.4,
  repairSec: { stock: 4.3, top: 3.0 },
  viewRangeTopMult: 1.2,
  engineHp: { stock: 400, top: 450 },
  crewCount: 3,
  minCrewToOperate: 2,
  mass: 11.5,
  obbHalfLength: 56,
  obbHalfWidth: 22.5,
  spriteScale: 0.95,
  turretOffsetX: 8.5,
  maxAmmo: T26_MAX_AMMO,
  stockTurretLabel: 'Башня БТ-5 (сток)',
  topTurretLabel: 'Башня с поручневой антенной',
};

export const VEHICLE_SPECS: Record<TankId, VehicleSpec> = {
  t26: T26_SPECS,
  bt5: BT5_SPECS,
};

export function getVehicleSpec(tankId?: string | null): VehicleSpec {
  return tankId === 'bt5' ? BT5_SPECS : T26_SPECS;
}

export interface CamoSpec {
  id: CamoId;
  name: string;
  description: string;
  silverCost: number;
  swatches: string[];
}

export const CAMO_LIST: CamoSpec[] = [
  {
    id: '4bo',
    name: '4БО Защитный',
    description: 'Базовый советский оливково-зелёный окрас с тенями и бликами.',
    silverCost: 0,
    swatches: ['#35421D', '#4D5E2C', '#667B3B'],
  },
  {
    id: 'winter',
    name: 'Зимний (смываемый)',
    description: 'Известковая белая побелка поверх проступающей базы 4БО.',
    silverCost: 1200,
    swatches: ['#DCE0D6', '#BDC2B6', '#4D5E2C'],
  },
  {
    id: 'summer',
    name: 'Летний двухцветный',
    description: 'Пятна охры поверх защитного зелёного 4БО для полей и рощ.',
    silverCost: 1800,
    swatches: ['#4D5E2C', '#735838', '#35421D'],
  },
];

export interface FutureVehicleNode {
  id: string;
  name: string;
  branch: string;
  chassis: string;
  armorNote: string;
  systems: string[];
}

export const FUTURE_VEHICLES: FutureVehicleNode[] = [
  {
    id: 'bt7',
    name: 'БТ-7',
    branch: 'Лёгкие танки',
    chassis: 'Колёсно-гусеничная ходовая',
    armorNote: '20/15/13 мм',
    systems: ['Высокая подвижность', '45-мм 20-К'],
  },
  {
    id: 't34',
    name: 'Т-34-76',
    branch: 'Средние танки',
    chassis: 'Гусеничная (Кристи)',
    armorNote: '45/45/40 мм под 60°',
    systems: ['Рациональный наклон брони', '76-мм Ф-34'],
  },
  {
    id: 'su76',
    name: 'СУ-76М',
    branch: 'ПТ-САУ',
    chassis: 'Безбашенная рубка (ограниченные УГН)',
    armorNote: '25/15/15 мм',
    systems: ['VehicleChassisType: CasemateTD', '76-мм ЗИС-3'],
  },
  {
    id: 'spg',
    name: 'САУ (СУ-122)',
    branch: 'Артиллерия',
    chassis: 'Гусеничная гаубичная платформа',
    armorNote: '45/45/40 мм',
    systems: ['VehicleChassisType: SPGArtillery', 'Прицел сверху'],
  },
  {
    id: 'ba64',
    name: 'БА-64',
    branch: 'Бронеавтомобили',
    chassis: 'Колёсная формула 4×4',
    armorNote: '9/6/6 мм',
    systems: ['WheeledPhysics', 'Поворот передних осей'],
  },
  {
    id: 'mbt',
    name: 'ОБТ (ДЗ / КАЗ / ПТУР)',
    branch: 'Современная бронетехника',
    chassis: 'Комбинированная броня + ДЗ',
    armorNote: 'НДЗ + КАЗ',
    systems: ['ArmorLayerSystem (ERA)', 'ActiveProtectionSystem (КАЗ)', 'GuidedMissileSystem (AUTO_HOMING)'],
  },
];

export interface HitCamReport {
  id: string;
  timestamp: number;
  tankId?: TankId;
  targetNickname: string;
  attackerNickname: string;
  shellType: ShellType;
  plateName: string;
  baseArmor: number;
  effectiveArmor: number;
  impactAngleDeg: number;
  penetration: number;
  outcome: 'ricochet' | 'non_pen' | 'penetration' | 'ammo_rack' | 'crew_ko' | 'he_blast';
  localX: number;
  localY: number;
  shellAngle: number;
  turretLocalAngle?: number;
  damagedModules: Array<{ id: string; label: string; hpAfter: number }>;
  ammoRacks?: AmmoRackSlot[];
  crewState?: CrewState;
  moduleState?: ModuleState;
  minCrewToOperate?: number;
  detonatedRackId?: string | null;
  fireStarted?: boolean;
  isOutgoing: boolean;
}

export interface BattleSummary {
  mode: GameMode;
  kills: number;
  hits: number;
  ricochets: number;
  deaths: number;
  xpEarned: number;
  silverEarned: number;
}
