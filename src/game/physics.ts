import { AmmoRackSlot, T26_SPECS } from './types';

export interface OBB {
  x: number;
  y: number;
  angle: number;
  halfL: number;
  halfW: number;
}

export interface MTV {
  collided: boolean;
  nx: number; // points from B to A
  ny: number;
  depth: number;
  contactX: number;
  contactY: number;
}

export interface MassPhysicsBody {
  x: number;
  y: number;
  hullAngle: number;
  halfL: number;
  halfW: number;
  mass: number;
  speed: number; // forward scalar speed along hullAngle (0 for wrecks)
  vx: number; // residual push/slide velocity X
  vy: number; // residual push/slide velocity Y
  angVel: number; // angular velocity (rad/s) from off-center impacts
  isWreck?: boolean;
  isImmobilized?: boolean;
}

export interface CollisionOutcome {
  collided: boolean;
  aBlockedByHeavier: boolean;
  bBlockedByHeavier: boolean;
  nx: number;
  ny: number;
  depth: number;
}

export interface LocalBoxHitbox {
  id: string;
  label: string;
  x: number; // center in hull-local or turret-local px (facing +X)
  y: number;
  halfL: number;
  halfW: number;
  inTurret?: boolean;
  isTrack?: boolean;
  isAmmoRack?: boolean;
}

export interface LocalCircleHitbox {
  id: 'driver' | 'gunner' | 'commander_loader';
  label: string;
  shortLabel: string;
  x: number;
  y: number;
  r: number;
  inTurret?: boolean;
}

/**
 * Exact T-26 rotating local hitboxes (facing +X right, scaled 0.85 from 89x47 sprite).
 * Used identically by collision detection, ballistics, X-Ray (O), and Hit-Cam.
 */
export const T26_HULL_HITBOXES: LocalBoxHitbox[] = [
  // External side tracks (outer colliders)
  { id: 'track_l', label: 'Левая гусеница', x: 0, y: -16.8, halfL: 36.8, halfW: 3.4, isTrack: true },
  { id: 'track_r', label: 'Правая гусеница', x: 0, y: 16.8, halfL: 36.8, halfW: 3.4, isTrack: true },
  // Powerplant, fuel tank & drivetrain
  { id: 'engine', label: 'Двигатель', x: -22.5, y: 0, halfL: 7.5, halfW: 6.2 },
  { id: 'fuel_tank', label: 'Топливный бак', x: -19.5, y: -9.8, halfL: 5.5, halfW: 3.2 },
  { id: 'transmission', label: 'Трансмиссия', x: 26.5, y: 0, halfL: 4.5, halfW: 7.0 },
  // Physical hull sponson ammo racks
  { id: 'ammo_rack_l', label: 'БК левый борт', x: -5, y: -10.5, halfL: 7.4, halfW: 2.8, isAmmoRack: true },
  { id: 'ammo_rack_r', label: 'БК правый борт', x: -5, y: 10.5, halfL: 7.4, halfW: 2.8, isAmmoRack: true },
];

export const T26_TURRET_HITBOXES: LocalBoxHitbox[] = [
  { id: 'turret_drive', label: 'Привод башни', x: -0.5, y: 0, halfL: 6.4, halfW: 6.8, inTurret: true },
  { id: 'breech', label: 'Казённик орудия', x: 3.5, y: 0, halfL: 4.8, halfW: 3.4, inTurret: true },
  { id: 'barrel', label: 'Ствол', x: 20.0, y: 0, halfL: 12.0, halfW: 1.8, inTurret: true },
  { id: 'ammo_rack_turret', label: 'БК башни', x: -8.5, y: 0, halfL: 3.2, halfW: 5.6, inTurret: true, isAmmoRack: true },
];

