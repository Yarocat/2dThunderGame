/**
 * Модульная архитектура классов для будущих патчей:
 * 1. ArmorLayerSystem — навесная динамическая защита (ДЗ / ERA)
 * 2. ActiveProtectionSystem (КАЗ) — радарный перехват снарядов и ПТУРов
 * 3. VehicleChassisType — гусеницы, колёсная физика (WheeledPhysics), ПТ-САУ (УГН), САУ (прицел сверху)
 * 4. GuidedMissileSystem — ПТУРы: AUTO_HOMING (Выстрелил и забыл), SACLOS, MCLOS, isTandem, topAttack
 */

export type ProjectileCategory = 'ap' | 'apcr' | 'he' | 'heat' | 'atgm';

export interface ArmorLayerBlock {
  id: string;
  zone: 'front' | 'side_l' | 'side_r' | 'turret_front' | 'turret_side';
  baseThicknessMm: number;
  eraActive: boolean;
  eraEquivalentHeatMm: number;
  eraEquivalentKineticMm: number;
}

export interface ArmorHitEvaluation {
  eraTriggered: boolean;
  eraDefeatedWarhead: boolean;
  remainingEffectiveMm: number;
  penetrated: boolean;
  note: string;
}

/**
 * Система навесной брони (ДЗ / ERA).
 * Срабатывает на кумулятивные снаряды (HEAT) и обычные ПТУРы,
 * но пробивается тандемными боевыми частями (isTandem = true).
 */
export class ArmorLayerSystem {
  public readonly blocks: ArmorLayerBlock[];

  constructor(blocks: ArmorLayerBlock[]) {
    this.blocks = blocks.map((b) => ({ ...b }));
  }

  public evaluateHit(params: {
    zone: ArmorLayerBlock['zone'];
    impactAngleRad: number;
    penetrationMm: number;
    category: ProjectileCategory;
    isTandem?: boolean;
  }): ArmorHitEvaluation {
    const block = this.blocks.find((b) => b.zone === params.zone);
    const cosAngle = Math.max(0.08, Math.cos(params.impactAngleRad));
    const baseThickness = block ? block.baseThicknessMm : 15;
    const baseEffective = baseThickness / cosAngle;

    if (params.impactAngleRad > (72 * Math.PI) / 180 && params.category !== 'heat' && params.category !== 'atgm') {
      return {
        eraTriggered: false,
        eraDefeatedWarhead: false,
        remainingEffectiveMm: baseEffective,
        penetrated: false,
        note: 'Рикошет (>72°)',
      };
    }

    if (!block || !block.eraActive) {
      return {
        eraTriggered: false,
        eraDefeatedWarhead: false,
        remainingEffectiveMm: baseEffective,
        penetrated: params.penetrationMm >= baseEffective,
        note: params.penetrationMm >= baseEffective ? 'Пробитие основной брони' : 'Непробитие',
      };
    }

    const reactsToEra = params.category === 'heat' || params.category === 'atgm';
    if (!reactsToEra) {
      const total = baseEffective + block.eraEquivalentKineticMm / cosAngle;
      return {
        eraTriggered: false,
        eraDefeatedWarhead: false,
        remainingEffectiveMm: total,
        penetrated: params.penetrationMm >= total,
        note: 'ДЗ не детонирует от кинетического снаряда',
      };
    }

    // Расходуем блок ДЗ при срабатывании
    block.eraActive = false;

    if (params.isTandem) {
      // Тандемная БЧ: лидирующий заряд снимает ДЗ, основной бьёт по базовой броне
      const reducedEff = baseEffective * 0.95;
      return {
        eraTriggered: true,
        eraDefeatedWarhead: false,
        remainingEffectiveMm: reducedEff,
        penetrated: params.penetrationMm >= reducedEff,
        note: 'Тандемный ПТУР: ДЗ пробита, удар по основной броне',
      };
    }

    const total = baseEffective + block.eraEquivalentHeatMm / cosAngle;
    const penetrated = params.penetrationMm >= total;
    return {
      eraTriggered: true,
      eraDefeatedWarhead: !penetrated,
      remainingEffectiveMm: total,
      penetrated,
      note: penetrated ? 'ДЗ сработала, но струя пробила броню' : 'ДЗ перехватила кумулятивную струю',
    };
  }
}

