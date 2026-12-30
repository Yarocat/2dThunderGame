import React, { useEffect, useRef, useState } from 'react';
import { getProcessedT26Sprites } from '../game/spriteProcessor';
import { tankAudio } from '../game/audio';

interface LoginScreenProps {
  onLogin: (nickname: string) => Promise<void>;
  loading: boolean;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, loading, error }) => {
  const [nickname, setNickname] = useState('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let disposed = false;

    getProcessedT26Sprites('4bo', 1).then((sprites) => {
      if (disposed || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const draw = (t: number) => {
        if (disposed) return;
        const w = canvas.width;
        const h = canvas.height;
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#181B15';
        ctx.fillRect(0, 0, w, h);

        // Subtle drafting grid
        ctx.strokeStyle = 'rgba(236, 232, 220, 0.05)';
        ctx.lineWidth = 1;
        for (let x = 0; x < w; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
        for (let y = 0; y < h; y += 32) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Turntable circle
        ctx.strokeStyle = 'rgba(212, 136, 42, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 125, 0, Math.PI * 2);
        ctx.stroke();

        // Tank shadow + sprite
        const scale = 3.2;
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-0.18);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(
          -sprites.hullPivotX * scale + 8,
          -sprites.hullPivotY * scale + 10,
          sprites.width * scale,
          sprites.height * scale
        );
        ctx.drawImage(
          sprites.hullCanvas,
          -sprites.hullPivotX * scale,
          -sprites.hullPivotY * scale,
          sprites.width * scale,
          sprites.height * scale
        );
        ctx.rotate(Math.sin(t * 0.0008) * 0.45);
        ctx.drawImage(
          sprites.turretCanvas,
          -sprites.turretPivotX * scale,
          -sprites.turretPivotY * scale,
          sprites.turretCanvas.width * scale,
          sprites.turretCanvas.height * scale
        );
        ctx.restore();

        raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    tankAudio.playUiClick();
    onLogin(nickname.trim());
  };

  return (
    <div className="min-h-screen w-full bg-[#141612] flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 border border-[#353B30] bg-[#1C1F1A]">
          <div className="lg:col-span-7 relative bg-[#181B15] border-b lg:border-b-0 lg:border-r border-[#353B30] min-h-[340px] flex flex-col justify-between p-6">
            <div>
              <p className="text-xs font-mono text-[#9BA192] tracking-wide">
                СССР · 1936–1938 · 45-мм пушка 20-К
              </p>
              <h1 className="mt-2 font-display text-5xl md:text-6xl font-bold tracking-tight text-[#ECE8DC] leading-none" style={{ textWrap: 'balance' }}>
                Т-26 ПОЛИГОН
              </h1>
            </div>
            <div className="flex items-center justify-center my-4">
              <canvas
                ref={canvasRef}
                width={480}
                height={280}
                className="pixelated w-full max-w-[480px] h-auto"
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[#9BA192] tabular-nums">
              <span>Корпус 15/15/15 мм</span>
              <span aria-hidden="true">·</span>
              <span>Башня 15 мм</span>
              <span aria-hidden="true">·</span>
              <span>Маска 20 мм</span>
              <span aria-hidden="true">·</span>
              <span>Перезарядка 3.8 с</span>
            </div>
          </div>

          <div className="lg:col-span-5 p-8 md:p-10 flex flex-col justify-center">
            <h2 className="font-display text-2xl font-semibold tracking-wide text-[#ECE8DC]">
              Вход в ангар
            </h2>
            <p className="mt-2 text-sm text-[#9BA192] leading-relaxed">
              Введите позывной, чтобы загрузить или создать профиль бойца в базе данных SQLite. Весь опыт, серебро, модули и камуфляжи сохраняются между сессиями.
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-5">
              <div>
                <label
                  htmlFor="nickname"
                  className="block text-xs font-medium text-[#C8C4B8] mb-2"
                >
                  Позывной танкиста
                </label>
                <input
                  id="nickname"
                  type="text"
                  maxLength={20}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Например, Командир_26"
                  autoFocus
                  className="w-full h-11 px-4 bg-[#141612] border border-[#3B4235] text-[#ECE8DC] placeholder:text-[#6E7466] text-sm focus:outline-none focus:border-[#D4882A] transition-colors"
                />
              </div>

              {error && (
                <div className="px-3.5 py-2.5 border border-[#8E3A30] bg-[#341815] text-xs text-[#F3B5AC]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || nickname.trim().length < 2}
                className="w-full h-11 bg-[#D4882A] hover:bg-[#E59C3C] disabled:bg-[#353B30] disabled:text-[#7D8475] text-[#141612] font-display text-base font-bold tracking-wider transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                {loading ? 'Загрузка профиля...' : 'Войти в ангар'}
              </button>
            </form>

            <div className="mt-8 pt-6 border-t border-[#2E342A] space-y-2 text-xs text-[#9BA192]">
              <p>Внутри доступны:</p>
              <p className="text-[#C8C4B8]">
                Тренировочный полигон с разметкой 100 / 200 / 400 м · Сетевой бой «Чистое поле» · Прокачка башни, двигателя и ходовой · Рентген (O) и Hit-Cam.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