export const T26_CREW_HITBOXES: LocalCircleHitbox[] = [
  { id: 'driver', label: 'Мехвод', shortLabel: 'М', x: 15.0, y: 5.8, r: 3.8 },
  { id: 'gunner', label: 'Наводчик', shortLabel: 'Н', x: -2.0, y: 5.4, r: 3.6, inTurret: true },
  { id: 'commander_loader', label: 'Командир / Заряж.', shortLabel: 'К', x: -2.0, y: -5.4, r: 3.6, inTurret: true },
];

/**
 * Exact BT-5 rotating local hitboxes (facing +X right, hull OBB 112x45 px -> halfL: 56, halfW: 22.5).
 * Turret ring sits forward of geometric center (turretOffsetX = +8.5 px) ahead of the M-5 engine deck & wide MTO grilles.
 */
export const BT5_HULL_HITBOXES: LocalBoxHitbox[] = [
  // External Christie tracks
  { id: 'track_l', label: 'Левая гусеница', x: 0, y: -19.2, halfL: 55.0, halfW: 3.4, isTrack: true },
  { id: 'track_r', label: 'Правая гусеница', x: 0, y: 19.2, halfL: 55.0, halfW: 3.4, isTrack: true },
  // Rear M-5 engine, fuel tanks & rear transmission
  { id: 'engine', label: 'Двигатель М-5', x: -24.5, y: 0, halfL: 12.0, halfW: 9.0 },
  { id: 'fuel_tank', label: 'Топливные баки', x: -8.0, y: -11.5, halfL: 7.5, halfW: 3.6 },
  { id: 'transmission', label: 'Трансмиссия', x: -43.0, y: 0, halfL: 6.5, halfW: 9.0 },
  // Hull sponson ammo racks
  { id: 'ammo_rack_l', label: 'БК левый борт', x: 10.5, y: -12.0, halfL: 9.0, halfW: 3.1, isAmmoRack: true },
  { id: 'ammo_rack_r', label: 'БК правый борт', x: 10.5, y: 12.0, halfL: 9.0, halfW: 3.1, isAmmoRack: true },
];

export const BT5_TURRET_HITBOXES: LocalBoxHitbox[] = [
  { id: 'turret_drive', label: 'Привод башни', x: -0.5, y: 0, halfL: 7.0, halfW: 7.2, inTurret: true },
  { id: 'breech', label: 'Казённик орудия', x: 4.5, y: 0, halfL: 5.2, halfW: 3.6, inTurret: true },
  { id: 'barrel', label: 'Ствол', x: 24.0, y: 0, halfL: 13.5, halfW: 1.9, inTurret: true },
  // Elongated turret rear bustle rack
  { id: 'ammo_rack_turret', label: 'БК кормы башни', x: -11.0, y: 0, halfL: 4.6, halfW: 5.8, inTurret: true, isAmmoRack: true },
];

export const BT5_CREW_HITBOXES: LocalCircleHitbox[] = [
  { id: 'driver', label: 'Мехвод', shortLabel: 'М', x: 35.0, y: 0, r: 4.2 },
  { id: 'gunner', label: 'Наводчик', shortLabel: 'Н', x: -1.5, y: 5.6, r: 3.8, inTurret: true },
  { id: 'commander_loader', label: 'Командир / Заряж.', shortLabel: 'К', x: -1.5, y: -5.6, r: 3.8, inTurret: true },
];

export function getVehicleHitboxes(tankId?: string | null) {
  if (tankId === 'bt5') {
    return {
      hull: BT5_HULL_HITBOXES,
      turret: BT5_TURRET_HITBOXES,
      crew: BT5_CREW_HITBOXES,
    };
  }
  return {
    hull: T26_HULL_HITBOXES,
    turret: T26_TURRET_HITBOXES,
    crew: T26_CREW_HITBOXES,
  };
}