export interface APSConfig {
  name: string;
  radarRangeMeters: number;
  interceptorCharges: number;
  reloadTimeSec: number;
  maxInterceptSpeedMps: number;
  interceptsAutoAtgm: boolean;
}

/**
 * Комплекс активной защиты (КАЗ).
 * Радарное сопровождение и отстрел контрбоеприпасов по подлетающим ПТУРам и снарядам.
 */
export class ActiveProtectionSystem {
  public readonly config: APSConfig;
  public chargesLeft: number;
  public reloadCooldown = 0;

  constructor(config: APSConfig) {
    this.config = config;
    this.chargesLeft = config.interceptorCharges;
  }

  public update(dt: number): void {
    if (this.reloadCooldown > 0) {
      this.reloadCooldown = Math.max(0, this.reloadCooldown - dt);
    }
  }

  public tryIntercept(threat: {
    distanceMeters: number;
    speedMps: number;
    category: ProjectileCategory;
    guidance?: MissileGuidanceMode;
  }): { intercepted: boolean; reason: string } {
    if (this.chargesLeft <= 0) return { intercepted: false, reason: 'Боезапас КАЗ израсходован' };
    if (this.reloadCooldown > 0) return { intercepted: false, reason: 'КАЗ перезаряжается' };
    if (threat.distanceMeters > this.config.radarRangeMeters) {
      return { intercepted: false, reason: 'Цель вне радиуса радара' };
    }
    if (threat.speedMps > this.config.maxInterceptSpeedMps) {
      return { intercepted: false, reason: 'Превышена скорость перехвата' };
    }
    const validTarget =
      threat.category === 'atgm' ||
      threat.category === 'heat' ||
      (threat.guidance === 'AUTO_HOMING' && this.config.interceptsAutoAtgm);
    if (!validTarget) return { intercepted: false, reason: 'Тип боеприпаса не перехватывается' };

    this.chargesLeft--;
    this.reloadCooldown = this.config.reloadTimeSec;
    return {
      intercepted: true,
      reason: `Перехват комплексом ${this.config.name} (осталось зарядов: ${this.chargesLeft})`,
    };
  }
}

export type ChassisKind = 'tracked' | 'wheeled' | 'casemate_td' | 'spg_artillery';

export interface ChassisState {
  x: number;
  y: number;
  hullAngle: number;
  turretAngle: number;
  speed: number;
  wheelSteerAngle: number;
}

export interface ChassisInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  aimWorldX: number;
  aimWorldY: number;
  dt: number;
}

export abstract class VehicleChassisType {
  public abstract readonly kind: ChassisKind;
  public abstract readonly label: string;
  public abstract step(state: ChassisState, input: ChassisInput): void;
}

export class TrackedPhysics extends VehicleChassisType {
  public readonly kind: ChassisKind = 'tracked';
  public readonly label = 'Гусеничная (разворот на месте)';

  constructor(private readonly maxSpeed = 135, private readonly turnRate = 1.9) {
    super();
  }

  public step(state: ChassisState, input: ChassisInput): void {
    state.hullAngle += input.steer * this.turnRate * input.dt;
    const targetSpeed = input.throttle * this.maxSpeed;
    state.speed += (targetSpeed - state.speed) * Math.min(1, 5.5 * input.dt);
    state.x += Math.cos(state.hullAngle) * state.speed * input.dt;
    state.y += Math.sin(state.hullAngle) * state.speed * input.dt;
    state.turretAngle = Math.atan2(input.aimWorldY - state.y, input.aimWorldX - state.x);
  }
}

