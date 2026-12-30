import React, { useEffect, useRef } from 'react';
import { AmmoRackSlot, getVehicleSpec, HitCamReport, ModuleState, SHELL_SPECS } from '../game/types';
import { getVehicleHitboxes, moduleStatusColor } from '../game/physics';

interface HitCamPanelProps {
  report: HitCamReport | null;
}

const OUTCOME_LABELS: Record<HitCamReport['outcome'], { text: string; color: string }> = {
  ricochet: { text: 'РИКОШЕТ', color: '#38BDF8' },
  non_pen: { text: 'НЕПРОБИТИЕ', color: '#CBD5E1' },
  penetration: { text: 'ПРОБИТИЕ', color: '#E59C3C' },
  he_blast: { text: 'ФУГАСНЫЙ ВЗРЫВ', color: '#F97316' },
  crew_ko: { text: 'ЭКИПАЖ ВЫВЕДЕН', color: '#EF4444' },
  ammo_rack: { text: 'ДЕТОНАЦИЯ БК!', color: '#EF4444' },
};

function drawAmmoRackShells(
  ctx: CanvasRenderingContext2D,
  rack: AmmoRackSlot,
  x: number,
  y: number,
  halfL: number,
  halfW: number,
  sc: number,
  detonated: boolean
) {
  const rx = (x - halfL) * sc;
  const ry = (y - halfW) * sc;
  const rw = halfL * 2 * sc;
  const rh = halfW * 2 * sc;

  ctx.fillStyle = detonated ? 'rgba(239,68,68,0.65)' : 'rgba(28,31,26,0.9)';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = detonated ? '#FCA5A5' : moduleStatusColor(rack.hp);
  ctx.lineWidth = detonated ? 1.8 : 1.0;
  ctx.strokeRect(rx, ry, rw, rh);

  // Draw individual physical shells inside the rack
  const cols = rack.inTurret ? 3 : 6;
  const rows = Math.max(1, Math.ceil(rack.capacity / cols));
  const cellW = (rw - 3) / cols;
  const cellH = (rh - 3) / rows;
  for (let i = 0; i < rack.capacity; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const sx = rx + 1.5 + col * cellW;
    const sy = ry + 1.5 + row * cellH;
    const filled = i < rack.shells;
    if (filled) {
      ctx.fillStyle = detonated ? '#FFFFFF' : rack.hp <= 34 ? '#EF4444' : rack.hp <= 69 ? '#EAB308' : '#E59C3C';
      ctx.fillRect(sx + 0.5, sy + 0.5, Math.max(1.5, cellW - 1.2), Math.max(1.5, cellH - 1.2));
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx + 0.5, sy + 0.5, Math.max(1.5, cellW - 1.2), Math.max(1.5, cellH - 1.2));
    }
  }
}