export function createInitialAmmoRacks(totalShells: number): AmmoRackSlot[] {
  let remaining = Math.max(0, Math.min(T26_SPECS.maxAmmo, Math.floor(totalShells)));
  const capTurret = 12;
  const capLeft = 18;
  const capRight = 18;

  // Fill hull racks cleanly first (or distribute realistically)
  const turret = Math.min(capTurret, Math.floor(remaining * 0.28));
  remaining -= turret;
  const left = Math.min(capLeft, Math.ceil(remaining / 2));
  remaining -= left;
  const right = Math.min(capRight, remaining);

  return [
    { id: 'ammo_rack_l', label: 'БК левый борт', hp: 100, shells: left, capacity: capLeft, inTurret: false },
    { id: 'ammo_rack_r', label: 'БК правый борт', hp: 100, shells: right, capacity: capRight, inTurret: false },
    { id: 'ammo_rack_turret', label: 'БК башни', hp: 100, shells: turret, capacity: capTurret, inTurret: true },
  ];
}

export function consumeShellFromRacks(racks: AmmoRackSlot[]): boolean {
  // Consume ready rack in turret first, then right hull rack, then left hull rack
  const order: Array<AmmoRackSlot['id']> = ['ammo_rack_turret', 'ammo_rack_r', 'ammo_rack_l'];
  for (const id of order) {
    const r = racks.find((x) => x.id === id);
    if (r && r.shells > 0) {
      r.shells--;
      return true;
    }
  }
  return false;
}

export function getOBBCorners(obb: OBB): Array<{ x: number; y: number }> {
  const c = Math.cos(obb.angle);
  const s = Math.sin(obb.angle);
  const lx = obb.halfL;
  const ly = obb.halfW;
  return [
    { x: obb.x + lx * c - ly * s, y: obb.y + lx * s + ly * c },
    { x: obb.x + lx * c + ly * s, y: obb.y + lx * s - ly * c },
    { x: obb.x - lx * c + ly * s, y: obb.y - lx * s - ly * c },
    { x: obb.x - lx * c - ly * s, y: obb.y - lx * s + ly * c },
  ];
}

/**
 * Exact SAT (Separating Axis Theorem) OBB vs OBB intersection test.
 * Returns minimum translation vector (nx, ny) pointing from B to A and world-space contact point.
 */
export function testOBBCollision(a: OBB, b: OBB): MTV {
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
  let bestAxisX = 1;
  let bestAxisY = 0;

  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const proj = p.x * axis.x + p.y * axis.y;
      if (proj < minA) minA = proj;
      if (proj > maxA) maxA = proj;
    }

    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const proj = p.x * axis.x + p.y * axis.y;
      if (proj < minB) minB = proj;
      if (proj > maxB) maxB = proj;
    }

    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) {
      return { collided: false, nx: 0, ny: 0, depth: 0, contactX: 0, contactY: 0 };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxisX = axis.x;
      bestAxisY = axis.y;
    }
  }

  // Ensure normal points from B to A
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  if (dx * bestAxisX + dy * bestAxisY < 0) {
    bestAxisX = -bestAxisX;
    bestAxisY = -bestAxisY;
  }

  // Estimate contact point from deepest penetrating corners along the collision normal
  const eps = 1.5;
  let minProjA = Infinity;
  for (const p of cornersA) {
    const pr = p.x * bestAxisX + p.y * bestAxisY;
    if (pr < minProjA) minProjA = pr;
  }
  const supA = cornersA.filter((p) => p.x * bestAxisX + p.y * bestAxisY <= minProjA + eps);

  let maxProjB = -Infinity;
  for (const p of cornersB) {
    const pr = p.x * bestAxisX + p.y * bestAxisY;
    if (pr > maxProjB) maxProjB = pr;
  }
  const supB = cornersB.filter((p) => p.x * bestAxisX + p.y * bestAxisY >= maxProjB - eps);

  const avgA = supA.reduce((acc, p) => ({ x: acc.x + p.x / supA.length, y: acc.y + p.y / supA.length }), { x: 0, y: 0 });
  const avgB = supB.reduce((acc, p) => ({ x: acc.x + p.x / supB.length, y: acc.y + p.y / supB.length }), { x: 0, y: 0 });

  const contactX = (avgA.x + avgB.x) * 0.5;
  const contactY = (avgA.y + avgB.y) * 0.5;

  return { collided: true, nx: bestAxisX, ny: bestAxisY, depth: minOverlap, contactX, contactY };
}

