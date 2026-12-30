import React, { useEffect, useRef, useState } from 'react';
import {
  AmmoLoadout,
  BT5_SPECS,
  CAMO_LIST,
  CamoId,
  FUTURE_VEHICLES,
  GameMode,
  getVehicleSpec,
  HangarTab,
  PlayerProfile,
  PlayerUpgrades,
  SHELL_SPECS,
  T26_MAX_AMMO,
  T26_SPECS,
  TankId,
} from '../game/types';
import { getProcessedTankSprites, saveSplitAssetsToServer } from '../game/spriteProcessor';
import {
  createInitialAmmoRacks,
  getVehicleHitboxes,
} from '../game/physics';
import { tankAudio } from '../game/audio';
import { Lock, RotateCw, Shield, Crosshair, Volume2, VolumeX, Save } from 'lucide-react';

interface HangarViewProps {
  profile: PlayerProfile;
  gameMode: GameMode;
  ammoLoadout: AmmoLoadout;
  onChangeAmmoLoadout: (next: AmmoLoadout) => void;
  onChangeMode: (mode: GameMode) => void;
  onStartBattle: () => void;
  onSelectTank: (tankId: TankId) => Promise<void>;
  onPurchaseUpgrade: (slot: 'turret' | 'engine' | 'chassis', tankId?: TankId) => Promise<void>;
  onSelectCamo: (camo: CamoId) => Promise<void>;
  onLogout: () => void;
  actionError: string | null;
  actionBusy: boolean;
}

const DEFAULT_BT5_UPGRADES: PlayerUpgrades = {
  tankId: 'bt5',
  turretLevel: 1,
  engineLevel: 1,
  chassisLevel: 1,
  camo: '4bo',
  ownedCamos: ['4bo'],
};

const MiniTankThumb: React.FC<{ tankId: TankId; camo: CamoId; turretLevel: 1 | 2; version: number }> = ({
  tankId,
  camo,
  turretLevel,
  version,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    let cancelled = false;
    getProcessedTankSprites(tankId, camo, turretLevel).then((sp) => {
      if (cancelled || !ref.current) return;
      const canvas = ref.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const scale = tankId === 'bt5' ? 0.86 : 1.02;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2;
      ctx.save();
      ctx.translate(cx, cy);
      if (tankId === 'bt5') {
        const hullX = -sp.width * 0.5 * scale;
        const hullY = -sp.height * 0.5 * scale;
        ctx.drawImage(sp.hullCanvas, hullX, hullY, sp.width * scale, sp.height * scale);
        const shiftX = (sp.hullPivotX - sp.width * 0.5) * scale;
        ctx.drawImage(
          sp.turretCanvas,
          shiftX - sp.turretPivotX * scale,
          -sp.turretPivotY * scale,
          sp.turretCanvas.width * scale,
          sp.turretCanvas.height * scale
        );
      } else {
        ctx.drawImage(
          sp.hullCanvas,
          -sp.hullPivotX * scale,
          -sp.hullPivotY * scale,
          sp.width * scale,
          sp.height * scale
        );
        ctx.drawImage(
          sp.turretCanvas,
          -sp.turretPivotX * scale,
          -sp.turretPivotY * scale,
          sp.turretCanvas.width * scale,
          sp.turretCanvas.height * scale
        );
      }
      ctx.restore();
    });
    return () => {
      cancelled = true;
    };
  }, [tankId, camo, turretLevel, version]);
  return <canvas ref={ref} width={116} height={52} className="pixelated shrink-0" />;
};

type InspectView = 'assembled' | 'hull_only' | 'xray' | 'raw';