export const HitCamPanel: React.FC<HitCamPanelProps> = ({ report }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !report) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0F120E';
    ctx.fillRect(0, 0, w, h);

    const spec = getVehicleSpec(report.tankId);
    const hitboxes = getVehicleHitboxes(report.tankId);
    const cx = w / 2;
    const cy = h / 2 + 2;
    const sc = spec.id === 'bt5' ? 1.85 : 2.45;
    const damagedMap = new Map(report.damagedModules.map((d) => [d.id, d.hpAfter]));
    const modState = report.moduleState;
    const crewState = report.crewState;

    const getModHp = (id: string) => {
      if (damagedMap.has(id)) return damagedMap.get(id)!;
      if (modState && id in modState) return modState[id as keyof ModuleState];
      return 100;
    };
    const getCrewHp = (id: 'driver' | 'gunner' | 'commander_loader') => {
      if (damagedMap.has(id)) return damagedMap.get(id)!;
      if (crewState) return crewState[id];
      return 100;
    };

    ctx.save();
    ctx.translate(cx, cy);

    // Hull OBB wireframe (facing right)
    ctx.strokeStyle = 'rgba(200, 196, 184, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-spec.obbHalfLength * sc, -spec.obbHalfWidth * sc, spec.obbHalfLength * 2 * sc, spec.obbHalfWidth * 2 * sc);

    // Hull modules + tracks + hull ammo racks
    for (const box of hitboxes.hull) {
      if (box.isAmmoRack && report.ammoRacks) {
        const rack = report.ammoRacks.find((r) => r.id === box.id);
        if (rack) {
          drawAmmoRackShells(ctx, rack, box.x, box.y, box.halfL, box.halfW, sc, report.detonatedRackId === rack.id);
          continue;
        }
      }
      const hp = getModHp(box.id);
      const isHit = damagedMap.has(box.id);
      ctx.fillStyle = isHit ? moduleStatusColor(hp) : box.isTrack ? 'rgba(92,102,84,0.42)' : 'rgba(130,148,118,0.28)';
      ctx.fillRect((box.x - box.halfL) * sc, (box.y - box.halfW) * sc, box.halfL * 2 * sc, box.halfW * 2 * sc);
      ctx.strokeStyle = isHit ? '#ECE8DC' : 'rgba(236,232,220,0.35)';
      ctx.lineWidth = isHit ? 1.2 : 0.8;
      ctx.strokeRect((box.x - box.halfL) * sc, (box.y - box.halfW) * sc, box.halfL * 2 * sc, box.halfW * 2 * sc);
    }

    // Turret modules & crew rotated to turretLocalAngle around vehicle's turret ring offset
    ctx.save();
    ctx.translate(spec.turretOffsetX * sc, 0);
    ctx.rotate(report.turretLocalAngle || 0);
    ctx.strokeStyle = 'rgba(236, 232, 220, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5 * sc, 0, Math.PI * 2);
    ctx.stroke();

    for (const box of hitboxes.turret) {
      if (box.isAmmoRack && report.ammoRacks) {
        const rack = report.ammoRacks.find((r) => r.id === box.id);
        if (rack) {
          drawAmmoRackShells(ctx, rack, box.x, box.y, box.halfL, box.halfW, sc, report.detonatedRackId === rack.id);
          continue;
        }
      }
      const hp = getModHp(box.id);
      const isHit = damagedMap.has(box.id);
      ctx.fillStyle = isHit ? moduleStatusColor(hp) : 'rgba(130,148,118,0.3)';
      ctx.fillRect((box.x - box.halfL) * sc, (box.y - box.halfW) * sc, box.halfL * 2 * sc, box.halfW * 2 * sc);
      ctx.strokeStyle = isHit ? '#ECE8DC' : 'rgba(236,232,220,0.35)';
      ctx.strokeRect((box.x - box.halfL) * sc, (box.y - box.halfW) * sc, box.halfL * 2 * sc, box.halfW * 2 * sc);
    }

    for (const crew of hitboxes.crew.filter((c) => c.inTurret)) {
      const hp = getCrewHp(crew.id);
      const isHit = damagedMap.has(crew.id);
      ctx.fillStyle = hp <= 0 ? '#18181B' : isHit ? moduleStatusColor(hp) : 'rgba(120,168,110,0.55)';
      ctx.beginPath();
      ctx.arc(crew.x * sc, crew.y * sc, crew.r * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hp <= 0 ? '#EF4444' : '#ECE8DC';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Hull crew (driver)
    for (const crew of hitboxes.crew.filter((c) => !c.inTurret)) {
      const hp = getCrewHp(crew.id);
      const isHit = damagedMap.has(crew.id);
      ctx.fillStyle = hp <= 0 ? '#18181B' : isHit ? moduleStatusColor(hp) : 'rgba(120,168,110,0.55)';
      ctx.beginPath();
      ctx.arc(crew.x * sc, crew.y * sc, crew.r * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hp <= 0 ? '#EF4444' : '#ECE8DC';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Shell trajectory & spall cone
    const ix = Math.max(-spec.obbHalfLength, Math.min(spec.obbHalfLength, report.localX)) * sc;
    const iy = Math.max(-spec.obbHalfWidth, Math.min(spec.obbHalfWidth, report.localY)) * sc;
    const shellColor = SHELL_SPECS[report.shellType].color;
    const inDirX = Math.cos(report.shellAngle);
    const inDirY = Math.sin(report.shellAngle);

    ctx.strokeStyle = shellColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ix - inDirX * 36, iy - inDirY * 36);
    ctx.lineTo(ix, iy);
    ctx.stroke();

    if (report.outcome === 'ricochet') {
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.lineTo(ix + inDirX * 26, iy - inDirY * 26);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (report.outcome !== 'non_pen') {
      const coneSpread = report.shellType === 'br240p' ? 0.16 : 0.42;
      const coneLen = report.shellType === 'of240' ? 28 : 48;
      ctx.fillStyle = `${shellColor}44`;
      ctx.beginPath();
      ctx.moveTo(ix, iy);
      ctx.arc(ix, iy, coneLen, report.shellAngle - coneSpread, report.shellAngle + coneSpread);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ix, iy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [report]);

  if (!report) return null;
  const meta = OUTCOME_LABELS[report.outcome];

  return (
    <div className="w-[286px] bg-[#141612]/96 border border-[#3B4235] p-3 pointer-events-none select-none">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#2A2F26]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-sm font-bold tracking-wider whitespace-nowrap" style={{ color: meta.color }}>
            {meta.text}
          </span>
          {report.fireStarted && (
            <span className="text-[11px] font-mono font-bold text-[#F97316] whitespace-nowrap">
              · ПОЖАР
            </span>
          )}
        </div>
        <span className="text-[11px] font-mono text-[#9BA192] truncate">
          {report.isOutgoing ? report.targetNickname : 'ПО НАМ'}
        </span>
      </div>

      <canvas ref={canvasRef} width={260} height={134} className="w-full h-[134px] mt-2 border border-[#2A2F26]" />

      <div className="mt-2 space-y-1 text-[11px] font-mono tabular-nums text-[#C8C4B8]">
        <div className="flex justify-between">
          <span className="text-[#9BA192]">{report.plateName}</span>
          <span>
            {report.baseArmor} → {report.effectiveArmor} мм
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#9BA192]">Угол / Пробитие</span>
          <span>
            {report.impactAngleDeg}° · {report.penetration} мм
          </span>
        </div>
      </div>

      {report.damagedModules.length > 0 && (
        <div className="mt-2 pt-2 border-t border-[#2A2F26] flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px]">
          {report.damagedModules.slice(0, 5).map((m) => (
            <span
              key={m.id}
              style={{
                color: m.hpAfter <= 0 ? '#A1A1AA' : m.hpAfter <= 34 ? '#EF4444' : m.hpAfter <= 69 ? '#EAB308' : '#4ADE80',
              }}
            >
              {m.hpAfter <= 0 ? `${m.label} (вывед.)` : m.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