/**
 * Mass-based SAT OBB collision resolution with ground friction and off-center torque.
 * - If massA < massB: A stops against heavier B (full MTV on A, velocity into B zeroed).
 * - If massA >= massB: A pushes B with MTV & impulse distributed by massA / (massA + massB).
 * - Off-center contact point induces realistic angular velocity (hull pivot/turn).
 */
export function resolveMassOBBCollision(
  a: MassPhysicsBody,
  b: MassPhysicsBody,
  options?: { moveB?: boolean }
): CollisionOutcome {
  const moveB = options?.moveB !== false;
  const mtv = testOBBCollision(
    { x: a.x, y: a.y, angle: a.hullAngle, halfL: a.halfL, halfW: a.halfW },
    { x: b.x, y: b.y, angle: b.hullAngle, halfL: b.halfL, halfW: b.halfW }
  );
  if (!mtv.collided) {
    return { collided: false, aBlockedByHeavier: false, bBlockedByHeavier: false, nx: 0, ny: 0, depth: 0 };
  }

  const nx = mtv.nx; // points from B -> A
  const ny = mtv.ny;
  const mA = Math.max(0.1, a.mass);
  const mB = Math.max(0.1, b.mass);

  // Full world velocity vectors
  const aDirX = Math.cos(a.hullAngle);
  const aDirY = Math.sin(a.hullAngle);
  const bDirX = Math.cos(b.hullAngle);
  const bDirY = Math.sin(b.hullAngle);
  const vAx = (a.isWreck ? 0 : aDirX * a.speed) + a.vx;
  const vAy = (a.isWreck ? 0 : aDirY * a.speed) + a.vy;
  const vBx = (b.isWreck ? 0 : bDirX * b.speed) + b.vx;
  const vBy = (b.isWreck ? 0 : bDirY * b.speed) + b.vy;

  // Closing speed along normal (positive means approaching each other)
  const relVx = vAx - vBx;
  const relVy = vAy - vBy;
  const closing = -(relVx * nx + relVy * ny);

  const inertiaA = (mA * (a.halfL * a.halfL + a.halfW * a.halfW)) / 3;
  const inertiaB = (mB * (b.halfL * b.halfL + b.halfW * b.halfW)) / 3;

  const rAx = mtv.contactX - a.x;
  const rAy = mtv.contactY - a.y;
  const rBx = mtv.contactX - b.x;
  const rBy = mtv.contactY - b.y;

  const applyTorque = (body: MassPhysicsBody, rx: number, ry: number, fx: number, fy: number, inertia: number) => {
    const torque = rx * fy - ry * fx;
    const maxDelta = body.isWreck ? 1.4 : 0.9;
    const deltaW = Math.max(-maxDelta, Math.min(maxDelta, (torque / Math.max(1, inertia)) * 0.65));
    body.angVel = Math.max(-1.6, Math.min(1.6, body.angVel + deltaW));
  };

  let aBlockedByHeavier = false;
  let bBlockedByHeavier = false;

  if (!moveB) {
    // Client-side prediction against authoritative remote tank: only displace A
    if (mA < mB) {
      aBlockedByHeavier = true;
      a.x += nx * mtv.depth;
      a.y += ny * mtv.depth;
      const fwdIntoB = aDirX * (-nx) + aDirY * (-ny);
      if (fwdIntoB > 0.1 && a.speed > 0) a.speed = 0;
      else if (fwdIntoB < -0.1 && a.speed < 0) a.speed = 0;
      a.vx = 0;
      a.vy = 0;
    } else {
      const shareA = mB / (mA + mB);
      a.x += nx * mtv.depth * shareA;
      a.y += ny * mtv.depth * shareA;
      const frictionSlow = b.isWreck ? 0.78 : 0.84;
      a.speed *= 1 - (1 - frictionSlow) * (mB / (mA + mB)) * 1.4;
      if (closing > 5) {
        applyTorque(a, rAx, rAy, nx * closing * mB * 0.08, ny * closing * mB * 0.08, inertiaA);
      }
    }
    return { collided: true, aBlockedByHeavier, bBlockedByHeavier, nx, ny, depth: mtv.depth };
  }

  // Full two-body resolution with mass ratios
  if (mA < mB && !a.isWreck) {
    // A is lighter than B -> A stops completely against B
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
    if (closing > 10) {
      applyTorque(a, rAx, rAy, nx * closing * mA * 0.12, ny * closing * mA * 0.12, inertiaA);
    }
  } else if (mB < mA && !b.isWreck) {
    // B is lighter than A -> B stops completely against A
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
    if (closing > 10) {
      applyTorque(b, rBx, rBy, -nx * closing * mB * 0.12, -ny * closing * mB * 0.12, inertiaB);
    }
  } else if (a.isWreck && !b.isWreck && mB < mA) {
    // Wreck A is heavier than live tank B -> B stops against wreck
    bBlockedByHeavier = true;
    b.x -= nx * mtv.depth;
    b.y -= ny * mtv.depth;
    const fwdIntoA = bDirX * nx + bDirY * ny;
    if (fwdIntoA > 0.1 && b.speed > 0) b.speed = 0;
    else if (fwdIntoA < -0.1 && b.speed < 0) b.speed = 0;
    b.vx = 0;
    b.vy = 0;
  } else if (b.isWreck && !a.isWreck && mA < mB) {
    // Wreck B is heavier than live tank A -> A stops against wreck
    aBlockedByHeavier = true;
    a.x += nx * mtv.depth;
    a.y += ny * mtv.depth;
    const fwdIntoB = aDirX * (-nx) + aDirY * (-ny);
    if (fwdIntoB > 0.1 && a.speed > 0) a.speed = 0;
    else if (fwdIntoB < -0.1 && a.speed < 0) a.speed = 0;
    a.vx = 0;
    a.vy = 0;
  } else {
    // Equal or heavier tank pushing another tank or wreck!
    // ratio = massA / (massA + massB) pushes B; shareA = massB / (massA + massB) backs A slightly.
    const ratioA = mA / (mA + mB); // fraction applied to B
    const ratioB = mB / (mA + mB); // fraction applied to A

    const pushB = b.isWreck ? Math.max(0.5, ratioA) : ratioA;
    const pushA = b.isWreck ? 1 - pushB : ratioB;

    a.x += nx * mtv.depth * pushA;
    a.y += ny * mtv.depth * pushA;
    b.x -= nx * mtv.depth * pushB;
    b.y -= ny * mtv.depth * pushB;

    // Push velocity impulse inversely proportional to mass
    const impulseStrength = Math.max(0, closing);
    if (impulseStrength > 1) {
      const wreckDamp = b.isWreck || a.isWreck ? 0.62 : 0.78;
      const pushVel = impulseStrength * wreckDamp;
      b.vx -= nx * pushVel * pushB;
      b.vy -= ny * pushVel * pushB;
      a.vx += nx * pushVel * pushA * (b.isWreck ? 0.25 : 0.6);
      a.vy += ny * pushVel * pushA * (b.isWreck ? 0.25 : 0.6);

      // Off-center torque: ramming the edge realistically turns the wreck or pushed tank
      const forceMag = impulseStrength * ((mA * mB) / (mA + mB)) * (b.isWreck ? 0.16 : 0.11);
      applyTorque(b, rBx, rBy, -nx * forceMag, -ny * forceMag, inertiaB);
      applyTorque(a, rAx, rAy, nx * forceMag * 0.45, ny * forceMag * 0.45, inertiaA);
    }

    // Smooth deceleration on pusher due to resistance/locked-track ground friction
    if (!a.isWreck) {
      const dragA = (b.isWreck ? 0.24 : 0.16) * (mB / (mA + mB)) * 2.0;
      a.speed *= Math.max(0.52, 1 - dragA);
    }
    if (!b.isWreck) {
      const dragB = (a.isWreck ? 0.24 : 0.16) * (mA / (mA + mB)) * 2.0;
      b.speed *= Math.max(0.52, 1 - dragB);
    }
  }

  return { collided: true, aBlockedByHeavier, bBlockedByHeavier, nx, ny, depth: mtv.depth };
}

