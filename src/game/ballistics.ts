import { AmmoRackSlot, CrewState, getVehicleSpec, HitCamReport, ModuleState, ShellType, SHELL_SPECS, TankId } from './types';
import {
  createInitialAmmoRacks,
  getVehicleHitboxes,
  segmentIntersectsCircle,
  segmentIntersectsOBB,
} from './physics';

export interface LocalTargetTank {
  id: string;
  tankId?: TankId;
  nickname: string;
  isBot?: boolean;
  isFiringPoint?: boolean;
  x: number;
  y: number;
  hullAngle: number;
  turretAngle: number;
  turretLevel: 1 | 2;
  camo: '4bo' | 'winter' | 'summer';
  alive: boolean;
  turretBlown: boolean;
  onFire: boolean;
  fireAccum: number;
  reloadTimer: number;
  repairTimer: number;
  respawnTimer: number;
  isMoving: boolean;
  patrolBaseX: number;
  patrolBaseY: number;
  patrolPhase: number;
  patrolAmp: number;
  label: string;
  minCrewToOperate: number;
  crew: CrewState;
  modules: ModuleState;
  ammoRacks: AmmoRackSlot[];
  shellCycleIdx: number;
  mass?: number;
  speed?: number;
  vx?: number;
  vy?: number;
  angVel?: number;
  isPatrolBot?: boolean;
  patrolRadius?: number;
  aiReverseTimer?: number;
  aiReverseDir?: number;
  aiStuckTimer?: number;
  lastPosX?: number;
  lastPosY?: number;
}

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function countAliveCrew(c: CrewState): number {
  let n = 0;
  if (c.driver > 0) n++;
  if (c.gunner > 0) n++;
  if (c.commander_loader > 0) n++;
  return n;
}

export function freshCrew(): CrewState {
  return { driver: 100, gunner: 100, commander_loader: 100 };
}

