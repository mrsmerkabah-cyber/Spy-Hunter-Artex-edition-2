import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  ChevronRight,
  Crosshair,
  Heart,
  KeyRound,
  Lock,
  Music,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SecretDossier } from './components/SecretDossier';
import { SpyInterlude } from './components/SpyInterlude';
import {
  CACHE_HINTS,
  CACHE_WORD,
  H,
  PROGRAM_OUTLINE,
  W,
  type HudSnapshot,
} from './game/config';
import { FloorRunEngine, type ToastMessage } from './game/engine';

const INITIAL_HUD: HudSnapshot = {
  mode: 'title',
  floor: 1,
  floorName: 'Lobby',
  hp: 5,
  maxHp: 5,
  score: 0,
  kills: 0,
  enemiesAlive: 3,
  enemiesTotal: 3,
  hasCase: false,
  bombArmed: false,
  bombTimer: 14,
  bombFuse: 14,
  bombExploded: false,
  blastRadius: 0,
  stagesDone: 0,
  stageNext: 0,
  isSecret: false,
  cache: {
    shards: [false, false, false, false, false],
    unlocked: false,
    cleared: false,
  },
  sfxOn: true,
  musicOn: true,
  endReason: '',
  interludeFrom: 1,
  interludeTo: 2,
  interludeLine: '',
  interludeHint: '',
  dossierOpen: false,
  isTouchDevice: false,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<FloorRunEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [sideTab, setSideTab] = useState<'cache' | 'outline' | 'loop'>('cache');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new FloorRunEngine(
      canvas,
      (snap) => setHud(snap),
      (toast) => {
        setToasts((prev) => [...prev.slice(-2), toast]);
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== toast.id));
        }, 3600);
      },
    );
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const shardCount = hud.cache.shards.filter(Boolean).length;
  const fusePct = hud.bombFuse > 0 ? Math.max(0, Math.min(100, (hud.bombTimer / hud.bombFuse) * 100)) : 0;

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Slim Top Header */}
      <header className="border-b border-slate-800/90 bg-[#0b101b]">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-baseline gap-3">
            <h1 className="font-display text-2xl font-extrabold tracking-wider text-amber-300 uppercase sm:text-[26px]">
              Cloak &amp; Dagger
            </h1>
            <span className="font-mono text-xs tracking-[0.16em] text-slate-400 uppercase">
              Floor Run
            </span>
          </div>

          <div className="flex items-center gap-2">
            {hud.cache.unlocked && (
              <button
                type="button"
                onClick={() => engineRef.current?.startSecretFloor()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-semibold whitespace-nowrap text-cyan-200 transition hover:bg-cyan-500/20"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Floor 0 · Ion Core</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMusic()}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs whitespace-nowrap transition ${
                hud.musicOn
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <Music className="h-3.5 w-3.5" />
              <span>Music {hud.musicOn ? 'On' : 'Off'}</span>
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleSfx()}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs whitespace-nowrap transition ${
                hud.sfxOn
                  ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              {hud.sfxOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>SFX {hud.sfxOn ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <main className="mx-auto grid max-w-[1400px] grid-cols-1 gap-5 px-4 py-5 sm:px-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Game Stage Column */}
        <section className="flex flex-col gap-3">
          {/* Compact Active HUD Strip */}
          <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-xl border border-slate-800 bg-[#0e1523] px-4 py-2.5 font-mono text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className={hud.isSecret ? 'text-cyan-300' : 'text-amber-300'}>
                  FL {hud.floor}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-200">{hud.floorName}</span>
              </div>

              <div className="flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 text-rose-400" />
                <span className="text-slate-200">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <Crosshair className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-slate-300">
                  {hud.enemiesAlive} left
                </span>
              </div>

              {hud.isSecret ? (
                <div className="text-cyan-300">
                  BUS {hud.stagesDone}/3
                </div>
              ) : (
                <div className={hud.hasCase ? 'text-emerald-300' : 'text-slate-400'}>
                  <Briefcase className="mr-1 inline h-3.5 w-3.5" />
                  {hud.hasCase ? 'Secured' : 'In Vault'}
                </div>
              )}
            </div>

            <div className="flex items-center gap-4">
              {hud.bombArmed && !hud.bombExploded && (
                <div className="flex items-center gap-2 text-rose-300">
                  <span>FUSE {hud.bombTimer.toFixed(1)}s</span>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-rose-500 transition-[width] duration-75"
                      style={{ width: `${fusePct}%` }}
                    />
                  </div>
                </div>
              )}
              {hud.bombExploded && (
                <span className="font-semibold text-orange-400">
                  BLAST {Math.round(hud.blastRadius)}px
                </span>
              )}
              <div className="text-amber-200">
                SCORE {hud.score}
              </div>
              {hud.mode === 'playing' && (
                <button
                  type="button"
                  onClick={() => {
                    engineRef.current?.startNewRun();
                    canvasRef.current?.focus();
                  }}
                  title="Restart Floor 1"
                  className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[11px] whitespace-nowrap text-slate-300 transition hover:border-amber-400/50 hover:text-amber-200"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* 960x640 Aspect-Locked Canvas Container */}
          <div className="relative mx-auto aspect-[3/2] max-h-[calc(100vh-170px)] w-full max-w-[calc((100vh-170px)*1.5)] overflow-hidden rounded-xl border border-amber-400/30 bg-[#18243a] shadow-2xl">
            <canvas
              ref={canvasRef}
              width={W}
              height={H}
              tabIndex={0}
              className="block h-full w-full cursor-crosshair touch-none select-none outline-none"
            />

            {/* Toast Notifications inside stage */}
            <div className="pointer-events-none absolute top-3 left-1/2 z-30 flex w-[92%] max-w-md -translate-x-1/2 flex-col items-center gap-2">
              {toasts.map((t) => (
                <div
                  key={t.id}
                  className={`rounded-lg border px-3.5 py-2 text-center font-mono text-xs shadow-lg backdrop-blur-md ${
                    t.tone === 'gold'
                      ? 'border-amber-400/50 bg-[#1a1509]/92 text-amber-200'
                      : t.tone === 'ion'
                        ? 'border-cyan-400/50 bg-[#081b28]/92 text-cyan-200'
                        : t.tone === 'danger'
                          ? 'border-rose-500/55 bg-[#240b10]/92 text-rose-200'
                          : 'border-slate-600 bg-slate-900/92 text-slate-200'
                  }`}
                >
                  {t.text}
                </div>
              ))}
            </div>

            {/* Compact Floating Start Card over Live Animated Vault */}
            {hud.mode === 'title' && (
              <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center p-4 text-center">
                <div className="pointer-events-auto flex flex-col items-center rounded-2xl border border-amber-400/45 bg-[#090f1d]/84 px-7 py-6 shadow-2xl">
                  <p className="font-mono text-[11px] tracking-[0.24em] text-amber-300 uppercase">
                    Live Floor 1 · Vault Active
                  </p>
                  <h2 className="mt-1.5 font-display text-4xl font-extrabold tracking-wide text-slate-100 uppercase sm:text-5xl">
                    Cloak &amp; Dagger
                  </h2>
                  <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-300 sm:text-sm">
                    Grab the center briefcase, arm the bomb, and escape to the bottom elevator.
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        engineRef.current?.startNewRun();
                        canvasRef.current?.focus();
                      }}
                      className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-6 py-2.5 text-sm font-bold whitespace-nowrap text-slate-950 shadow-lg transition hover:bg-amber-300"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Play Now</span>
                    </button>

                    {hud.cache.unlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          engineRef.current?.startSecretFloor();
                          canvasRef.current?.focus();
                        }}
                        className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-cyan-400/60 bg-cyan-500/15 px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-cyan-200 transition hover:bg-cyan-500/25"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span>Play Floor 0</span>
                      </button>
                    )}
                  </div>

                  <p className="mt-3.5 font-mono text-[11px] text-slate-400">
                    Click arena or press Enter / Space to start
                  </p>
                </div>
              </div>
            )}

            {/* Spy Elevator Interlude */}
            {hud.mode === 'interlude' && (
              <SpyInterlude
                fromFloor={hud.interludeFrom}
                toFloor={hud.interludeTo}
                line={hud.interludeLine}
                hint={hud.interludeHint}
                onStartAudio={() => engineRef.current?.triggerInterludeAudioStart()}
                onServo={() => engineRef.current?.triggerInterludeServo()}
                onDing={() => engineRef.current?.triggerInterludeDing()}
                onStopAudio={() => engineRef.current?.stopInterludeAudio()}
                onProceed={() => engineRef.current?.proceedFromInterlude()}
              />
            )}

            {/* Game Over Overlay */}
            {hud.mode === 'gameover' && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#090d16]/88 p-6 text-center backdrop-blur-sm">
                <ShieldAlert className="h-10 w-10 text-rose-400" />
                <h2 className="mt-3 font-display text-4xl font-bold tracking-wider text-slate-100 uppercase">
                  Agent Compromised
                </h2>
                <p className="mt-2 max-w-sm text-sm text-slate-300">
                  {hud.endReason}
                </p>
                <div className="mt-4 flex items-center gap-4 font-mono text-xs text-slate-300 tabular-nums">
                  <span>Floor {hud.floor}</span>
                  <span className="text-slate-600">·</span>
                  <span>Score {hud.score}</span>
                  <span className="text-slate-600">·</span>
                  <span>Guards {hud.kills}</span>
                </div>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewRun()}
                    className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-semibold whitespace-nowrap text-slate-950 transition hover:bg-amber-300"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Play Again (R)</span>
                  </button>
                  {hud.isSecret && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.startSecretFloor()}
                      className="shrink-0 rounded-lg border border-cyan-400/60 px-4 py-2.5 text-sm font-medium whitespace-nowrap text-cyan-200 transition hover:bg-cyan-500/15"
                    >
                      Retry Floor 0
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Floor 0 Cleared Banner (when dossier minimized) */}
            {hud.mode === 'secret_victory' && !hud.dossierOpen && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#08121f]/86 p-6 text-center backdrop-blur-sm">
                <Sparkles className="h-9 w-9 text-cyan-300" />
                <h2 className="mt-2 font-display text-4xl font-bold tracking-wider text-cyan-200 uppercase">
                  Core Breached
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Floor 0 Ion Core extracted · Score {hud.score}
                </p>
                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.openDossier(true)}
                    className="shrink-0 rounded-lg bg-cyan-400 px-4 py-2.5 text-sm font-semibold whitespace-nowrap text-slate-950 transition hover:bg-cyan-300"
                  >
                    Open Dossier
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startNewRun()}
                    className="shrink-0 rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-medium whitespace-nowrap text-slate-200 transition hover:border-amber-300/60"
                  >
                    Play Again
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Slim Bottom Control Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 font-mono text-[11px] text-slate-400">
            <span>
              Move: WASD / Arrows · Fire: Click or Space · Restart: R
            </span>
            <span>
              {hud.isSecret
                ? 'Floor 0 Objective: Energize S1 → S2 → S3, grab core, escape'
                : 'Objective: Take briefcase → outrun blast → reach bottom elevator'}
            </span>
          </div>
        </section>

        {/* Right Side Panel */}
        <aside className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0d1422]">
          <div className="grid grid-cols-3 border-b border-slate-800 bg-[#0a101b] font-mono text-xs">
            {(
              [
                { id: 'cache', label: 'Dead Drop' },
                { id: 'loop', label: 'Floor Loop' },
                { id: 'outline', label: 'Outline' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSideTab(tab.id)}
                className={`px-2 py-2.5 font-medium transition ${
                  sideTab === tab.id
                    ? 'border-b-2 border-amber-400 bg-[#111a2c] text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {sideTab === 'cache' && (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-amber-300 uppercase">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Dead Drop Cache</span>
                    </h3>
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {shardCount}/5
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                    One hidden shard rests on each floor 1–5. Approach within 150px to reveal its diamond glint.
                  </p>
                </div>

                {/* 5 Cipher Letter Slots */}
                <div className="grid grid-cols-5 gap-2">
                  {CACHE_WORD.split('').map((ch, idx) => {
                    const found = hud.cache.shards[idx];
                    return (
                      <div
                        key={ch}
                        className={`flex h-12 flex-col items-center justify-center rounded-lg border font-mono ${
                          found
                            ? 'border-amber-400/60 bg-amber-400/15 text-amber-200'
                            : 'border-slate-700/80 bg-[#090f1a] text-slate-500'
                        }`}
                      >
                        <span className="text-base font-bold">{found ? ch : '□'}</span>
                        <span className="text-[10px] opacity-70">F{idx + 1}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Unlocked Action */}
                {hud.cache.unlocked ? (
                  <div className="space-y-2.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 p-3">
                    <p className="font-mono text-xs font-semibold text-cyan-200">
                      Secret Floor 0 Unlocked
                    </p>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {hud.cache.cleared
                        ? 'Ion Core extracted. Replay Floor 0 or review the blueprint dossier anytime.'
                        : 'Descend to the Ion Core Sub-Basement. Energize bus stages S1 → S2 → S3 before seizing the core.'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => engineRef.current?.startSecretFloor()}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-cyan-400 px-3 py-1.5 text-xs font-semibold whitespace-nowrap text-slate-950 transition hover:bg-cyan-300"
                      >
                        <span>Enter Floor 0</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                      {hud.cache.cleared && (
                        <button
                          type="button"
                          onClick={() => engineRef.current?.openDossier(true)}
                          className="shrink-0 rounded-md border border-cyan-400/50 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-cyan-200 transition hover:bg-cyan-400/15"
                        >
                          Dossier
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#090f1a] p-3 text-xs text-slate-400">
                    <Lock className="h-4 w-4 shrink-0 text-slate-500" />
                    <span>Recover all 5 shards to unseal the sub-basement cipher.</span>
                  </div>
                )}

                {/* Floor Clue List */}
                <div className="space-y-2 border-t border-slate-800 pt-3">
                  <p className="font-mono text-[11px] tracking-wider text-slate-400 uppercase">
                    Whisper Log
                  </p>
                  <ul className="space-y-2 text-xs leading-relaxed">
                    {CACHE_HINTS.map((hint, idx) => {
                      const found = hud.cache.shards[idx];
                      const visible = found || hud.floor > idx || hud.floor === idx + 1;
                      return (
                        <li
                          key={idx}
                          className={`rounded-md border px-2.5 py-2 ${
                            found
                              ? 'border-amber-400/30 bg-amber-400/8 text-amber-100'
                              : visible
                                ? 'border-slate-800 bg-[#0a101b] text-slate-300'
                                : 'border-slate-800/60 bg-[#080c15] text-slate-500'
                          }`}
                        >
                          <span className="mr-1.5 font-mono font-semibold text-amber-300/90">
                            F{idx + 1}:
                          </span>
                          {visible ? hint : 'Reach this floor to intercept the next whisper.'}
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {shardCount > 0 && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resetCache()}
                    className="w-full rounded-md border border-slate-700/80 py-1.5 font-mono text-[11px] text-slate-400 transition hover:border-rose-500/40 hover:text-rose-300"
                  >
                    Reset Dead Drop Cache
                  </button>
                )}
              </div>
            )}

            {sideTab === 'loop' && (
              <div className="space-y-4 text-xs leading-relaxed text-slate-300">
                <div>
                  <h3 className="font-mono text-xs font-semibold tracking-wider text-amber-300 uppercase">
                    Floor Run Loop
                  </h3>
                  <ol className="mt-2.5 space-y-2.5">
                    <li className="rounded-md border border-slate-800 bg-[#0a101b] p-2.5">
                      <span className="font-mono font-semibold text-amber-200">1. Infiltrate</span>
                      <p className="mt-0.5 text-slate-400">
                        Vault entrance rotates each floor. Guards patrol until they spot you along line-of-sight.
                      </p>
                    </li>
                    <li className="rounded-md border border-slate-800 bg-[#0a101b] p-2.5">
                      <span className="font-mono font-semibold text-amber-200">2. Grab the Case</span>
                      <p className="mt-0.5 text-slate-400">
                        Collecting the center briefcase arms the countdown bomb and intensifies the soundtrack.
                      </p>
                    </li>
                    <li className="rounded-md border border-slate-800 bg-[#0a101b] p-2.5">
                      <span className="font-mono font-semibold text-amber-200">3. Beat the Blast</span>
                      <p className="mt-0.5 text-slate-400">
                        Escape into the bottom-center elevator before the radial shockwave engulfs the floor.
                      </p>
                    </li>
                    <li className="rounded-md border border-slate-800 bg-[#0a101b] p-2.5">
                      <span className="font-mono font-semibold text-cyan-300">4. Floor 0 Rules</span>
                      <p className="mt-0.5 text-slate-400">
                        Avoid 8 orbiting capacitors and energize bus stages strictly in order: S1 → S2 → S3.
                      </p>
                    </li>
                  </ol>
                </div>

                <div className="border-t border-slate-800 pt-3 font-mono text-[11px] text-slate-400">
                  <div className="flex justify-between py-0.5">
                    <span>Floors 1–2 Guards</span>
                    <span className="text-slate-200">1 HP</span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span>Floors 3+ &amp; Floor 0</span>
                    <span className="text-slate-200">2 HP</span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span>Max Floor Enemies</span>
                    <span className="text-slate-200">8</span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span>Invulnerability Frame</span>
                    <span className="text-slate-200">1.1s</span>
                  </div>
                </div>
              </div>
            )}

            {sideTab === 'outline' && (
              <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-slate-300">
                {PROGRAM_OUTLINE}
              </pre>
            )}
          </div>
        </aside>
      </main>

      {/* Core Breached Dossier Overlay */}
      {hud.dossierOpen && (
        <SecretDossier
          score={hud.score}
          kills={hud.kills}
          onClose={() => engineRef.current?.openDossier(false)}
          onPlayFloor0={() => engineRef.current?.startSecretFloor()}
          onPlayAgain={() => engineRef.current?.startNewRun()}
        />
      )}
    </div>
  );
}