export const HangarView: React.FC<HangarViewProps> = ({
  profile,
  gameMode,
  ammoLoadout,
  onChangeAmmoLoadout,
  onChangeMode,
  onStartBattle,
  onSelectTank,
  onPurchaseUpgrade,
  onSelectCamo,
  onLogout,
  actionError,
  actionBusy,
}) => {
  const [tab, setTab] = useState<HangarTab>('overview');
  const [inspectView, setInspectView] = useState<InspectView>('assembled');
  const [selectedFutureId, setSelectedFutureId] = useState<string | null>(null);
  const [muted, setMuted] = useState(tankAudio.muted);
  const [spriteVersion, setSpriteVersion] = useState(0);
  const [savingAssets, setSavingAssets] = useState(false);
  const [assetMsg, setAssetMsg] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeTankId: TankId = profile.selectedTank === 'bt5' ? 'bt5' : 't26';
  const activeSpec = getVehicleSpec(activeTankId);
  const t26Up: PlayerUpgrades = profile.upgradesByTank?.t26 || profile.upgrades;
  const bt5Up: PlayerUpgrades = profile.upgradesByTank?.bt5 || DEFAULT_BT5_UPGRADES;
  const activeUp = activeTankId === 'bt5' ? bt5Up : t26Up;

  const turretLevel: 1 | 2 = activeUp.turretLevel === 2 ? 2 : 1;
  const engineLevel: 1 | 2 = activeUp.engineLevel === 2 ? 2 : 1;
  const chassisLevel: 1 | 2 = activeUp.chassisLevel === 2 ? 2 : 1;
  const camo = activeUp.camo;

  useEffect(() => {
    let raf = 0;
    let disposed = false;

    getProcessedTankSprites(activeTankId, camo, turretLevel).then((sprites) => {
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const hitboxes = getVehicleHitboxes(activeTankId);

      const render = (time: number) => {
        if (disposed) return;
        const w = canvas.width;
        const h = canvas.height;
        ctx.imageSmoothingEnabled = false;

        // Hangar steel floor backdrop
        ctx.fillStyle = '#181B15';
        ctx.fillRect(0, 0, w, h);

        // Subtle concrete seam grid
        ctx.strokeStyle = 'rgba(236, 232, 220, 0.04)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx < w; gx += 48) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
        }
        for (let gy = 0; gy < h; gy += 48) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }

        // Turntable platform rings
        ctx.strokeStyle = 'rgba(212, 136, 42, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 172, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(236, 232, 220, 0.08)';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 150, 0, Math.PI * 2);
        ctx.stroke();

        // Cardinal tick marks
        ctx.strokeStyle = 'rgba(212, 136, 42, 0.45)';
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(w / 2 + Math.cos(a) * 166, h / 2 + Math.sin(a) * 166);
          ctx.lineTo(w / 2 + Math.cos(a) * 178, h / 2 + Math.sin(a) * 178);
          ctx.stroke();
        }

        const scale = activeTankId === 'bt5' ? 3.25 : 3.8;
        const hullDrawX =
          activeTankId === 'bt5' ? -sprites.width * 0.5 * scale : -sprites.hullPivotX * scale;
        const hullDrawY =
          activeTankId === 'bt5' ? -sprites.height * 0.5 * scale : -sprites.hullPivotY * scale;
        const turretShiftX =
          activeTankId === 'bt5' ? (sprites.hullPivotX - sprites.width * 0.5) * scale : 0;

        ctx.save();
        ctx.translate(w / 2, h / 2);

        if (inspectView === 'raw') {
          const rawScale = activeTankId === 'bt5' ? 3.1 : scale;
          const rw = sprites.rawPreviewCanvas.width * rawScale;
          const rh = sprites.rawPreviewCanvas.height * rawScale;
          ctx.drawImage(sprites.rawPreviewCanvas, -rw / 2, -rh / 2, rw, rh);
        } else {
          const hullAngle = -0.15;
          ctx.rotate(hullAngle);

          // Ground shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
          ctx.fillRect(
            hullDrawX + 10,
            hullDrawY + 12,
            sprites.width * scale,
            sprites.height * scale
          );

          // Hull layer (with inpainted turret ring)
          ctx.drawImage(
            sprites.hullCanvas,
            hullDrawX,
            hullDrawY,
            sprites.width * scale,
            sprites.height * scale
          );

          if (inspectView === 'assembled') {
            ctx.save();
            ctx.translate(turretShiftX, 0);
            ctx.rotate(Math.sin(time * 0.00075) * 0.65);
            ctx.drawImage(
              sprites.turretCanvas,
              -sprites.turretPivotX * scale,
              -sprites.turretPivotY * scale,
              sprites.turretCanvas.width * scale,
              sprites.turretCanvas.height * scale
            );
            ctx.restore();
          } else if (inspectView === 'xray') {
            const totalShells = ammoLoadout.br240 + ammoLoadout.br240p + ammoLoadout.of240;
            const previewRacks = createInitialAmmoRacks(totalShells);
            const hsc = scale / activeSpec.spriteScale;
            const hL = activeSpec.obbHalfLength;
            const hW = activeSpec.obbHalfWidth;
            ctx.fillStyle = 'rgba(10, 12, 9, 0.78)';
            ctx.fillRect(-hL * hsc, -hW * hsc, hL * 2 * hsc, hW * 2 * hsc);

            // Hull modules, external track colliders & physical ammo racks
            for (const box of hitboxes.hull) {
              const rx = (box.x - box.halfL) * hsc;
              const ry = (box.y - box.halfW) * hsc;
              const rw = box.halfL * 2 * hsc;
              const rh = box.halfW * 2 * hsc;

              if (box.isAmmoRack) {
                const rack = previewRacks.find((r) => r.id === box.id)!;
                ctx.fillStyle = 'rgba(28, 31, 26, 0.92)';
                ctx.fillRect(rx, ry, rw, rh);
                ctx.strokeStyle = rack.shells > 0 ? '#E59C3C' : '#52524C';
                ctx.lineWidth = 1.2;
                ctx.strokeRect(rx, ry, rw, rh);
                const cols = 6;
                const rows = Math.ceil(rack.capacity / cols);
                const cw = (rw - 4) / cols;
                const ch = (rh - 4) / rows;
                for (let i = 0; i < rack.capacity; i++) {
                  const col = i % cols;
                  const row = Math.floor(i / cols);
                  ctx.fillStyle = i < rack.shells ? '#E59C3C' : 'rgba(255,255,255,0.09)';
                  ctx.fillRect(rx + 2 + col * cw + 1, ry + 2 + row * ch + 1, cw - 2, ch - 2);
                }
                continue;
              }

              ctx.fillStyle = box.isTrack
                ? 'rgba(120, 132, 108, 0.35)'
                : box.id === 'engine'
                ? 'rgba(212, 136, 42, 0.55)'
                : box.id === 'fuel_tank'
                ? 'rgba(239, 68, 68, 0.52)'
                : 'rgba(56, 189, 248, 0.45)';
              ctx.fillRect(rx, ry, rw, rh);
              ctx.strokeStyle = '#ECE8DC';
              ctx.lineWidth = 1;
              ctx.strokeRect(rx, ry, rw, rh);
              if (box.id === 'engine' || box.id === 'transmission' || box.id === 'fuel_tank') {
                ctx.fillStyle = '#ECE8DC';
                ctx.font = 'bold 9px JetBrains Mono, monospace';
                ctx.textAlign = 'center';
                ctx.fillText(
                  box.id === 'engine' ? 'ДВ' : box.id === 'fuel_tank' ? 'ТБ' : 'ТР',
                  box.x * hsc,
                  box.y * hsc + 3
                );
              }
            }

            // Hull crew (driver)
            for (const c of hitboxes.crew.filter((cr) => !cr.inTurret)) {
              ctx.fillStyle = 'rgba(74, 222, 128, 0.72)';
              ctx.beginPath();
              ctx.arc(c.x * hsc, c.y * hsc, c.r * hsc, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ECE8DC';
              ctx.lineWidth = 1.2;
              ctx.stroke();
              ctx.fillStyle = '#141612';
              ctx.font = 'bold 11px JetBrains Mono, monospace';
              ctx.textAlign = 'center';
              ctx.fillText(c.shortLabel, c.x * hsc, c.y * hsc + 4);
            }

            // Turret modules, bustle rack & turret crew shifted to turret ring
            ctx.save();
            ctx.translate(activeSpec.turretOffsetX * hsc, 0);
            for (const box of hitboxes.turret) {
              const rx = (box.x - box.halfL) * hsc;
              const ry = (box.y - box.halfW) * hsc;
              const rw = box.halfL * 2 * hsc;
              const rh = box.halfW * 2 * hsc;
              if (box.isAmmoRack) {
                const rack = previewRacks.find((r) => r.id === box.id)!;
                ctx.fillStyle = 'rgba(28, 31, 26, 0.92)';
                ctx.fillRect(rx, ry, rw, rh);
                ctx.strokeStyle = rack.shells > 0 ? '#E59C3C' : '#52524C';
                ctx.strokeRect(rx, ry, rw, rh);
                const cols = 3;
                const rows = Math.ceil(rack.capacity / cols);
                const cw = (rw - 4) / cols;
                const ch = (rh - 4) / rows;
                for (let i = 0; i < rack.capacity; i++) {
                  const col = i % cols;
                  const row = Math.floor(i / cols);
                  ctx.fillStyle = i < rack.shells ? '#E59C3C' : 'rgba(255,255,255,0.09)';
                  ctx.fillRect(rx + 2 + col * cw + 1, ry + 2 + row * ch + 1, cw - 2, ch - 2);
                }
              } else {
                ctx.fillStyle =
                  box.id === 'turret_drive'
                    ? 'rgba(168, 85, 247, 0.38)'
                    : 'rgba(234, 179, 8, 0.45)';
                ctx.fillRect(rx, ry, rw, rh);
                ctx.strokeStyle = '#ECE8DC';
                ctx.strokeRect(rx, ry, rw, rh);
                if (box.id === 'turret_drive') {
                  ctx.fillStyle = '#ECE8DC';
                  ctx.font = 'bold 8px JetBrains Mono, monospace';
                  ctx.textAlign = 'center';
                  ctx.fillText('ПБ', box.x * hsc, box.y * hsc + 3);
                }
              }
            }
            for (const c of hitboxes.crew.filter((cr) => cr.inTurret)) {
              ctx.fillStyle = 'rgba(74, 222, 128, 0.72)';
              ctx.beginPath();
              ctx.arc(c.x * hsc, c.y * hsc, c.r * hsc, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ECE8DC';
              ctx.lineWidth = 1.2;
              ctx.stroke();
              ctx.fillStyle = '#141612';
              ctx.font = 'bold 11px JetBrains Mono, monospace';
              ctx.textAlign = 'center';
              ctx.fillText(c.shortLabel, c.x * hsc, c.y * hsc + 4);
            }
            ctx.restore();
          }
        }

        ctx.restore();
        raf = requestAnimationFrame(render);
      };

      raf = requestAnimationFrame(render);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
  }, [activeTankId, activeSpec, camo, turretLevel, inspectView, ammoLoadout, spriteVersion]);

  const toggleMute = () => {
    tankAudio.muted = !tankAudio.muted;
    setMuted(tankAudio.muted);
  };

  const armorTurret = turretLevel === 2 ? activeSpec.turretArmor.top : activeSpec.turretArmor.stock;
  const armorMantlet = turretLevel === 2 ? activeSpec.turretArmor.mantletTop : activeSpec.turretArmor.mantletStock;
  const speedVal = engineLevel === 2 ? activeSpec.speedKmh.top : activeSpec.speedKmh.stock;
  const engineHp = engineLevel === 2 ? activeSpec.engineHp.top : activeSpec.engineHp.stock;
  const selectedFuture = FUTURE_VEHICLES.find((f) => f.id === selectedFutureId) || null;

  return (
    <div className="min-h-screen flex flex-col bg-[#141612] text-[#ECE8DC]">
      {/* Clean 3-zone Top Bar */}
      <header className="flex items-center justify-between gap-8 px-6 h-16 border-b border-[#2E342A] bg-[#181B15] shrink-0">
        <span className="font-display text-xl font-bold tracking-wider text-[#ECE8DC] whitespace-nowrap shrink-0">
          Т-26 ПОЛИГОН
        </span>

        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              ['overview', 'Ангар'],
              ['research', 'Исследования'],
              ['appearance', 'Внешний вид'],
            ] as Array<[HangarTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                tankAudio.playUiClick();
                setTab(id);
              }}
              className={`h-16 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === id
                  ? 'border-[#D4882A] text-[#ECE8DC]'
                  : 'border-transparent text-[#9BA192] hover:text-[#ECE8DC]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center gap-3 text-xs font-mono tabular-nums text-[#C8C4B8]">
            <span>{profile.nickname}</span>
            <span aria-hidden="true" className="text-[#4B5245]">·</span>
            <span className="text-[#E59C3C]">{profile.xp} опыта</span>
            <span aria-hidden="true" className="text-[#4B5245]">·</span>
            <span>{profile.silver} сер.</span>
          </div>
          <button
            onClick={toggleMute}
            title={muted ? 'Включить звук' : 'Выключить звук'}
            className="p-2 text-[#9BA192] hover:text-[#ECE8DC] cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            onClick={onLogout}
            className="px-3 py-1.5 text-xs border border-[#3B4235] text-[#C8C4B8] hover:border-[#6A7360] hover:text-[#ECE8DC] whitespace-nowrap cursor-pointer"
          >
            Сменить бойца
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-6 py-6 flex flex-col gap-6">
        {actionError && (
          <div className="px-4 py-2.5 border border-[#8E3A30] bg-[#341815] text-sm text-[#F3B5AC]">
            {actionError}
          </div>
        )}

        {/* Battle launch strip always reachable */}
        <section className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-[#2E342A] bg-[#1C1F1A] px-6 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-[#9BA192] mr-1">Режим боя</span>
            <div className="flex items-center bg-[#141612] border border-[#353B30] p-1">
              <button
                onClick={() => {
                  tankAudio.playUiClick();
                  onChangeMode('training');
                }}
                className={`px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  gameMode === 'training'
                    ? 'bg-[#2C3127] text-[#ECE8DC]'
                    : 'text-[#9BA192] hover:text-[#ECE8DC]'
                }`}
              >
                Тренировочный полигон
              </button>
              <button
                onClick={() => {
                  tankAudio.playUiClick();
                  onChangeMode('multiplayer');
                }}
                className={`px-4 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  gameMode === 'multiplayer'
                    ? 'bg-[#2C3127] text-[#ECE8DC]'
                    : 'text-[#9BA192] hover:text-[#ECE8DC]'
                }`}
              >
                Чистое поле (Сеть + Боты)
              </button>
            </div>
            <span className="text-xs font-mono text-[#9BA192] tabular-nums ml-2">
              Боёв: {profile.battles} · Уничтожено: {profile.kills}
            </span>
          </div>

          <button
            onClick={() => {
              tankAudio.playUiClick();
              onStartBattle();
            }}
            className="px-10 py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] text-[#141612] font-display text-lg font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            В БОЙ!
          </button>
        </section>

        {/* Tab views */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Live T-26 Turntable */}
            <div className="lg:col-span-8 border border-[#2E342A] bg-[#181B15] p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-3xl font-bold tracking-wide text-[#ECE8DC]">
                    {activeTankId === 'bt5'
                      ? turretLevel === 2
                        ? 'БТ-5 (поручневая антенна)'
                        : 'БТ-5 (быстроходный)'
                      : `Т-26 ${turretLevel === 2 ? 'обр. 1938 г.' : 'обр. 1936 г.'}`}
                  </h2>
                  <p className="text-xs text-[#9BA192] mt-0.5">
                    {activeSpec.shortDesc}
                  </p>
                </div>

                <div className="flex items-center bg-[#141612] border border-[#353B30] p-1">
                  {(
                    [
                      ['assembled', 'В сборе'],
                      ['hull_only', 'Погон'],
                      ['xray', 'Рентген'],
                      ['raw', 'Исходник'],
                    ] as Array<[InspectView, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => setInspectView(id)}
                      className={`px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                        inspectView === id
                          ? 'bg-[#2C3127] text-[#ECE8DC]'
                          : 'text-[#9BA192] hover:text-[#ECE8DC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="my-4 flex items-center justify-center">
                <canvas
                  ref={canvasRef}
                  width={680}
                  height={370}
                  className="pixelated w-full max-w-[680px] h-auto border border-[#2A2F26]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9BA192] font-mono tabular-nums">
                <span>Камуфляж: {CAMO_LIST.find((c) => c.id === camo)?.name}</span>
                <span>
                  Управление: WASD — ход · Мышь — башня · ЛКМ — выстрел · 1/2/3 — снаряды · O — рентген · R — ремонт
                </span>
              </div>
            </div>

            {/* Specs Column */}
            <div className="lg:col-span-4 border border-[#2E342A] bg-[#1C1F1A] p-6 flex flex-col justify-between gap-6">
              <div>
                <h3 className="font-display text-xl font-semibold tracking-wide text-[#ECE8DC] pb-3 border-b border-[#2E342A]">
                  ТТХ машины
                </h3>
                <dl className="mt-4 divide-y divide-[#282D24] text-sm">
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Орудие</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">{activeSpec.gun}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Перезарядка</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">{activeSpec.reloadSec.toFixed(1)} с</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Броня корпуса (Л/Б/К)</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">
                      {activeSpec.hullArmor.front} / {activeSpec.hullArmor.side} / {activeSpec.hullArmor.rear} мм
                      {activeSpec.hullArmor.frontSlopeMult > 1 ? ' (наклон)' : ''}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Броня башни / маски</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">
                      {armorTurret} / {armorMantlet} мм
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Скорость (вперёд / назад)</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">
                      {speedVal} / {activeSpec.speedKmh.reverse} км/ч
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Двигатель / масса</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">
                      {engineHp} л.с. · {activeSpec.mass.toFixed(1)} т
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-[#9BA192]">Экипаж</dt>
                    <dd className="font-mono tabular-nums text-[#ECE8DC]">
                      {activeSpec.crewCount} чел. (КО при &lt; {activeSpec.minCrewToOperate})
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="pt-4 border-t border-[#2E342A]">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-medium text-[#C8C4B8]">Боекомплект (стеллажи БК)</h4>
                  <span className="text-xs font-mono tabular-nums text-[#E59C3C]">
                    {ammoLoadout.br240 + ammoLoadout.br240p + ammoLoadout.of240} / {T26_MAX_AMMO}
                  </span>
                </div>
                <p className="text-[11px] text-[#9BA192] mb-3">
                  Меньше снарядов в боеукладке — ниже риск детонации. Проверьте укладку в режиме «Рентген».
                </p>
                <div className="space-y-2.5 text-xs">
                  {(['br240', 'br240p', 'of240'] as Array<keyof AmmoLoadout>).map((key) => {
                    const spec = SHELL_SPECS[key];
                    const totalOther =
                      ammoLoadout.br240 + ammoLoadout.br240p + ammoLoadout.of240 - ammoLoadout[key];
                    const maxForThis = Math.max(0, T26_MAX_AMMO - totalOther);
                    return (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
                          <span style={{ color: spec.color }}>
                            {spec.key} · {spec.shortName} ({spec.penetrationMm} мм)
                          </span>
                          <span className="text-[#ECE8DC]">{ammoLoadout[key]} шт.</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={maxForThis}
                          value={ammoLoadout[key]}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(maxForThis, Number(e.target.value)));
                            onChangeAmmoLoadout({ ...ammoLoadout, [key]: val });
                          }}
                          className="w-full accent-[#D4882A] cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'research' && (
          <div className="space-y-6">
            {/* Two parallel Tier-1 starter branches */}
            <section className={`border p-6 ${activeTankId === 't26' ? 'border-[#D4882A] bg-[#1C1F1A]' : 'border-[#2E342A] bg-[#1C1F1A]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2E342A]">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="font-display text-2xl font-bold tracking-wide text-[#ECE8DC]">
                      Ветка Т-26 (уровень I · старт)
                    </h2>
                    {activeTankId !== 't26' && (
                      <button
                        onClick={() => {
                          tankAudio.playUiClick();
                          onSelectTank('t26');
                        }}
                        className="px-2.5 py-1 text-[11px] font-mono border border-[#3B4235] text-[#C8C4B8] hover:border-[#D4882A] cursor-pointer"
                      >
                        Выбрать в ангар
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#9BA192] mt-1">
                    Лёгкий танк поддержки (9.4 т) · Все улучшения сохраняются в SQLite.
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums text-[#E59C3C]">
                  Баланс: {profile.xp} опыта · {profile.silver} сер.
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* T-26 Turret */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Башня</span>
                      <span className="font-mono tabular-nums">Ур. {t26Up.turretLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {t26Up.turretLevel === 2
                        ? 'Коническая башня с антенной'
                        : 'Цилиндрическая (сток) → Коническая'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Увеличивает броню башни с 15 до 18 мм, маски с 20 до 25 мм и добавляет радиоантенну обр. 1938 г.
                    </p>
                  </div>
                  {t26Up.turretLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('turret', 't26')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 220 XP · 2400 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>

                {/* T-26 Engine */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Двигатель</span>
                      <span className="font-mono tabular-nums">Ур. {t26Up.engineLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {t26Up.engineLevel === 2 ? 'ГАЗ-Т26М (95 л.с.)' : 'ГАЗ-Т26 → ГАЗ-Т26М'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Повышает максимальную скорость на поле боя с 30 до 36 км/ч и ускоряет набор хода.
                    </p>
                  </div>
                  {t26Up.engineLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('engine', 't26')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 160 XP · 1800 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>

                {/* T-26 Chassis */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Ходовая</span>
                      <span className="font-mono tabular-nums">Ур. {t26Up.chassisLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {t26Up.chassisLevel === 2 ? 'Т-26М (усиленная рессора)' : 'Стандартная → Усиленная Т-26М'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Увеличивает скорость разворота корпуса на месте и ускоряет ремонт сбитой гусеницы.
                    </p>
                  </div>
                  {t26Up.chassisLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('chassis', 't26')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 140 XP · 1500 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Parallel BT-5 Branch */}
            <section className={`border p-6 ${activeTankId === 'bt5' ? 'border-[#D4882A] bg-[#1C1F1A]' : 'border-[#2E342A] bg-[#1C1F1A]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#2E342A]">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="font-display text-2xl font-bold tracking-wide text-[#ECE8DC]">
                      Ветка БТ-5 (уровень I · старт)
                    </h2>
                    {activeTankId !== 'bt5' && (
                      <button
                        onClick={() => {
                          tankAudio.playUiClick();
                          onSelectTank('bt5');
                        }}
                        className="px-2.5 py-1 text-[11px] font-mono border border-[#3B4235] text-[#C8C4B8] hover:border-[#D4882A] cursor-pointer"
                      >
                        Выбрать в ангар
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#9BA192] mt-1">
                    Быстроходный танк Кристи (11.5 т) · Открыт сразу параллельно с Т-26.
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums text-[#86EFAC]">
                  В ангаре · 52/57 км/ч
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* BT-5 Turret */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Башня</span>
                      <span className="font-mono tabular-nums">Ур. {bt5Up.turretLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {bt5Up.turretLevel === 2
                        ? 'Поручневая антенна БТ-5'
                        : 'Сток → Поручневая антенна'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Добавляет командирскую поручневую антенну вокруг башни и увеличивает обзор на +20%.
                    </p>
                  </div>
                  {bt5Up.turretLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('turret', 'bt5')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 240 XP · 2600 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>

                {/* BT-5 Engine */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Двигатель</span>
                      <span className="font-mono tabular-nums">Ур. {bt5Up.engineLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {bt5Up.engineLevel === 2 ? 'М-5 форсированный (450 л.с.)' : 'М-5 (400) → М-5 (450 л.с.)'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Повышает тягу на +10% и максимальную скорость с 52 до 57 км/ч.
                    </p>
                  </div>
                  {bt5Up.engineLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('engine', 'bt5')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 170 XP · 1900 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>

                {/* BT-5 Chassis */}
                <div className="border border-[#353B30] bg-[#161914] p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>Ходовая</span>
                      <span className="font-mono tabular-nums">Ур. {bt5Up.chassisLevel} / 2</span>
                    </div>
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#ECE8DC]">
                      {bt5Up.chassisLevel === 2 ? 'Подвеска Кристи (усиленная)' : 'Сток → Усиленная Кристи'}
                    </h3>
                    <p className="mt-2 text-xs text-[#9BA192] leading-relaxed">
                      Увеличивает скорость поворота корпуса на +20% и ускоряет ремонт гусениц.
                    </p>
                  </div>
                  {bt5Up.chassisLevel < 2 ? (
                    <button
                      disabled={actionBusy}
                      onClick={() => onPurchaseUpgrade('chassis', 'bt5')}
                      className="w-full py-2.5 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] text-[#141612] text-xs font-bold font-mono tabular-nums transition-colors cursor-pointer"
                    >
                      Исследовать: 150 XP · 1600 сер.
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-mono text-[#7FA663] border border-[#3E5231]">
                      Установлено (ТОП)
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Locked Future Tech Tree */}
            <section className="border border-[#2E342A] bg-[#1C1F1A] p-6">
              <h2 className="font-display text-xl font-bold tracking-wide text-[#ECE8DC]">
                Будущие ветки развития (архитектура готова)
              </h2>
              <p className="text-xs text-[#9BA192] mt-1">
                Нажмите на машину, чтобы увидеть заложенные модульные классы ДЗ/ERA, КАЗ, физики шасси и ПТУРов.
              </p>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {FUTURE_VEHICLES.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setSelectedFutureId(v.id === selectedFutureId ? null : v.id)}
                    className={`text-left border p-4 transition-colors cursor-pointer ${
                      selectedFutureId === v.id
                        ? 'border-[#D4882A] bg-[#22261E]'
                        : 'border-[#353B30] bg-[#161914] hover:border-[#4F5847]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-[#9BA192]">
                      <span>{v.branch}</span>
                      <Lock className="w-3.5 h-3.5 text-[#7D8475]" />
                    </div>
                    <div className="mt-1.5 font-display text-lg font-semibold text-[#C8C4B8]">
                      {v.name}
                    </div>
                    <div className="mt-1 text-xs font-mono text-[#7D8475]">{v.armorNote}</div>
                  </button>
                ))}
              </div>

              {selectedFuture && (
                <div className="mt-5 border border-[#3B4235] bg-[#141612] p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#E59C3C]">
                      {selectedFuture.name} — {selectedFuture.branch}
                    </h3>
                    <p className="mt-2 text-xs text-[#C8C4B8]">Ходовая: {selectedFuture.chassis}</p>
                    <p className="mt-1 text-xs text-[#9BA192]">Бронирование: {selectedFuture.armorNote}</p>
                    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs font-mono text-[#ECE8DC]">
                      {selectedFuture.systems.map((s) => (
                        <span key={s}>{s}</span>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2 text-xs text-[#9BA192]">
                    <div className="flex items-center gap-2 text-[#C8C4B8]">
                      <Shield className="w-3.5 h-3.5 text-[#D4882A]" />
                      <span>ArmorLayerSystem (ДЗ/ERA) и ActiveProtectionSystem (КАЗ)</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#C8C4B8]">
                      <RotateCw className="w-3.5 h-3.5 text-[#D4882A]" />
                      <span>VehicleChassisType: Tracked, WheeledPhysics, CasemateTD, SPGArtillery</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#C8C4B8]">
                      <Crosshair className="w-3.5 h-3.5 text-[#D4882A]" />
                      <span>GuidedMissileSystem: AUTO_HOMING (Lock-on), SACLOS, MCLOS, isTandem, topAttack</span>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'appearance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 border border-[#2E342A] bg-[#181B15] p-5 flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={620}
                height={340}
                className="pixelated w-full max-w-[620px] h-auto border border-[#2A2F26]"
              />
            </div>

            <div className="lg:col-span-5 border border-[#2E342A] bg-[#1C1F1A] p-6 space-y-4">
              <h2 className="font-display text-2xl font-bold tracking-wide text-[#ECE8DC] pb-3 border-b border-[#2E342A]">
                Советские расцветки · {activeSpec.name}
              </h2>
              {CAMO_LIST.map((c) => {
                const owned = activeUp.ownedCamos.includes(c.id);
                const active = camo === c.id;
                return (
                  <div
                    key={c.id}
                    className={`border p-4 flex flex-col gap-3 transition-colors ${
                      active ? 'border-[#D4882A] bg-[#22261E]' : 'border-[#353B30] bg-[#161914]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#ECE8DC]">{c.name}</h3>
                        <p className="text-xs text-[#9BA192] mt-0.5">{c.description}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {c.swatches.map((hex) => (
                          <span
                            key={hex}
                            className="w-5 h-5 border border-[#141612]"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>

                    <button
                      disabled={actionBusy || active}
                      onClick={() => onSelectCamo(c.id)}
                      className={`w-full py-2 text-xs font-mono font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2C3127] text-[#7FA663] cursor-default'
                          : owned
                          ? 'bg-[#353B30] hover:bg-[#444C3D] text-[#ECE8DC]'
                          : 'bg-[#D4882A] hover:bg-[#E59C3C] text-[#141612]'
                      }`}
                    >
                      {active
                        ? 'Активный камуфляж'
                        : owned
                        ? 'Нанести'
                        : `Купить и нанести · ${c.silverCost} сер.`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Two-Slot Vehicle Carousel */}
        <section className="border border-[#2E342A] bg-[#181B15] px-4 py-3 flex flex-wrap items-center gap-3">
          <span className="text-xs font-mono text-[#9BA192] mr-1 shrink-0">
            Техника в ангаре (2/2):
          </span>
          {(
            [
              { spec: T26_SPECS, up: t26Up, tag: 'Поддержка' },
              { spec: BT5_SPECS, up: bt5Up, tag: 'Кристи' },
            ] as const
          ).map(({ spec, up, tag }) => {
            const isSelected = activeTankId === spec.id;
            const spd = up.engineLevel === 2 ? spec.speedKmh.top : spec.speedKmh.stock;
            return (
              <button
                key={spec.id}
                disabled={actionBusy}
                onClick={() => {
                  tankAudio.playUiClick();
                  if (!isSelected) onSelectTank(spec.id);
                }}
                className={`flex items-center gap-3 px-4 py-2 border text-left transition-colors cursor-pointer min-w-[248px] ${
                  isSelected
                    ? 'border-[#D4882A] bg-[#242820]'
                    : 'border-[#353B30] bg-[#141612] hover:border-[#5D6654]'
                }`}
              >
                <MiniTankThumb
                  tankId={spec.id}
                  camo={up.camo}
                  turretLevel={up.turretLevel === 2 ? 2 : 1}
                  version={spriteVersion}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-lg font-bold tracking-wide text-[#ECE8DC]">
                      {spec.name}
                    </span>
                    <span className="text-[10px] font-mono text-[#9BA192]">I ур. · {tag}</span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-[#C8C4B8]">
                    {spec.mass.toFixed(1)} т · {spd} км/ч · {spec.reloadSec.toFixed(1)} с
                  </div>
                </div>
              </button>
            );
          })}

          <div className="ml-auto flex flex-col items-end gap-1 shrink-0">
            <button
              type="button"
              disabled={savingAssets}
              onClick={async () => {
                tankAudio.playUiClick();
                setSavingAssets(true);
                setAssetMsg(null);
                const result = await saveSplitAssetsToServer(true);
                setSavingAssets(false);
                if (result.ok) {
                  setSpriteVersion((v) => v + 1);
                  setAssetMsg(`Сохранено (${result.saved.length}) в public/assets/`);
                } else {
                  setAssetMsg(result.error || 'Ошибка сохранения PNG');
                }
              }}
              className="flex items-center gap-2 px-3 py-2 border border-[#353B30] bg-[#141612] hover:border-[#D4882A] text-[#C8C4B8] hover:text-[#ECE8DC] text-[11px] font-mono transition-colors cursor-pointer disabled:opacity-50"
              title="Заново разрезать исходники и перезаписать 4 PNG в public/assets/"
            >
              <Save className="w-3.5 h-3.5 text-[#D4882A]" />
              {savingAssets ? 'Сохранение…' : 'Пересохранить ассеты в PNG'}
            </button>
            {assetMsg && (
              <span className="text-[10px] font-mono text-[#9BA192]">{assetMsg}</span>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
