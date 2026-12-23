import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { floorConfig } from '../game/config';

interface SpyInterludeProps {
  fromFloor: number;
  toFloor: number;
  line: string;
  hint: string;
  onStartAudio: () => void;
  onServo: () => void;
  onDing: () => void;
  onStopAudio: () => void;
  onProceed: () => void;
}

export function SpyInterlude({
  fromFloor,
  toFloor,
  line,
  hint,
  onStartAudio,
  onServo,
  onDing,
  onStopAudio,
  onProceed,
}: SpyInterludeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const nextCfg = floorConfig(toFloor);

  useEffect(() => {
    const start = performance.now();
    let servoFired = false;
    let dingFired = false;
    let raf = 0;

    onStartAudio();

    const draw = (now: number) => {
      const t = (now - start) / 1000;
      setElapsed(t);

      if (t >= 2.1 && !servoFired) {
        servoFired = true;
        onServo();
      }
      if (t >= 2.95 && !dingFired) {
        dingFired = true;
        onDing();
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Corridor wall backdrop
          const wallGrad = ctx.createLinearGradient(0, 0, 0, h);
          wallGrad.addColorStop(0, '#101829');
          wallGrad.addColorStop(0.76, '#1a253b');
          wallGrad.addColorStop(1, '#090e19');
          ctx.fillStyle = wallGrad;
          ctx.fillRect(0, 0, w, h);

          // Warm overhead elevator alcove spotlight
          const spot = ctx.createRadialGradient(w / 2, 18, 12, w / 2, 130, 170);
          spot.addColorStop(0, 'rgba(245, 185, 66, 0.28)');
          spot.addColorStop(1, 'rgba(245, 185, 66, 0)');
          ctx.fillStyle = spot;
          ctx.fillRect(0, 0, w, h);

          // Elevator doorway frame
          const doorX = w / 2 - 74;
          const doorY = 34;
          const doorW = 148;
          const doorH = 166;

          // Interior glow revealed as doors part
          const openProg =
            t < 2.2 ? 0 : Math.min(1, (t - 2.2) / 1.1);
          const easeOpen = 1 - Math.pow(1 - openProg, 3);

          ctx.fillStyle = '#0f1c2e';
          ctx.fillRect(doorX, doorY, doorW, doorH);
          if (easeOpen > 0.02) {
            const inner = ctx.createLinearGradient(doorX, doorY, doorX, doorY + doorH);
            inner.addColorStop(0, `rgba(253, 224, 71, ${0.45 * easeOpen})`);
            inner.addColorStop(0.6, `rgba(245, 185, 66, ${0.2 * easeOpen})`);
            inner.addColorStop(1, 'rgba(15, 23, 42, 0.9)');
            ctx.fillStyle = inner;
            ctx.fillRect(doorX, doorY, doorW, doorH);
          }

          // Sliding steel doors
          const half = doorW / 2;
          const jitter = t > 1.75 && t < 2.2 ? Math.sin(t * 60) * 1.4 : 0;
          const slide = easeOpen * (half - 10);

          ctx.fillStyle = '#253147';
          ctx.fillRect(doorX, doorY, half - slide + jitter, doorH);
          ctx.fillRect(doorX + half + slide - jitter, doorY, half - slide + jitter, doorH);

          // Door seam highlights
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 2;
          ctx.strokeRect(doorX, doorY, doorW, doorH);

          // Floor indicator sign above elevator
          ctx.fillStyle = '#0b1220';
          ctx.fillRect(w / 2 - 44, 10, 88, 18);
          ctx.strokeStyle = 'rgba(212, 166, 74, 0.5)';
          ctx.lineWidth = 1;
          ctx.strokeRect(w / 2 - 44, 10, 88, 18);
          ctx.font = '700 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const shownFloor = t >= 2.2 ? toFloor : fromFloor;
          ctx.fillStyle = t >= 2.95 ? '#fde68a' : '#d4a64a';
          ctx.fillText(`FLOOR ${shownFloor} ▲`, w / 2, 19);

          // Reflective hallway floor
          ctx.fillStyle = '#0d1524';
          ctx.fillRect(0, doorY + doorH, w, h - (doorY + doorH));
          ctx.strokeStyle = 'rgba(212, 166, 74, 0.2)';
          ctx.beginPath();
          ctx.moveTo(0, doorY + doorH);
          ctx.lineTo(w, doorY + doorH);
          ctx.stroke();

          // Back-view trench-coat spy silhouette
          const bob = Math.sin(t * 3.4) * 1.6;
          const sx = w / 2;
          const sy = doorY + doorH + 14 + bob;

          // Floor shadow
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.beginPath();
          ctx.ellipse(sx, doorY + doorH + 22, 34, 8, 0, 0, Math.PI * 2);
          ctx.fill();

          // Trench coat body
          ctx.fillStyle = '#b49c76';
          ctx.beginPath();
          ctx.moveTo(sx - 24, sy - 64);
          ctx.lineTo(sx + 24, sy - 64);
          ctx.lineTo(sx + 32, sy + 6);
          ctx.lineTo(sx - 32, sy + 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#6f5939';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Coat belt
          ctx.fillStyle = '#5c4930';
          ctx.fillRect(sx - 27, sy - 26, 54, 7);

          // Briefcase in left hand
          ctx.fillStyle = '#d97706';
          ctx.fillRect(sx - 44, sy - 20, 18, 22);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sx - 44, sy - 20, 18, 22);

          // Shoulders / collar
          ctx.fillStyle = '#cbb48e';
          ctx.beginPath();
          ctx.roundRect(sx - 26, sy - 70, 52, 18, 8);
          ctx.fill();

          // Fedora hat
          ctx.fillStyle = '#151d2e';
          ctx.beginPath();
          ctx.ellipse(sx, sy - 79, 26, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.roundRect(sx - 15, sy - 98, 30, 20, 7);
          ctx.fill();
          ctx.fillStyle = '#d4a64a';
          ctx.fillRect(sx - 15, sy - 84, 30, 3);

          // Floating musical notes while whistling
          const symbols = ['♪', '♫', '♪'];
          ctx.font = '700 18px "DM Sans", sans-serif';
          for (let i = 0; i < 3; i++) {
            const phase = (t * 0.7 + i * 0.35) % 1;
            const nx = sx + 22 + Math.sin(phase * Math.PI * 2 + i) * 18 + i * 16;
            const ny = sy - 96 - phase * 58;
            ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.85;
            ctx.fillStyle = '#fde68a';
            ctx.fillText(symbols[i], nx, ny);
          }
          ctx.globalAlpha = 1;
        }
      }

      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      onStopAudio();
    };
  }, [fromFloor, toFloor, onStartAudio, onServo, onDing, onStopAudio]);

  const unlocked = elapsed >= 4.2;
  const canSkip = elapsed >= 1.2 && !unlocked;

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090d16]/95 p-6 text-center backdrop-blur-sm">
      <p className="font-mono text-xs tracking-[0.22em] text-amber-300/90 uppercase">
        Floor {fromFloor} Cleared · Ascent to Floor {toFloor} ({nextCfg.name})
      </p>

      <div className="mt-4 overflow-hidden rounded-xl border border-amber-300/25 bg-[#0b1120] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={380}
          height={240}
          className="block h-[220px] w-[348px] sm:h-[240px] sm:w-[380px]"
        />
      </div>

      <p className="mt-5 max-w-md text-sm text-slate-200">{line}</p>

      {hint && (
        <p className="mt-2.5 max-w-md font-mono text-xs leading-relaxed text-amber-200/85">
          {hint}
        </p>
      )}

      <div className="mt-6 flex items-center gap-3">
        <button
          type="button"
          onClick={onProceed}
          disabled={!unlocked}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
        >
          <span>
            {unlocked ? `Step onto Floor ${toFloor}` : 'Doors opening…'}
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>

        {canSkip && (
          <button
            type="button"
            onClick={onProceed}
            className="shrink-0 rounded-lg border border-slate-600/80 px-3.5 py-2.5 text-xs font-medium whitespace-nowrap text-slate-300 transition hover:border-amber-300/60 hover:text-amber-200"
          >
            Skip Wait
          </button>
        )}
      </div>
    </div>
  );
}