export function freshModules(): ModuleState {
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

export function isTankMobilityDisabled(m: ModuleState, c: CrewState): boolean {
  return (
    c.driver <= 0 ||
    m.engine <= 34 ||
    m.transmission <= 34 ||
    m.track_l <= 34 ||
    m.track_r <= 34
  );
}

export function isTankTurretJammed(m: ModuleState, c: CrewState): boolean {
  return c.gunner <= 0 || m.turret_drive <= 34;
}

export function createTargetAmmoRacks(total = 36): AmmoRackSlot[] {
  return createInitialAmmoRacks(total);
}

export interface FireTickOutcome {
  ammoDetonated: boolean;
  crewKO: boolean;
  detonatedRackId: string | null;
}

/**
 * Unified fire tick: damages adjacent modules & crew every second,
 * can ignite/overheat non-empty ammo racks -> detonation + flying turret,
 * or knock out crew -> crew KO.
 */
export function applyFireTick(
  tank: {
    alive: boolean;
    turretBlown: boolean;
    onFire: boolean;
    minCrewToOperate: number;
    crew: CrewState;
    modules: ModuleState;
    ammoRacks: AmmoRackSlot[];
  },
  dt: number
): FireTickOutcome {
  const result: FireTickOutcome = { ammoDetonated: false, crewKO: false, detonatedRackId: null };
  if (!tank.alive || !tank.onFire) return result;

  tank.modules.engine = Math.max(0, tank.modules.engine - 10 * dt);
  tank.modules.fuel_tank = Math.max(0, tank.modules.fuel_tank - 12 * dt);
  tank.modules.transmission = Math.max(0, tank.modules.transmission - 4.5 * dt);
  tank.modules.ammo_rack_l = Math.max(0, tank.modules.ammo_rack_l - 8.5 * dt);
  tank.modules.ammo_rack_r = Math.max(0, tank.modules.ammo_rack_r - 8.5 * dt);
  tank.modules.ammo_rack_turret = Math.max(0, tank.modules.ammo_rack_turret - 5.5 * dt);
  tank.crew.driver = Math.max(0, tank.crew.driver - 5.5 * dt);
  tank.crew.gunner = Math.max(0, tank.crew.gunner - 4.5 * dt);
  tank.crew.commander_loader = Math.max(0, tank.crew.commander_loader - 4.5 * dt);

  for (const r of tank.ammoRacks) {
    r.hp = tank.modules[r.id];
    if (r.shells > 0 && r.hp <= 30) {
      tank.alive = false;
      tank.turretBlown = true;
      tank.onFire = false;
      result.ammoDetonated = true;
      result.detonatedRackId = r.id;
      return result;
    }
  }

  if (countAliveCrew(tank.crew) < tank.minCrewToOperate) {
    tank.alive = false;
    tank.onFire = false;
    result.crewKO = true;
  }
  return result;
}

/**
 * Evaluates strict War Thunder modular damage on any local tank (player, target, or training bot).
 * Destruction happens ONLY via:
 *   1) aliveCrew < minCrewToOperate (default 2)
 *   2) Non-empty AmmoRack reaches red/black (hp <= 30 && shells > 0)
 */
export function evaluateLocalImpact(
  target: {
    tankId?: TankId;
    nickname: string;
    x: number;
    y: number;
    hullAngle: number;
    turretAngle: number;
    turretLevel: 1 | 2;
    alive: boolean;
    turretBlown: boolean;
    onFire: boolean;
    respawnTimer: number;
    minCrewToOperate: number;
    crew: CrewState;
    modules: ModuleState;
    ammoRacks: AmmoRackSlot[];
  },
  hitX: number,
  hitY: number,
  hitNormalX: number,
  hitNormalY: number,
  projAngle: number,
  shellType: ShellType,
  attackerNickname: string,
  isOutgoing: boolean
): HitCamReport {
  const spec = getVehicleSpec(target.tankId);
  const hitboxes = getVehicleHitboxes(target.tankId);
  const cosH = Math.cos(-target.hullAngle);
  const sinH = Math.sin(-target.hullAngle);
  const dx = hitX - target.x;
  const dy = hitY - target.y;
  const localX = dx * cosH - dy * sinH;
  const localY = dx * sinH + dy * cosH;

  const tPivotX = target.x + Math.cos(target.hullAngle) * spec.turretOffsetX;
  const tPivotY = target.y + Math.sin(target.hullAngle) * spec.turretOffsetX;

  const dirX = Math.cos(projAngle);
  const dirY = Math.sin(projAngle);

  const nLen = Math.hypot(hitNormalX, hitNormalY) || 1;
  const nx = hitNormalX / nLen;
  const ny = hitNormalY / nLen;
  const dot = Math.max(0.08, Math.min(1, -(dirX * nx + dirY * ny)));
  const impactAngleDeg = Math.round(((Math.acos(dot) * 180) / Math.PI) * 10) / 10;

  let plateName = 'Борт корпуса';
  let baseArmor = spec.hullArmor.side;
  let slopeBonus = 1.0;
  if (Math.abs(localX) > Math.abs(localY) * 1.45) {
    if (localX > 0) {
      plateName = spec.id === 'bt5' ? 'Наклонная ВЛД корпуса' : 'ВЛД корпуса';
      baseArmor = spec.hullArmor.front;
      slopeBonus = spec.hullArmor.frontSlopeMult;
    } else {
      plateName = 'Корма корпуса';
      baseArmor = spec.hullArmor.rear;
    }
  } else {
    plateName = localY > 0 ? 'Правый борт' : 'Левый борт';
    baseArmor = spec.hullArmor.side;
  }

  const turretLocalAngle = normalizeAngle(target.turretAngle - target.hullAngle);
  if (Math.hypot(localX - spec.turretOffsetX, localY) < 16.5 && !target.turretBlown) {
    const tDiff = Math.abs(normalizeAngle(Math.atan2(localY, localX - spec.turretOffsetX) - turretLocalAngle));
    if (tDiff < 0.6) {
      plateName = 'Маска орудия';
      baseArmor = target.turretLevel === 2 ? spec.turretArmor.mantletTop : spec.turretArmor.mantletStock;
      slopeBonus = 1.0;
    } else {
      plateName = target.turretLevel === 2 ? spec.topTurretLabel : spec.stockTurretLabel;
      baseArmor = target.turretLevel === 2 ? spec.turretArmor.top : spec.turretArmor.stock;
      slopeBonus = 1.0;
    }
  }

  const effectiveArmor = Math.round(((baseArmor * slopeBonus) / dot) * 10) / 10;
  const pen = SHELL_SPECS[shellType].penetrationMm;
  const damagedModules: Array<{ id: string; label: string; hpAfter: number }> = [];
  const pushDmg = (id: string, label: string, hpAfter: number) => {
    const existing = damagedModules.find((d) => d.id === id);
    if (existing) existing.hpAfter = hpAfter;
    else damagedModules.push({ id, label, hpAfter });
  };

  let outcome: HitCamReport['outcome'] = 'non_pen';
  let detonatedRackId: string | null = null;
  let fireStarted = false;

  // 1. Check external rotating track colliders
  const rayStartX = hitX - dirX * 14;
  const rayStartY = hitY - dirY * 14;
  const rayEndX = hitX + dirX * (shellType === 'of240' ? 18 : 82);
  const rayEndY = hitY + dirY * (shellType === 'of240' ? 18 : 82);

  for (const box of hitboxes.hull) {
    if (!box.isTrack) continue;
    const hitTrack = segmentIntersectsOBB(rayStartX, rayStartY, rayEndX, rayEndY, {
      x: target.x + box.x * Math.cos(target.hullAngle) - box.y * Math.sin(target.hullAngle),
      y: target.y + box.x * Math.sin(target.hullAngle) + box.y * Math.cos(target.hullAngle),
      angle: target.hullAngle,
      halfL: box.halfL,
      halfW: box.halfW,
    });
    if (hitTrack) {
      const key = box.id as 'track_l' | 'track_r';
      target.modules[key] = Math.max(0, target.modules[key] - (shellType === 'of240' ? 105 : 75));
      pushDmg(key, box.label, target.modules[key]);
      if (shellType === 'of240') plateName = box.label;
    }
  }

  // 2. HE Blast vs AP/APCR Penetration
  if (shellType === 'of240') {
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
  } else if (pen < effectiveArmor) {
    outcome = 'non_pen';
  } else {
    outcome = 'penetration';
    const isAPHE = shellType === 'br240';
    const rayAngles = isAPHE ? [0, -0.34, -0.17, 0.17, 0.34] : [0, -0.11, 0.11];
    const rayLen = isAPHE ? 58 : 74;

    for (const offsetAng of rayAngles) {
      const a = projAngle + offsetAng;
      const rx2 = hitX + Math.cos(a) * rayLen;
      const ry2 = hitY + Math.sin(a) * rayLen;
      const scale = offsetAng === 0 ? 1.0 : isAPHE ? 0.62 : 0.42;

      for (const box of hitboxes.hull) {
        if (box.isTrack) continue;
        const wx = target.x + box.x * Math.cos(target.hullAngle) - box.y * Math.sin(target.hullAngle);
        const wy = target.y + box.x * Math.sin(target.hullAngle) + box.y * Math.cos(target.hullAngle);
        if (
          segmentIntersectsOBB(hitX, hitY, rx2, ry2, {
            x: wx,
            y: wy,
            angle: target.hullAngle,
            halfL: box.halfL,
            halfW: box.halfW,
          })
        ) {
          const key = box.id as keyof ModuleState;
          const baseDmg = box.isAmmoRack ? 78 : box.id === 'engine' || box.id === 'fuel_tank' ? 76 : 70;
          target.modules[key] = Math.max(0, target.modules[key] - Math.round(baseDmg * scale));
          pushDmg(key, box.label, target.modules[key]);

          if (box.isAmmoRack) {
            const rack = target.ammoRacks.find((r) => r.id === box.id);
            if (rack) rack.hp = target.modules[key];
            if (!target.onFire && Math.random() < 0.45) {
              target.onFire = true;
              fireStarted = true;
            }
          }
          if ((box.id === 'engine' || box.id === 'fuel_tank') && !target.onFire) {
            const chance = box.id === 'fuel_tank' ? 0.78 : 0.58;
            if (Math.random() < chance || target.modules[key] <= 34) {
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
          if (
            segmentIntersectsOBB(hitX, hitY, rx2, ry2, {
              x: wx,
              y: wy,
              angle: target.turretAngle,
              halfL: box.halfL,
              halfW: box.halfW,
            })
          ) {
            const key = box.id as keyof ModuleState;
            const baseDmg = box.isAmmoRack ? 80 : 72;
            target.modules[key] = Math.max(0, target.modules[key] - Math.round(baseDmg * scale));
            pushDmg(key, box.label, target.modules[key]);
            if (box.isAmmoRack) {
              const rack = target.ammoRacks.find((r) => r.id === box.id);
              if (rack) rack.hp = target.modules[key];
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
        if (segmentIntersectsCircle(hitX, hitY, rx2, ry2, wx, wy, crew.r)) {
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
        detonatedRackId = rack.id;
        outcome = 'ammo_rack';
        break;
      }
    }

    // STRICT DESTRUCTION 2: Crew alive < minCrewToOperate (default 2)
    if (target.alive && countAliveCrew(target.crew) < target.minCrewToOperate) {
      target.alive = false;
      target.onFire = false;
      target.respawnTimer = 4.5;
      outcome = 'crew_ko';
    }
  }

  return {
    id: `${Date.now()}_${Math.random()}`,
    timestamp: Date.now(),
    tankId: spec.id,
    targetNickname: target.nickname,
    attackerNickname,
    shellType,
    plateName,
    baseArmor,
    effectiveArmor,
    impactAngleDeg,
    penetration: pen,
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
    isOutgoing,
  };
}