/**
 * Колёсная физика с поворотом передних осей (например, БА-64).
 */
export class WheeledPhysics extends VehicleChassisType {
  public readonly kind: ChassisKind = 'wheeled';
  public readonly label = 'Колёсная 4×4 (поворот передних осей)';

  constructor(
    private readonly wheelbase = 34,
    private readonly maxSpeed = 195,
    private readonly maxSteerRad = 0.58
  ) {
    super();
  }

  public step(state: ChassisState, input: ChassisInput): void {
    const desiredSteer = input.steer * this.maxSteerRad;
    state.wheelSteerAngle += (desiredSteer - state.wheelSteerAngle) * Math.min(1, 8 * input.dt);
    const targetSpeed = input.throttle * this.maxSpeed;
    state.speed += (targetSpeed - state.speed) * Math.min(1, 4.2 * input.dt);
    if (Math.abs(state.speed) > 2) {
      const angularVel = (state.speed / this.wheelbase) * Math.tan(state.wheelSteerAngle);
      state.hullAngle += angularVel * input.dt;
    }
    state.x += Math.cos(state.hullAngle) * state.speed * input.dt;
    state.y += Math.sin(state.hullAngle) * state.speed * input.dt;
    state.turretAngle = Math.atan2(input.aimWorldY - state.y, input.aimWorldX - state.x);
  }
}

/**
 * ПТ-САУ с безбашенной рубкой и ограниченными углами горизонтальной наводки (УГН).
 */
export class TankDestroyerCasemate extends VehicleChassisType {
  public readonly kind: ChassisKind = 'casemate_td';
  public readonly label = 'ПТ-САУ (ограниченные УГН)';

  constructor(
    private readonly traverseLimitRad = (14 * Math.PI) / 180,
    private readonly maxSpeed = 115,
    private readonly turnRate = 1.65
  ) {
    super();
  }

  public step(state: ChassisState, input: ChassisInput): void {
    state.hullAngle += input.steer * this.turnRate * input.dt;
    state.speed += (input.throttle * this.maxSpeed - state.speed) * Math.min(1, 4.5 * input.dt);
    state.x += Math.cos(state.hullAngle) * state.speed * input.dt;
    state.y += Math.sin(state.hullAngle) * state.speed * input.dt;

    const desired = Math.atan2(input.aimWorldY - state.y, input.aimWorldX - state.x);
    let rel = desired - state.hullAngle;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const clampedRel = Math.max(-this.traverseLimitRad, Math.min(this.traverseLimitRad, rel));
    state.turretAngle = state.hullAngle + clampedRel;
  }
}

/**
 * САУ с навесной баллистикой и артиллерийским прицелом сверху.
 */
export class SPGArtillery extends VehicleChassisType {
  public readonly kind: ChassisKind = 'spg_artillery';
  public readonly label = 'САУ (навесной прицел сверху)';
  public overheadCameraOffset = { x: 0, y: 0 };

  public step(state: ChassisState, input: ChassisInput): void {
    state.hullAngle += input.steer * 1.15 * input.dt;
    state.speed += (input.throttle * 95 - state.speed) * Math.min(1, 3.8 * input.dt);
    state.x += Math.cos(state.hullAngle) * state.speed * input.dt;
    state.y += Math.sin(state.hullAngle) * state.speed * input.dt;
    this.overheadCameraOffset = { x: input.aimWorldX - state.x, y: input.aimWorldY - state.y };
    state.turretAngle = Math.atan2(input.aimWorldY - state.y, input.aimWorldX - state.x);
  }
}

export type MissileGuidanceMode = 'AUTO_HOMING' | 'SACLOS' | 'MCLOS';