/**
 * Integrates push drift velocity and angular velocity with high ground friction for wrecks.
 */
export function integrateBodyDrift(body: MassPhysicsBody, dt: number, worldW: number, worldH: number) {
  body.x = Math.max(46, Math.min(worldW - 46, body.x + body.vx * dt));
  body.y = Math.max(46, Math.min(worldH - 46, body.y + body.vy * dt));
  body.hullAngle = body.hullAngle + body.angVel * dt;
  while (body.hullAngle > Math.PI) body.hullAngle -= Math.PI * 2;
  while (body.hullAngle < -Math.PI) body.hullAngle += Math.PI * 2;

  const linFriction = body.isWreck ? 6.8 : 4.8;
  const angFriction = body.isWreck ? 7.4 : 6.0;
  const linDamp = Math.exp(-linFriction * dt);
  const angDamp = Math.exp(-angFriction * dt);
  body.vx *= linDamp;
  body.vy *= linDamp;
  body.angVel *= angDamp;
  if (Math.abs(body.vx) < 0.4) body.vx = 0;
  if (Math.abs(body.vy) < 0.4) body.vy = 0;
  if (Math.abs(body.angVel) < 0.004) body.angVel = 0;
}

/**
 * Ray/Segment vs Oriented Bounding Box intersection (Slab method).
 * Returns earliest hit point { x, y, t, nx, ny } or null.
 */