export interface GuidedMissileEntity {
  id: string;
  guidance: MissileGuidanceMode;
  x: number;
  y: number;
  angle: number;
  speed: number;
  maxTurnRateRad: number;
  lockedTargetId: string | null;
  lostLock: boolean;
  isTandem: boolean;
  topAttack: boolean;
  fuelSec: number;
}

export interface TargetSnapshot {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  inSmoke: boolean;
}

/**
 * Система управляемых ракет (ПТУР) с приоритетом на автоматическое наведение (AUTO_HOMING).
 */
export class GuidedMissileSystem {
  public readonly activeMissiles: GuidedMissileEntity[] = [];

  public tryLockTarget(
    cursorX: number,
    cursorY: number,
    lockRadius: number,
    candidates: TargetSnapshot[]
  ): TargetSnapshot | null {
    let best: TargetSnapshot | null = null;
    let bestDist = lockRadius;
    for (const c of candidates) {
      if (c.inSmoke) continue;
      const d = Math.hypot(c.x - cursorX, c.y - cursorY);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  public launch(missile: GuidedMissileEntity): void {
    this.activeMissiles.push({ ...missile });
  }

  public update(params: {
    dt: number;
    cursorX: number;
    cursorY: number;
    mclosSteerInput: number; // -1..1 for manual MCLOS keyboard control
    targets: TargetSnapshot[];
    hasLineOfSight: (x1: number, y1: number, x2: number, y2: number) => boolean;
    onImpact?: (missile: GuidedMissileEntity, target: TargetSnapshot | null) => void;
    onIntercepted?: (missile: GuidedMissileEntity) => void;
  }): void {
    const { dt, cursorX, cursorY, mclosSteerInput, targets, hasLineOfSight } = params;
    for (let i = this.activeMissiles.length - 1; i >= 0; i--) {
      const m = this.activeMissiles[i];
      m.fuelSec -= dt;
      if (m.fuelSec <= 0) {
        this.activeMissiles.splice(i, 1);
        continue;
      }

      if (m.guidance === 'AUTO_HOMING' && !m.lostLock && m.lockedTargetId) {
        const tgt = targets.find((t) => t.id === m.lockedTargetId);
        if (!tgt || tgt.inSmoke || !hasLineOfSight(m.x, m.y, tgt.x, tgt.y)) {
          // Срыв наведения за дымами или препятствием
          m.lostLock = true;
        } else {
          // Расчёт упреждения на перехват движущейся цели
          const dist = Math.hypot(tgt.x - m.x, tgt.y - m.y);
          const timeToHit = dist / Math.max(100, m.speed);
          const leadX = tgt.x + tgt.vx * timeToHit * 0.85;
          const leadY = tgt.y + tgt.vy * timeToHit * 0.85;
          const desired = Math.atan2(leadY - m.y, leadX - m.x);
          let diff = desired - m.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          m.angle += Math.max(-m.maxTurnRateRad * dt, Math.min(m.maxTurnRateRad * dt, diff));
        }
      } else if (m.guidance === 'SACLOS') {
        // Полуавтоматическое наведение по курсору игрока
        const desired = Math.atan2(cursorY - m.y, cursorX - m.x);
        let diff = desired - m.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        m.angle += Math.max(-m.maxTurnRateRad * dt, Math.min(m.maxTurnRateRad * dt, diff));
      } else if (m.guidance === 'MCLOS') {
        // Ручное наведение с клавиатуры для ранних ПТРК
        m.angle += mclosSteerInput * m.maxTurnRateRad * dt;
      }

      m.x += Math.cos(m.angle) * m.speed * dt;
      m.y += Math.sin(m.angle) * m.speed * dt;

      // Проверка попадания / подрыва над крышей (topAttack)
      for (const tgt of targets) {
        const hitDist = m.topAttack ? 28 : 20;
        if (Math.hypot(tgt.x - m.x, tgt.y - m.y) <= hitDist) {
          params.onImpact?.(m, tgt);
          this.activeMissiles.splice(i, 1);
          break;
        }
      }
    }
  }
}