export function segmentIntersectsOBB(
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
  let hitLocalNx = 0;
  let hitLocalNy = 0;

  // X slab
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
      hitLocalNx = nx;
      hitLocalNy = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  // Y slab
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
      hitLocalNx = 0;
      hitLocalNy = ny;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (tmin < 0 || tmin > 1) return null;

  if (hitLocalNx === 0 && hitLocalNy === 0) {
    const distX = obb.halfL - Math.abs(lx1);
    const distY = obb.halfW - Math.abs(ly1);
    if (distX < distY) hitLocalNx = lx1 >= 0 ? 1 : -1;
    else hitLocalNy = ly1 >= 0 ? 1 : -1;
  }

  // Rotate normal back to world space
  const wc = Math.cos(obb.angle);
  const ws = Math.sin(obb.angle);
  return {
    x: x1 + (x2 - x1) * tmin,
    y: y1 + (y2 - y1) * tmin,
    t: tmin,
    nx: hitLocalNx * wc - hitLocalNy * ws,
    ny: hitLocalNx * ws + hitLocalNy * wc,
  };
}

export function segmentIntersectsCircle(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
  r: number
): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return Math.hypot(cx - x1, cy - y1) <= r;
  let t = ((cx - x1) * dx + (cy - y1) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(cx - (x1 + t * dx), cy - (y1 + t * dy)) <= r;
}

export function moduleStatusColor(hp: number): string {
  if (hp <= 0) return '#18181B'; // black (destroyed / snapped track)
  if (hp <= 34) return '#EF4444'; // red (stalled engine / critical ammo rack)
  if (hp <= 69) return '#EAB308'; // yellow (damaged / degraded speed)
  return '#4ADE80'; // healthy
}
