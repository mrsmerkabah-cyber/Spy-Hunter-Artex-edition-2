import { GameAudio } from './audio';
import {
  CACHE_HINTS,
  CACHE_KEY,
  CACHE_WORD,
  floorConfig,
  GameMode,
  H,
  HudSnapshot,
  SPY_LINES,
  TUNE,
  W,
  type CacheState,
  type FloorConfig,
} from './config';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'outer' | 'vault' | 'baffle' | 'core';
}

interface Vec2 {
  x: number;
  y: number;
}

interface Player {
  x: number;
  y: number;
  r: number;
  angle: number;
  hp: number;
  maxHp: number;
  invuln: number;
  fireCd: number;
  hasCase: boolean;
  muzzle: number;
  walkPhase: number;
}

interface Enemy {
  x: number;
  y: number;
  r: number;
  angle: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  state: 'patrol' | 'alert';
  waypoints: Vec2[];
  wpIdx: number;
  strafeDir: number;
  strafeTimer: number;
  hitFlash: number;
  alertTime: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  from: 'player' | 'enemy';
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BusStage {
  id: number;
  label: string;
  desc: string;
  x: number;
  y: number;
  r: number;
  done: boolean;
  pulse: number;
}

interface RingNode {
  angle: number;
  speed: number;
  dist: number;
  r: number;
  color: string;
  hitCd: number;
}

interface ShardPickup {
  floorIdx: number; // 0..4
  letter: string;
  x: number;
  y: number;
  collected: boolean;
  whispered: boolean;
  revealed: number; // 0..1
}

interface TouchStick {
  active: boolean;
  id: number;
  sx: number;
  sy: number;
  x: number;
  y: number;
}

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'gold' | 'ion' | 'danger' | 'neutral';
}

type SnapshotListener = (snap: HudSnapshot) => void;
type ToastListener = (toast: ToastMessage) => void;

interface WindowWithGame extends Window {
  __game?: Record<string, unknown>;
}

const DEFAULT_CACHE: CacheState = {
  shards: [false, false, false, false, false],
  unlocked: false,
  cleared: false,
};

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function loadCache(): CacheState {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return { ...DEFAULT_CACHE, shards: [...DEFAULT_CACHE.shards] };
    const parsed = JSON.parse(raw) as Partial<CacheState>;
    const shards: [boolean, boolean, boolean, boolean, boolean] = [
      Boolean(parsed.shards?.[0]),
      Boolean(parsed.shards?.[1]),
      Boolean(parsed.shards?.[2]),
      Boolean(parsed.shards?.[3]),
      Boolean(parsed.shards?.[4]),
    ];
    return {
      shards,
      unlocked: Boolean(parsed.unlocked || shards.every(Boolean)),
      cleared: Boolean(parsed.cleared),
    };
  } catch {
    return { ...DEFAULT_CACHE, shards: [...DEFAULT_CACHE.shards] };
  }
}

function saveCache(cache: CacheState): void {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage errors in private iframes
  }
}

export class FloorRunEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private audio = new GameAudio();
  private onSnapshot: SnapshotListener;
  private onToast: ToastListener;

  private rafId: number | null = null;
  private lastTs = 0;
  private hudTick = 0;
  private time = 0;
  private toastSeq = 0;

  // Game mode & progression
  private mode: GameMode = 'title';
  private floor = 1;
  private cfg: FloorConfig = floorConfig(1);
  private score = 0;
  private kills = 0;
  private endReason = '';
  private interludeFrom = 1;
  private interludeTo = 2;
  private interludeLine: string = SPY_LINES[0];
  private interludeHint = '';
  private dossierOpen = false;

  // World entities
  private walls: Rect[] = [];
  private elevator: Rect = { x: W / 2 - 42, y: H - 56, w: 84, h: 42 };
  private bombPos: Vec2 = { x: W / 2, y: 300 };
  private casePos: Vec2 = { x: W / 2 + 28, y: 300 };
  private player: Player = this.createPlayer();
  private enemies: Enemy[] = [];
  private bullets: Bullet[] = [];
  private particles: Particle[] = [];
  private floatTexts: FloatingText[] = [];
  private busStages: BusStage[] = [];
  private ringNodes: RingNode[] = [];
  private stageNext = 0;
  private deniedCd = 0;

  // Bomb state
  private bombArmed = false;
  private bombTimer = 0;
  private bombExploded = false;
  private blastRadius = 0;
  private lastBeepSec = -1;
  private lastTickSec = -1;
  private shake = 0;

  // Secret cache
  private cache: CacheState = loadCache();
  private activeShard: ShardPickup | null = null;
  private keyBuffer = '';

  // Input
  private keys = new Set<string>();
  private mouse: Vec2 = { x: W / 2, y: H / 2 };
  private mouseDown = false;
  private isTouchDevice = false;
  private moveStick: TouchStick = { active: false, id: -1, sx: 0, sy: 0, x: 0, y: 0 };
  private aimStick: TouchStick = { active: false, id: -1, sx: 0, sy: 0, x: 0, y: 0 };

  // Ambient floor tiles offscreen pattern
  private tilePattern: CanvasPattern | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    onSnapshot: SnapshotListener,
    onToast: ToastListener,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = ctx;
    this.onSnapshot = onSnapshot;
    this.onToast = onToast;

    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.buildTilePattern();
    this.checkQueryUnlock();
    this.buildFloor(1);
    this.bindEvents();
    this.exposeDebugHooks();
    this.emitSnapshot();
    this.startLoop();
  }

  private createPlayer(): Player {
    return {
      x: W / 2,
      y: H - 92,
      r: TUNE.playerRadius,
      angle: -Math.PI / 2,
      hp: 5,
      maxHp: 5,
      invuln: 0,
      fireCd: 0,
      hasCase: false,
      muzzle: 0,
      walkPhase: 0,
    };
  }

  private buildTilePattern(): void {
    const off = document.createElement('canvas');
    off.width = 48;
    off.height = 48;
    const c = off.getContext('2d');
    if (!c) return;
    c.fillStyle = '#18243a';
    c.fillRect(0, 0, 48, 48);
    c.fillStyle = '#1c2a44';
    c.fillRect(0, 0, 24, 24);
    c.fillRect(24, 24, 24, 24);
    c.strokeStyle = 'rgba(148, 163, 184, 0.11)';
    c.lineWidth = 1;
    c.strokeRect(0.5, 0.5, 47, 47);
    c.fillStyle = 'rgba(245, 185, 66, 0.08)';
    c.fillRect(2, 2, 2, 2);
    this.tilePattern = this.ctx.createPattern(off, 'repeat');
  }

  private checkQueryUnlock(): void {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('cache')?.toLowerCase() === 'dyson') {
        this.unlockSecret(true);
      }
    } catch {
      // ignore
    }
  }

  private toast(text: string, tone: ToastMessage['tone'] = 'neutral'): void {
    this.toastSeq++;
    this.onToast({ id: this.toastSeq, text, tone });
  }

  // ---- Public UI Controls ----

  public startNewRun(): void {
    this.audio.ensure();
    this.audio.click();
    this.score = 0;
    this.kills = 0;
    this.endReason = '';
    this.dossierOpen = false;
    this.player = this.createPlayer();
    this.buildFloor(1);
    this.mode = 'playing';
    this.audio.playMusic('infiltration');
    this.emitSnapshot();
  }

  public startSecretFloor(): void {
    this.audio.ensure();
    this.audio.coreUnlock();
    this.score = 0;
    this.kills = 0;
    this.endReason = '';
    this.dossierOpen = false;
    this.player = this.createPlayer();
    this.buildSecretFloor();
    this.mode = 'playing';
    this.audio.playMusic('ioncore');
    this.toast('FLOOR 0 · Energize bus stages S1 → S2 → S3 to unlock the Ion Core.', 'ion');
    this.emitSnapshot();
  }

  public proceedFromInterlude(): void {
    this.audio.ensure();
    this.audio.click();
    this.audio.stopWhistle();
    const next = this.interludeTo;
    const prevHp = this.player.hp;
    this.player = this.createPlayer();
    this.player.hp = Math.min(this.player.maxHp, Math.max(prevHp, 3));
    if (next === 0) {
      this.buildSecretFloor();
      this.audio.playMusic('ioncore');
    } else {
      this.buildFloor(next);
      this.audio.playMusic('infiltration');
    }
    this.mode = 'playing';
    this.emitSnapshot();
  }

  public toggleSfx(): void {
    this.audio.ensure();
    this.audio.setSfx(!this.audio.sfxOn);
    if (this.audio.sfxOn) {
      this.audio.click();
    } else {
      this.audio.stopWhistle();
    }
    this.emitSnapshot();
  }

  public toggleMusic(): void {
    this.audio.ensure();
    this.audio.setMusic(!this.audio.musicOn);
    if (this.audio.musicOn && this.mode === 'playing') {
      this.audio.playMusic(
        this.cfg.isSecret ? 'ioncore' : this.bombArmed ? 'chase' : 'infiltration',
      );
    }
    this.emitSnapshot();
  }

  public openDossier(open: boolean): void {
    this.dossierOpen = open;
    this.emitSnapshot();
  }

  public triggerInterludeAudioStart(): void {
    this.audio.ensure();
    this.audio.startWhistle();
  }

  public triggerInterludeServo(): void {
    this.audio.servo();
  }

  public triggerInterludeDing(): void {
    this.audio.ding();
  }

  public stopInterludeAudio(): void {
    this.audio.stopWhistle();
  }

  public unlockSecret(silent = false): void {
    this.cache = {
      shards: [true, true, true, true, true],
      unlocked: true,
      cleared: this.cache.cleared,
    };
    saveCache(this.cache);
    if (!silent) {
      this.audio.coreUnlock();
      this.toast('DEAD DROP VERIFIED · DYSON — Secret Floor 0 unlocked!', 'gold');
    }
    this.emitSnapshot();
  }

  public resetCache(): void {
    this.cache = {
      shards: [false, false, false, false, false],
      unlocked: false,
      cleared: false,
    };
    saveCache(this.cache);
    if (this.activeShard) {
      this.activeShard.collected = false;
      this.activeShard.whispered = false;
    }
    this.toast('Dead drop cache cleared.', 'neutral');
    this.emitSnapshot();
  }

  // ---- Geometry & Level Builders ----

  private pointInWall(x: number, y: number, pad = 0): boolean {
    for (const w of this.walls) {
      if (
        x >= w.x - pad &&
        x <= w.x + w.w + pad &&
        y >= w.y - pad &&
        y <= w.y + w.h + pad
      ) {
        return true;
      }
    }
    return false;
  }

  private freeSpot(tx: number, ty: number, r = 18): Vec2 {
    if (!this.pointInWall(tx, ty, r)) {
      return { x: tx, y: ty };
    }
    for (let rad = 16; rad <= 160; rad += 16) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
        const cx = clamp(tx + Math.cos(a) * rad, 36, W - 36);
        const cy = clamp(ty + Math.sin(a) * rad, 36, H - 36);
        if (!this.pointInWall(cx, cy, r)) {
          return { x: cx, y: cy };
        }
      }
    }
    return { x: tx, y: ty };
  }

  private hasLOS(ax: number, ay: number, bx: number, by: number): boolean {
    const d = dist(ax, ay, bx, by);
    const steps = Math.max(2, Math.ceil(d / 14));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + (bx - ax) * t;
      const sy = ay + (by - ay) * t;
      if (this.pointInWall(sx, sy, 2)) {
        return false;
      }
    }
    return true;
  }

  private collideWalls(ent: { x: number; y: number; r: number }): void {
    for (const w of this.walls) {
      const closestX = clamp(ent.x, w.x, w.x + w.w);
      const closestY = clamp(ent.y, w.y, w.y + w.h);
      const dx = ent.x - closestX;
      const dy = ent.y - closestY;
      const d2 = dx * dx + dy * dy;
      if (d2 < ent.r * ent.r) {
        const d = Math.sqrt(d2);
        if (d > 0.0001) {
          const push = ent.r - d;
          ent.x += (dx / d) * push;
          ent.y += (dy / d) * push;
        } else {
          // Inside rect fallback: push out along shallowest axis
          const dl = Math.abs(ent.x - w.x);
          const dr = Math.abs(w.x + w.w - ent.x);
          const dt = Math.abs(ent.y - w.y);
          const db = Math.abs(w.y + w.h - ent.y);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) ent.x = w.x - ent.r;
          else if (m === dr) ent.x = w.x + w.w + ent.r;
          else if (m === dt) ent.y = w.y - ent.r;
          else ent.y = w.y + w.h + ent.r;
        }
      }
    }
    ent.x = clamp(ent.x, 18 + ent.r, W - 18 - ent.r);
    ent.y = clamp(ent.y, 18 + ent.r, H - 18 - ent.r);
  }

  private addOuterWalls(): void {
    const t = 18;
    this.walls.push(
      { x: 0, y: 0, w: W, h: t, kind: 'outer' },
      { x: 0, y: H - t, w: W, h: t, kind: 'outer' },
      { x: 0, y: 0, w: t, h: H, kind: 'outer' },
      { x: W - t, y: 0, w: t, h: H, kind: 'outer' },
    );
  }

  private shardSpot(n: number): Vec2 {
    const cx = W / 2;
    const cy = 300;
    const size = Math.min(300 + 12 * n, 360);
    const half = size / 2;
    let raw: Vec2;
    switch (n) {
      case 1:
        raw = { x: 56, y: 56 };
        break;
      case 2:
        raw = { x: W - 56, y: 56 };
        break;
      case 3:
        raw = { x: cx - half + 36, y: cy - half + 36 };
        break;
      case 4:
        raw = { x: 56, y: H - 62 };
        break;
      case 5:
      default:
        raw = { x: W / 2, y: 52 };
        break;
    }
    return this.freeSpot(raw.x, raw.y, 16);
  }

  private buildFloor(n: number): void {
    this.floor = n;
    this.cfg = floorConfig(n);
    this.walls = [];
    this.bullets = [];
    this.particles = [];
    this.floatTexts = [];
    this.busStages = [];
    this.ringNodes = [];
    this.stageNext = 0;
    this.enemies = [];
    this.bombArmed = false;
    this.bombExploded = false;
    this.bombTimer = this.cfg.bombFuse;
    this.blastRadius = 0;
    this.lastBeepSec = -1;
    this.lastTickSec = -1;
    this.shake = 0;
    this.deniedCd = 0;

    this.addOuterWalls();

    const cx = W / 2;
    const cy = 300;
    const size = Math.min(300 + 12 * n, 360);
    const half = size / 2;
    const wt = 16;
    const gap = 88;
    const gapSide = (n - 1) % 4; // 0: bottom, 1: right, 2: top, 3: left

    // Outer vault perimeter with rotating entrance gap
    if (gapSide === 2) {
      this.walls.push(
        { x: cx - half, y: cy - half, w: half - gap / 2, h: wt, kind: 'vault' },
        { x: cx + gap / 2, y: cy - half, w: half - gap / 2, h: wt, kind: 'vault' },
      );
    } else {
      this.walls.push({ x: cx - half, y: cy - half, w: size, h: wt, kind: 'vault' });
    }

    if (gapSide === 0) {
      this.walls.push(
        { x: cx - half, y: cy + half - wt, w: half - gap / 2, h: wt, kind: 'vault' },
        { x: cx + gap / 2, y: cy + half - wt, w: half - gap / 2, h: wt, kind: 'vault' },
      );
    } else {
      this.walls.push({ x: cx - half, y: cy + half - wt, w: size, h: wt, kind: 'vault' });
    }

    if (gapSide === 3) {
      this.walls.push(
        { x: cx - half, y: cy - half, w: wt, h: half - gap / 2, kind: 'vault' },
        { x: cx - half, y: cy + gap / 2, w: wt, h: half - gap / 2, kind: 'vault' },
      );
    } else {
      this.walls.push({ x: cx - half, y: cy - half, w: wt, h: size, kind: 'vault' });
    }

    if (gapSide === 1) {
      this.walls.push(
        { x: cx + half - wt, y: cy - half, w: wt, h: half - gap / 2, kind: 'vault' },
        { x: cx + half - wt, y: cy + gap / 2, w: wt, h: half - gap / 2, kind: 'vault' },
      );
    } else {
      this.walls.push({ x: cx + half - wt, y: cy - half, w: wt, h: size, kind: 'vault' });
    }

    // Inner zig-zag baffles
    const bw = Math.round(half * 0.92);
    this.walls.push(
      { x: cx - half + wt, y: cy - 58, w: bw, h: 12, kind: 'baffle' },
      { x: cx + half - wt - bw, y: cy + 52, w: bw, h: 12, kind: 'baffle' },
    );

    // Side cover pillars for tactical peeking
    this.walls.push(
      { x: 118, y: 185, w: 22, h: 96, kind: 'baffle' },
      { x: W - 140, y: 185, w: 22, h: 96, kind: 'baffle' },
      { x: 118, y: 390, w: 22, h: 96, kind: 'baffle' },
      { x: W - 140, y: 390, w: 22, h: 96, kind: 'baffle' },
    );

    this.elevator = { x: cx - 42, y: H - 56, w: 84, h: 38 };
    this.bombPos = { x: cx - 20, y: cy + 2 };
    this.casePos = { x: cx + 24, y: cy + 2 };
    this.player.x = cx;
    this.player.y = H - 96;
    this.player.hasCase = false;

    // Hidden Dead Drop shard on floors 1..5
    if (n >= 1 && n <= 5 && !this.cache.shards[n - 1]) {
      const spot = this.shardSpot(n);
      this.activeShard = {
        floorIdx: n - 1,
        letter: CACHE_WORD[n - 1],
        x: spot.x,
        y: spot.y,
        collected: false,
        whispered: false,
        revealed: 0,
      };
    } else {
      this.activeShard = null;
    }

    // Spawn enemies with patrol loops
    const anchorSpots: Vec2[] = [
      { x: 86, y: 110 },
      { x: W - 86, y: 110 },
      { x: 86, y: H - 120 },
      { x: W - 86, y: H - 120 },
      { x: cx - half + 54, y: cy - half + 46 },
      { x: cx + half - 54, y: cy + half - 46 },
      { x: cx, y: 78 },
      { x: cx + half + 70, y: cy },
    ];
    const hp = n >= 3 ? 2 : 1;

    for (let i = 0; i < this.cfg.enemies; i++) {
      const base = anchorSpots[i % anchorSpots.length];
      const spawn = this.freeSpot(base.x, base.y, 18);
      const wp2 = this.freeSpot(
        base.x < cx ? base.x + 120 : base.x - 120,
        base.y < cy ? base.y + 70 : base.y - 70,
        18,
      );
      this.enemies.push({
        x: spawn.x,
        y: spawn.y,
        r: TUNE.enemyRadius,
        angle: Math.atan2(this.player.y - spawn.y, this.player.x - spawn.x),
        hp,
        maxHp: hp,
        fireCd: 0.5 + Math.random() * 0.9,
        state: 'patrol',
        waypoints: [spawn, wp2],
        wpIdx: 1,
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.4 + Math.random() * 1.2,
        hitFlash: 0,
        alertTime: 0,
      });
    }
  }

  private buildSecretFloor(): void {
    this.floor = 0;
    this.cfg = floorConfig(0);
    this.walls = [];
    this.bullets = [];
    this.particles = [];
    this.floatTexts = [];
    this.enemies = [];
    this.activeShard = null;
    this.bombArmed = false;
    this.bombExploded = false;
    this.bombTimer = this.cfg.bombFuse;
    this.blastRadius = 0;
    this.lastBeepSec = -1;
    this.lastTickSec = -1;
    this.shake = 0;
    this.stageNext = 0;
    this.deniedCd = 0;

    this.addOuterWalls();

    const cx = W / 2;
    const cy = 300;
    const half = 156;
    const wt = 14;
    const gap = 82;

    // Reactor core enclosure with gaps on all 4 sides
    this.walls.push(
      // Top
      { x: cx - half, y: cy - half, w: half - gap / 2, h: wt, kind: 'core' },
      { x: cx + gap / 2, y: cy - half, w: half - gap / 2, h: wt, kind: 'core' },
      // Bottom
      { x: cx - half, y: cy + half - wt, w: half - gap / 2, h: wt, kind: 'core' },
      { x: cx + gap / 2, y: cy + half - wt, w: half - gap / 2, h: wt, kind: 'core' },
      // Left
      { x: cx - half, y: cy - half, w: wt, h: half - gap / 2, kind: 'core' },
      { x: cx - half, y: cy + gap / 2, w: wt, h: half - gap / 2, kind: 'core' },
      // Right
      { x: cx + half - wt, y: cy - half, w: wt, h: half - gap / 2, kind: 'core' },
      { x: cx + half - wt, y: cy + gap / 2, w: wt, h: half - gap / 2, kind: 'core' },
      // Inner reactor baffles
      { x: cx - 96, y: cy - 62, w: 72, h: 10, kind: 'baffle' },
      { x: cx + 24, y: cy + 52, w: 72, h: 10, kind: 'baffle' },
      // Stepped corner bunkers
      { x: 146, y: 120, w: 80, h: 14, kind: 'baffle' },
      { x: 146, y: 120, w: 14, h: 66, kind: 'baffle' },
      { x: W - 226, y: 120, w: 80, h: 14, kind: 'baffle' },
      { x: W - 160, y: 120, w: 14, h: 66, kind: 'baffle' },
      { x: 146, y: H - 150, w: 80, h: 14, kind: 'baffle' },
      { x: W - 226, y: H - 150, w: 80, h: 14, kind: 'baffle' },
    );

    // 3 Bus stages in strict shed order: S1 -> S2 -> S3
    this.busStages = [
      {
        id: 0,
        label: 'S1',
        desc: 'Fe/Ni Inertial Buffer',
        x: 72,
        y: 96,
        r: 22,
        done: false,
        pulse: 0,
      },
      {
        id: 1,
        label: 'S2',
        desc: 'Cu/Al Superconducting Bus',
        x: W - 72,
        y: 96,
        r: 22,
        done: false,
        pulse: 1.8,
      },
      {
        id: 2,
        label: 'S3',
        desc: 'Gemstone Optical Gate',
        x: W - 72,
        y: H - 96,
        r: 22,
        done: false,
        pulse: 3.4,
      },
    ];

    // 8 orbiting ring-node hazards (alternating red/green, CW/CCW at radius 258)
    this.ringNodes = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const even = i % 2 === 0;
      this.ringNodes.push({
        angle: a,
        speed: even ? 0.52 : -0.44,
        dist: 258,
        r: 10,
        color: even ? '#ef4444' : '#34d399',
        hitCd: 0,
      });
    }

    this.elevator = { x: cx - 42, y: H - 56, w: 84, h: 38 };
    this.bombPos = { x: cx - 22, y: cy };
    this.casePos = { x: cx + 22, y: cy };
    this.player.x = cx;
    this.player.y = H - 96;
    this.player.hasCase = false;

    const spawns: Vec2[] = [
      { x: 96, y: 185 },
      { x: W - 96, y: 185 },
      { x: 96, y: H - 180 },
      { x: W - 96, y: H - 180 },
      { x: cx, y: 68 },
      { x: cx, y: cy - 92 },
    ];
    for (let i = 0; i < this.cfg.enemies; i++) {
      const s = this.freeSpot(spawns[i % spawns.length].x, spawns[i % spawns.length].y, 18);
      const wp2 = this.freeSpot(s.x < cx ? s.x + 110 : s.x - 110, s.y + (i % 2 === 0 ? 50 : -50), 18);
      this.enemies.push({
        x: s.x,
        y: s.y,
        r: TUNE.enemyRadius,
        angle: Math.atan2(cy - s.y, cx - s.x),
        hp: 2,
        maxHp: 2,
        fireCd: 0.4 + Math.random() * 0.6,
        state: 'patrol',
        waypoints: [s, wp2],
        wpIdx: 1,
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.2 + Math.random(),
        hitFlash: 0,
        alertTime: 0,
      });
    }
  }

  // ---- Particles & Feedback ----

  private burst(x: number, y: number, color: string, count = 10, speed = 130): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.85);
      const life = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life,
        maxLife: life,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private addText(x: number, y: number, text: string, color: string): void {
    this.floatTexts.push({
      x,
      y,
      vy: -36,
      text,
      color,
      life: 1.0,
      maxLife: 1.0,
    });
  }

  private hurtPlayer(amount: number, reason: string): void {
    if (this.player.invuln > 0 || this.mode !== 'playing') return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invuln = 1.1;
    this.shake = Math.max(this.shake, 9);
    this.audio.hit();
    this.burst(this.player.x, this.player.y, '#ef4444', 14, 150);
    if (this.player.hp <= 0) {
      this.triggerGameOver(reason);
    }
    this.emitSnapshot();
  }

  private triggerGameOver(reason: string): void {
    this.mode = 'gameover';
    this.endReason = reason;
    this.audio.gameOver();
    this.audio.playMusic('none');
    this.emitSnapshot();
  }

  private completeFloor(): void {
    this.score += this.cfg.isSecret ? 1200 : 350 + this.floor * 100;
    this.audio.victory();
    if (this.cfg.isSecret) {
      this.cache.cleared = true;
      saveCache(this.cache);
      this.mode = 'secret_victory';
      this.dossierOpen = true;
      this.audio.playMusic('none');
      this.emitSnapshot();
      return;
    }

    const from = this.floor;
    const to = this.floor + 1;
    this.interludeFrom = from;
    this.interludeTo = to;
    this.interludeLine = SPY_LINES[(from - 1) % SPY_LINES.length];
    if (to >= 1 && to <= 5 && !this.cache.shards[to - 1]) {
      this.interludeHint = CACHE_HINTS[to - 1];
    } else if (this.cache.unlocked) {
      this.interludeHint = 'Dead drop DYSON complete. Floor 0 awaits in the dossier panel.';
    } else {
      this.interludeHint = '';
    }
    this.mode = 'interlude';
    this.audio.playMusic('none');
    this.emitSnapshot();
  }

  // ---- Main Simulation Tick ----

  private startLoop(): void {
    this.lastTs = performance.now();
    const step = (ts: number) => {
      const dt = Math.min((ts - this.lastTs) / 1000, 0.05);
      this.lastTs = ts;
      this.time += dt;
      this.update(dt);
      this.draw();
      this.rafId = window.requestAnimationFrame(step);
    };
    this.rafId = window.requestAnimationFrame(step);
  }

  private update(dt: number): void {
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);

    // Keep ring nodes spinning subtly on Floor 0 title preview too
    for (const rn of this.ringNodes) {
      rn.angle += rn.speed * dt;
      if (rn.hitCd > 0) rn.hitCd = Math.max(0, rn.hitCd - dt);
    }

    // Live animated title screen: guards patrol and agent tracks cursor
    if (this.mode === 'title') {
      this.player.angle = Math.atan2(
        this.mouse.y - this.player.y,
        this.mouse.x - this.player.x,
      );
      for (const en of this.enemies) {
        const wp = en.waypoints[en.wpIdx % en.waypoints.length];
        const dw = dist(en.x, en.y, wp.x, wp.y);
        if (dw < 12) {
          en.wpIdx = (en.wpIdx + 1) % en.waypoints.length;
        } else {
          const a = Math.atan2(wp.y - en.y, wp.x - en.x);
          en.x += Math.cos(a) * this.cfg.enemySpeed * 0.45 * dt;
          en.y += Math.sin(a) * this.cfg.enemySpeed * 0.45 * dt;
          en.angle = a;
          this.collideWalls(en);
        }
      }
      return;
    }

    if (this.mode !== 'playing') return;

    if (this.deniedCd > 0) this.deniedCd = Math.max(0, this.deniedCd - dt);

    // Player movement vector
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (this.moveStick.active) {
      const dx = this.moveStick.x - this.moveStick.sx;
      const dy = this.moveStick.y - this.moveStick.sy;
      const mag = Math.hypot(dx, dy);
      if (mag > 6) {
        const strength = Math.min(mag / 46, 1);
        mx = (dx / mag) * strength;
        my = (dy / mag) * strength;
      }
    }

    const mLen = Math.hypot(mx, my);
    if (mLen > 1) {
      mx /= mLen;
      my /= mLen;
    }

    if (mLen > 0.05) {
      this.player.walkPhase += dt * 11;
    }
    this.player.x += mx * TUNE.playerSpeed * dt;
    this.player.y += my * TUNE.playerSpeed * dt;
    this.collideWalls(this.player);

    // Aiming & shooting
    let firing = this.mouseDown || this.keys.has('Space');
    if (this.aimStick.active) {
      const dx = this.aimStick.x - this.aimStick.sx;
      const dy = this.aimStick.y - this.aimStick.sy;
      if (Math.hypot(dx, dy) > 10) {
        this.player.angle = Math.atan2(dy, dx);
        firing = true;
      }
    } else {
      this.player.angle = Math.atan2(
        this.mouse.y - this.player.y,
        this.mouse.x - this.player.x,
      );
    }

    if (this.player.invuln > 0) this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.player.fireCd > 0) this.player.fireCd = Math.max(0, this.player.fireCd - dt);
    if (this.player.muzzle > 0) this.player.muzzle = Math.max(0, this.player.muzzle - dt);

    if (firing && this.player.fireCd <= 0) {
      this.player.fireCd = TUNE.playerFireDelay;
      this.player.muzzle = 0.08;
      const speed = TUNE.playerBulletSpeed;
      const ox = this.player.x + Math.cos(this.player.angle) * 16;
      const oy = this.player.y + Math.sin(this.player.angle) * 16;
      this.bullets.push({
        x: ox,
        y: oy,
        vx: Math.cos(this.player.angle) * speed,
        vy: Math.sin(this.player.angle) * speed,
        r: TUNE.bulletRadius,
        from: 'player',
        life: 1.8,
      });
      this.audio.shoot();
      this.shake = Math.max(this.shake, 1.8);
    }

    // Dead drop shard proximity & pickup
    if (this.activeShard && !this.activeShard.collected) {
      const d = dist(this.player.x, this.player.y, this.activeShard.x, this.activeShard.y);
      const targetReveal = d < 150 ? clamp(1 - (d - 45) / 105, 0.25, 1) : 0;
      this.activeShard.revealed += (targetReveal - this.activeShard.revealed) * Math.min(1, dt * 8);

      if (d < 100 && !this.activeShard.whispered) {
        this.activeShard.whispered = true;
        this.audio.shardSparkle();
        this.toast(`Something glints in the shadow — "${this.activeShard.letter}"`, 'gold');
      }
      if (d < 26) {
        this.activeShard.collected = true;
        this.cache.shards[this.activeShard.floorIdx] = true;
        const allFound = this.cache.shards.every(Boolean);
        if (allFound) {
          this.cache.unlocked = true;
          this.audio.coreUnlock();
          this.toast('DEAD DROP COMPLETE: DYSON · Secret Floor 0 unlocked!', 'gold');
        } else {
          this.audio.shardSparkle();
          const count = this.cache.shards.filter(Boolean).length;
          this.toast(
            `Dead drop shard "${this.activeShard.letter}" recovered (${count}/5).`,
            'gold',
          );
        }
        saveCache(this.cache);
        this.burst(this.activeShard.x, this.activeShard.y, '#fbbf24', 18, 120);
        this.addText(this.activeShard.x, this.activeShard.y - 10, `SHARD ${this.activeShard.letter}`, '#fbbf24');
        this.emitSnapshot();
      }
    }

    // Floor 0 bus stages (strict S1 -> S2 -> S3 order)
    if (this.cfg.isSecret && this.busStages.length > 0) {
      for (const st of this.busStages) {
        st.pulse += dt * 3;
        if (st.done) continue;
        if (dist(this.player.x, this.player.y, st.x, st.y) < st.r + this.player.r + 4) {
          if (st.id === this.stageNext) {
            st.done = true;
            this.stageNext++;
            this.score += 150;
            this.burst(st.x, st.y, '#38d6f5', 18, 130);
            if (this.stageNext >= this.busStages.length) {
              this.audio.coreUnlock();
              this.toast('ION CORE UNLOCKED · Retrieve the core briefcase!', 'ion');
              this.addText(st.x, st.y - 14, 'CORE OPEN', '#38d6f5');
            } else {
              this.audio.stageOn(st.id);
              this.addText(st.x, st.y - 14, `${st.label} ENERGIZED`, '#38d6f5');
              this.toast(
                `${st.label} (${st.desc}) energized. Proceed to ${this.busStages[this.stageNext].label}.`,
                'ion',
              );
            }
            this.emitSnapshot();
          } else if (this.deniedCd <= 0) {
            this.deniedCd = 1.6;
            this.audio.denied();
            this.toast(
              `Sequence fault: energize ${this.busStages[this.stageNext].label} first.`,
              'danger',
            );
            this.addText(st.x, st.y - 14, 'OUT OF ORDER', '#f87171');
          }
        }
      }

      // Orbiting ring-node hazards
      const cx = W / 2;
      const cy = 300;
      for (const rn of this.ringNodes) {
        const nx = cx + Math.cos(rn.angle) * rn.dist;
        const ny = cy + Math.sin(rn.angle) * rn.dist;
        if (rn.hitCd <= 0 && dist(this.player.x, this.player.y, nx, ny) < rn.r + this.player.r) {
          rn.hitCd = 0.7;
          this.hurtPlayer(1, 'Struck by an orbiting Dyson ring-node capacitor.');
        }
      }
    }

    // Briefcase pickup & bomb arming
    if (!this.player.hasCase) {
      const dc = dist(this.player.x, this.player.y, this.casePos.x, this.casePos.y);
      if (dc < 30) {
        if (this.cfg.isSecret && this.stageNext < this.busStages.length) {
          if (this.deniedCd <= 0) {
            this.deniedCd = 1.5;
            this.audio.denied();
            this.toast(
              `Core sealed. Energize ${this.busStages[this.stageNext].label} first.`,
              'danger',
            );
          }
        } else {
          this.player.hasCase = true;
          this.bombArmed = true;
          this.bombTimer = this.cfg.bombFuse;
          this.lastBeepSec = Math.ceil(this.bombTimer);
          this.lastTickSec = Math.ceil(this.bombTimer);
          this.audio.pickup();
          if (!this.cfg.isSecret) {
            this.audio.playMusic('chase');
          }
          this.burst(this.casePos.x, this.casePos.y, '#f5b942', 20, 150);
          this.addText(this.casePos.x, this.casePos.y - 14, 'BOMB ARMED!', '#f5b942');
          this.toast('Briefcase secured — fuse armed! Reach the bottom elevator!', 'gold');
          this.emitSnapshot();
        }
      }
    }

    // Bomb fuse & expanding blast
    if (this.bombArmed && !this.bombExploded) {
      this.bombTimer = Math.max(0, this.bombTimer - dt);
      const sec = Math.ceil(this.bombTimer);
      if (this.bombTimer <= 5 && sec !== this.lastBeepSec && sec > 0) {
        this.lastBeepSec = sec;
        this.audio.beep(true);
      } else if (this.bombTimer > 5 && sec % 2 === 0 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        this.audio.beep(false);
      }
      if (this.bombTimer <= 0) {
        this.bombExploded = true;
        this.blastRadius = 18;
        this.shake = 16;
        this.audio.boom();
        this.burst(this.bombPos.x, this.bombPos.y, '#f97316', 38, 260);
        this.toast('DETONATION — outrun the shockwave!', 'danger');
      }
    } else if (this.bombExploded) {
      this.blastRadius += this.cfg.blastSpeed * dt;
      const dp = dist(this.player.x, this.player.y, this.bombPos.x, this.bombPos.y);
      if (dp <= this.blastRadius) {
        this.triggerGameOver('Caught in the vault blast wave.');
        return;
      }
      if (this.blastRadius >= 900) {
        this.triggerGameOver('The floor collapsed before you reached the elevator.');
        return;
      }
    }

    // Check elevator extraction
    if (this.player.hasCase) {
      const e = this.elevator;
      if (
        this.player.x >= e.x + 4 &&
        this.player.x <= e.x + e.w - 4 &&
        this.player.y >= e.y - 4 &&
        this.player.y <= e.y + e.h + 4
      ) {
        this.completeFloor();
        return;
      }
    }

    // Update enemies
    for (let i = 0; i < this.enemies.length; i++) {
      const en = this.enemies[i];
      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);
      if (en.fireCd > 0) en.fireCd = Math.max(0, en.fireCd - dt);

      const dToPlayer = dist(en.x, en.y, this.player.x, this.player.y);
      const sees =
        dToPlayer <= this.cfg.enemySight &&
        this.hasLOS(en.x, en.y, this.player.x, this.player.y);

      if (sees) {
        if (en.state !== 'alert') {
          en.state = 'alert';
          en.alertTime = 0.6;
          this.audio.alarm();
        }
      } else if (en.state === 'alert' && dToPlayer > this.cfg.enemySight * 1.45) {
        en.state = 'patrol';
      }

      if (en.alertTime > 0) en.alertTime = Math.max(0, en.alertTime - dt);

      let vx = 0;
      let vy = 0;

      if (en.state === 'patrol') {
        const wp = en.waypoints[en.wpIdx % en.waypoints.length];
        const dw = dist(en.x, en.y, wp.x, wp.y);
        if (dw < 12) {
          en.wpIdx = (en.wpIdx + 1) % en.waypoints.length;
        } else {
          const a = Math.atan2(wp.y - en.y, wp.x - en.x);
          vx = Math.cos(a) * this.cfg.enemySpeed * 0.58;
          vy = Math.sin(a) * this.cfg.enemySpeed * 0.58;
          en.angle = a;
        }
      } else {
        const a = Math.atan2(this.player.y - en.y, this.player.x - en.x);
        en.angle = a;

        en.strafeTimer -= dt;
        if (en.strafeTimer <= 0) {
          en.strafeDir *= -1;
          en.strafeTimer = 1.1 + Math.random() * 1.3;
        }

        // Hold ~170px range while strafing
        const preferred = 170;
        let radVel = 0;
        if (dToPlayer > preferred + 28) radVel = 1;
        else if (dToPlayer < preferred - 34) radVel = -0.65;

        const tangX = -Math.sin(a) * en.strafeDir;
        const tangY = Math.cos(a) * en.strafeDir;

        vx = (Math.cos(a) * radVel + tangX * 0.65) * this.cfg.enemySpeed;
        vy = (Math.sin(a) * radVel + tangY * 0.65) * this.cfg.enemySpeed;

        if (sees && en.fireCd <= 0) {
          en.fireCd = this.cfg.enemyFireDelay * (0.85 + Math.random() * 0.3);
          const spread = (Math.random() - 0.5) * 0.22; // ±0.11 rad
          const shotAngle = a + spread;
          this.bullets.push({
            x: en.x + Math.cos(shotAngle) * 16,
            y: en.y + Math.sin(shotAngle) * 16,
            vx: Math.cos(shotAngle) * TUNE.enemyBulletSpeed,
            vy: Math.sin(shotAngle) * TUNE.enemyBulletSpeed,
            r: TUNE.bulletRadius,
            from: 'enemy',
            life: 2.2,
          });
          this.audio.enemyShoot();
        }
      }

      // Separation force
      for (let j = 0; j < this.enemies.length; j++) {
        if (i === j) continue;
        const o = this.enemies[j];
        const d = dist(en.x, en.y, o.x, o.y);
        if (d > 0 && d < 36) {
          const push = ((36 - d) / 36) * 90;
          vx += ((en.x - o.x) / d) * push;
          vy += ((en.y - o.y) / d) * push;
        }
      }

      en.x += vx * dt;
      en.y += vy * dt;
      this.collideWalls(en);
    }

    // Update bullets
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || this.pointInWall(b.x, b.y, 1)) {
        this.burst(b.x, b.y, b.from === 'player' ? '#f5b942' : '#fb7185', 4, 70);
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.from === 'player') {
        let hit = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const en = this.enemies[j];
          if (dist(b.x, b.y, en.x, en.y) < en.r + b.r + 2) {
            en.hp -= 1;
            en.hitFlash = 0.14;
            en.state = 'alert';
            this.audio.hit();
            this.burst(b.x, b.y, '#fbbf24', 8, 120);
            if (en.hp <= 0) {
              this.enemies.splice(j, 1);
              this.kills++;
              this.score += this.cfg.isSecret ? 180 : 100;
              this.burst(en.x, en.y, '#f97316', 16, 150);
              this.addText(en.x, en.y - 10, this.cfg.isSecret ? '+180' : '+100', '#fcd34d');
            }
            hit = true;
            break;
          }
        }
        if (hit) {
          this.bullets.splice(i, 1);
        }
      } else {
        if (dist(b.x, b.y, this.player.x, this.player.y) < this.player.r + b.r) {
          this.bullets.splice(i, 1);
          this.hurtPlayer(1, 'Eliminated by vault security fire.');
        }
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    // Update floating texts
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatTexts.splice(i, 1);
      }
    }

    // Throttled HUD emission (~12 Hz)
    this.hudTick += dt;
    if (this.hudTick >= 0.08) {
      this.hudTick = 0;
      this.emitSnapshot();
    }
  }

  // ---- Canvas Renderer ----

  private draw(): void {
    const ctx = this.ctx;
    ctx.save();

    if (this.shake > 0.2) {
      ctx.translate(
        (Math.random() - 0.5) * this.shake,
        (Math.random() - 0.5) * this.shake,
      );
    }

    // Floor base
    if (this.tilePattern) {
      ctx.fillStyle = this.tilePattern;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#0d1422';
      ctx.fillRect(0, 0, W, H);
    }

    // Atmospheric radial room tint (kept crisp and readable)
    const cx = W / 2;
    const cy = 300;
    const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 560);
    if (this.cfg.isSecret) {
      bgGrad.addColorStop(0, 'rgba(56, 214, 245, 0.22)');
      bgGrad.addColorStop(0.5, 'rgba(245, 185, 66, 0.08)');
      bgGrad.addColorStop(1, 'rgba(7, 12, 24, 0.42)');
    } else if (this.bombArmed) {
      const pulse = 0.14 + Math.sin(this.time * 8) * 0.05;
      bgGrad.addColorStop(0, `rgba(239, 68, 68, ${pulse})`);
      bgGrad.addColorStop(1, 'rgba(7, 12, 24, 0.34)');
    } else {
      bgGrad.addColorStop(0, 'rgba(245, 185, 66, 0.14)');
      bgGrad.addColorStop(0.55, 'rgba(56, 102, 168, 0.06)');
      bgGrad.addColorStop(1, 'rgba(7, 12, 24, 0.34)');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle floor markings on Floor 0
    if (this.cfg.isSecret) {
      this.drawSecretFloorMarkings(ctx, cx, cy);
    } else {
      // Subtle architectural vault floor outline
      const size = Math.min(300 + 12 * this.floor, 360);
      ctx.fillStyle = 'rgba(212, 166, 74, 0.035)';
      ctx.fillRect(cx - size / 2 + 12, cy - size / 2 + 12, size - 24, size - 24);
      ctx.strokeStyle = 'rgba(212, 166, 74, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(cx - size / 2 + 18, cy - size / 2 + 18, size - 36, size - 36);
      ctx.setLineDash([]);
    }

    // Elevator bay (bottom center)
    this.drawElevator(ctx);

    // Bus stages on Floor 0
    for (const st of this.busStages) {
      this.drawBusStage(ctx, st);
    }

    // Hidden Dead Drop shard
    if (this.activeShard && !this.activeShard.collected && this.activeShard.revealed > 0.02) {
      this.drawShard(ctx, this.activeShard);
    }

    // Walls with subtle drop shadows & bevel highlights
    this.drawWalls(ctx);

    // Bomb & Briefcase
    this.drawBomb(ctx);
    if (!this.player.hasCase) {
      this.drawBriefcase(ctx);
    }

    // Orbiting ring-node hazards (Floor 0)
    if (this.cfg.isSecret) {
      this.drawRingNodes(ctx, cx, cy);
    }

    // Enemies
    for (const en of this.enemies) {
      this.drawEnemy(ctx, en);
    }

    // Player
    this.drawPlayer(ctx);

    // Bullets
    for (const b of this.bullets) {
      ctx.save();
      ctx.shadowBlur = 10;
      ctx.shadowColor = b.from === 'player' ? '#f5b942' : '#fb7185';
      ctx.fillStyle = b.from === 'player' ? '#fde68a' : '#fda4af';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Blast wave
    if (this.bombExploded) {
      const grad = ctx.createRadialGradient(
        this.bombPos.x,
        this.bombPos.y,
        Math.max(4, this.blastRadius - 60),
        this.bombPos.x,
        this.bombPos.y,
        this.blastRadius,
      );
      grad.addColorStop(0, 'rgba(254, 215, 170, 0.06)');
      grad.addColorStop(0.65, 'rgba(249, 115, 22, 0.34)');
      grad.addColorStop(0.95, 'rgba(239, 68, 68, 0.72)');
      grad.addColorStop(1, 'rgba(255, 247, 237, 0.92)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(this.bombPos.x, this.bombPos.y, this.blastRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Particles
    for (const p of this.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating feedback text
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Crosshair (desktop play)
    if (this.mode === 'playing' && !this.isTouchDevice) {
      ctx.save();
      ctx.translate(this.mouse.x, this.mouse.y);
      ctx.strokeStyle = 'rgba(245, 185, 66, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.moveTo(-12, 0);
      ctx.lineTo(-4, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(12, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(0, -4);
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 12);
      ctx.stroke();
      ctx.restore();
    }

    // Touch twin-sticks overlay
    if (this.mode === 'playing' && this.isTouchDevice) {
      this.drawStick(ctx, this.moveStick, 'rgba(245, 185, 66, 0.55)');
      this.drawStick(ctx, this.aimStick, 'rgba(239, 68, 68, 0.55)');
    }

    ctx.restore();
  }

  private drawSecretFloorMarkings(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
  ): void {
    // Concentric Dyson orbital tracks
    ctx.strokeStyle = 'rgba(56, 214, 245, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.arc(cx, cy, 258, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(245, 185, 66, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 92, 0, Math.PI * 2);
    ctx.stroke();

    // Bus conduit lines linking S1 -> S2 -> S3 -> Core
    ctx.save();
    ctx.lineWidth = 2;
    for (let i = 0; i < this.busStages.length; i++) {
      const st = this.busStages[i];
      const next = i < this.busStages.length - 1 ? this.busStages[i + 1] : { x: cx, y: cy };
      ctx.strokeStyle = st.done
        ? 'rgba(56, 214, 245, 0.65)'
        : 'rgba(148, 163, 184, 0.16)';
      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
    }
    ctx.restore();

    // Central glow
    const coreGlow = ctx.createRadialGradient(cx, cy, 6, cx, cy, 80);
    const unlocked = this.stageNext >= this.busStages.length;
    coreGlow.addColorStop(0, unlocked ? 'rgba(56, 214, 245, 0.32)' : 'rgba(245, 185, 66, 0.16)');
    coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = coreGlow;
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawElevator(ctx: CanvasRenderingContext2D): void {
    const e = this.elevator;
    const ready = this.player.hasCase;
    ctx.save();
    if (ready) {
      const pulse = 0.55 + Math.sin(this.time * 7) * 0.25;
      ctx.shadowBlur = 18;
      ctx.shadowColor = '#34d399';
      ctx.fillStyle = `rgba(16, 185, 129, ${pulse * 0.35})`;
      ctx.fillRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
    }
    ctx.fillStyle = ready ? '#0b3228' : '#182132';
    ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.strokeStyle = ready ? '#34d399' : '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(e.x, e.y, e.w, e.h);

    // Center door seam
    ctx.strokeStyle = ready ? '#6ee7b7' : '#334155';
    ctx.beginPath();
    ctx.moveTo(e.x + e.w / 2, e.y + 4);
    ctx.lineTo(e.x + e.w / 2, e.y + e.h - 4);
    ctx.stroke();

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = ready ? '#a7f3d0' : '#94a3b8';
    ctx.fillText(ready ? 'EXTRACT' : 'ELEVATOR', e.x + e.w / 2, e.y - 6);
    ctx.restore();
  }

  private drawBusStage(ctx: CanvasRenderingContext2D, st: BusStage): void {
    const isNext = !st.done && st.id === this.stageNext;
    ctx.save();
    const glow = st.done ? '#38d6f5' : isNext ? '#f5b942' : '#475569';
    if (st.done || isNext) {
      ctx.shadowBlur = isNext ? 14 + Math.sin(st.pulse) * 6 : 12;
      ctx.shadowColor = glow;
    }
    ctx.fillStyle = st.done
      ? 'rgba(56, 214, 245, 0.25)'
      : isNext
        ? 'rgba(245, 185, 66, 0.2)'
        : 'rgba(30, 41, 59, 0.7)';
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = glow;
    ctx.stroke();

    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = st.done ? '#e0f2fe' : isNext ? '#fef3c7' : '#94a3b8';
    ctx.fillText(st.label, st.x, st.y);
    ctx.restore();
  }

  private drawRingNodes(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    for (const rn of this.ringNodes) {
      const nx = cx + Math.cos(rn.angle) * rn.dist;
      const ny = cy + Math.sin(rn.angle) * rn.dist;
      ctx.save();
      ctx.shadowBlur = 12;
      ctx.shadowColor = rn.color;
      ctx.fillStyle = rn.color;
      ctx.beginPath();
      ctx.arc(nx, ny, rn.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(nx, ny, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawShard(ctx: CanvasRenderingContext2D, sh: ShardPickup): void {
    ctx.save();
    ctx.translate(sh.x, sh.y);
    const pulse = 0.8 + Math.sin(this.time * 6) * 0.2;
    ctx.globalAlpha = sh.revealed * pulse;
    ctx.shadowBlur = 14;
    ctx.shadowColor = '#fbbf24';
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  }

  private drawWalls(ctx: CanvasRenderingContext2D): void {
    for (const w of this.walls) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(w.x + 3, w.y + 4, w.w, w.h);

      if (w.kind === 'core') {
        ctx.fillStyle = '#1e405e';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(56, 214, 245, 0.85)';
      } else if (w.kind === 'vault') {
        ctx.fillStyle = '#334666';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(245, 185, 66, 0.7)';
      } else if (w.kind === 'baffle') {
        ctx.fillStyle = '#3c5070';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(186, 204, 230, 0.55)';
      } else {
        ctx.fillStyle = '#22314d';
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      }
      ctx.lineWidth = 1.25;
      ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
    }
  }

  private drawBomb(ctx: CanvasRenderingContext2D): void {
    if (this.bombExploded) return;
    ctx.save();
    ctx.translate(this.bombPos.x, this.bombPos.y);
    const blink = this.bombArmed
      ? Math.sin(this.time * (this.bombTimer <= 5 ? 20 : 8)) > 0
      : false;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.bombArmed ? '#ef4444' : '#64748b';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = blink ? '#ffedd5' : this.bombArmed ? '#ef4444' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    if (this.bombArmed) {
      ctx.font = '700 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText(`${this.bombTimer.toFixed(1)}s`, 0, -16);
    }
    ctx.restore();
  }

  private drawBriefcase(ctx: CanvasRenderingContext2D): void {
    const locked = this.cfg.isSecret && this.stageNext < this.busStages.length;
    ctx.save();
    ctx.translate(this.casePos.x, this.casePos.y);
    const bob = Math.sin(this.time * 4) * 1.6;
    ctx.translate(0, bob);

    if (!locked) {
      ctx.shadowBlur = 14;
      ctx.shadowColor = this.cfg.isSecret ? '#38d6f5' : '#f5b942';
    }
    ctx.fillStyle = locked ? '#334155' : this.cfg.isSecret ? '#0284c7' : '#d97706';
    ctx.fillRect(-11, -8, 22, 16);
    ctx.strokeStyle = locked ? '#64748b' : this.cfg.isSecret ? '#bae6fd' : '#fef3c7';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-11, -8, 22, 16);

    // Handle
    ctx.strokeRect(-4, -12, 8, 4);
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;

    // Objective directional chevron around player during active play
    if (this.mode === 'playing') {
      let target: Vec2 = this.casePos;
      let color = this.cfg.isSecret ? '#38d6f5' : '#f5b942';
      if (p.hasCase) {
        target = {
          x: this.elevator.x + this.elevator.w / 2,
          y: this.elevator.y + this.elevator.h / 2,
        };
        color = '#34d399';
      } else if (this.cfg.isSecret && this.stageNext < this.busStages.length) {
        const nextSt = this.busStages[this.stageNext];
        target = { x: nextSt.x, y: nextSt.y };
        color = '#38d6f5';
      }
      const td = dist(p.x, p.y, target.x, target.y);
      if (td > 54) {
        const ta = Math.atan2(target.y - p.y, target.x - p.x);
        ctx.save();
        ctx.translate(p.x + Math.cos(ta) * 28, p.y + Math.sin(ta) * 28);
        ctx.rotate(ta);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-4, -4);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.invuln > 0 && Math.floor(this.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Subtle player visibility ring
    ctx.strokeStyle = 'rgba(245, 185, 66, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, p.r + 5, 0, Math.PI * 2);
    ctx.stroke();

    // Ground shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(2, 5, p.r, p.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(p.angle);

    // Trench coat shoulders
    ctx.fillStyle = '#dec69f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 9.5, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8b6f47';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Silenced pistol barrel
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(6, 2.5, 15, 3.8);
    if (p.muzzle > 0) {
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(24, 4.4, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Briefcase tucked on left side when carried
    if (p.hasCase) {
      ctx.fillStyle = this.cfg.isSecret ? '#38d6f5' : '#f5b942';
      ctx.fillRect(-5, -14, 12, 6);
    }

    // Fedora crown
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 7.6, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, en: Enemy): void {
    // Flashlight / vision cone
    ctx.save();
    ctx.translate(en.x, en.y);
    ctx.rotate(en.angle);
    const coneLen = en.state === 'alert' ? 140 : 108;
    const coneGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, coneLen);
    if (en.state === 'alert') {
      coneGrad.addColorStop(0, 'rgba(239, 68, 68, 0.28)');
      coneGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      coneGrad.addColorStop(0, 'rgba(245, 185, 66, 0.16)');
      coneGrad.addColorStop(1, 'rgba(245, 185, 66, 0)');
    }
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, coneLen, -0.36, 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(en.x, en.y);

    // Subtle alert sightline
    if (en.state === 'alert' && en.alertTime > 0) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(en.angle) * 76, Math.sin(en.angle) * 76);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(2, 5, en.r, en.r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(en.angle);
    ctx.fillStyle =
      en.hitFlash > 0
        ? '#ffffff'
        : en.state === 'alert'
          ? '#dc2626'
          : '#64748b';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = en.state === 'alert' ? '#fecaca' : '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Weapon
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(6, 2, 13, 4);

    // Helmet
    ctx.fillStyle = en.state === 'alert' ? '#450a0a' : '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // HP pip indicator for armored guards (2 HP)
    if (en.maxHp > 1) {
      const barW = 22;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(en.x - barW / 2, en.y - 21, barW, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(en.x - barW / 2, en.y - 21, barW * (en.hp / en.maxHp), 4);
    }
  }

  private drawStick(ctx: CanvasRenderingContext2D, st: TouchStick, color: string): void {
    if (!st.active) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(st.sx, st.sy, 44, 0, Math.PI * 2);
    ctx.stroke();
    const dx = st.x - st.sx;
    const dy = st.y - st.sy;
    const mag = Math.hypot(dx, dy);
    const k = mag > 44 ? 44 / mag : 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(st.sx + dx * k, st.sy + dy * k, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Input Handling ----

  private toCanvasPoint(clientX: number, clientY: number): Vec2 {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: W / 2, y: H / 2 };
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA';

    if (
      !typing &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)
    ) {
      e.preventDefault();
    }

    if (!typing) {
      this.keys.add(e.code);
      if (e.key && e.key.length === 1 && /[a-zA-Z]/.test(e.key)) {
        this.keyBuffer = (this.keyBuffer + e.key.toUpperCase()).slice(-5);
        if (this.keyBuffer === CACHE_WORD && !this.cache.unlocked) {
          this.unlockSecret(false);
        }
      }
      if (this.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        this.startNewRun();
        return;
      }
      if (e.code === 'KeyR' && this.mode === 'gameover') {
        this.startNewRun();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    this.mouse = this.toCanvasPoint(e.clientX, e.clientY);
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button !== 0) return;
    this.audio.ensure();
    if (this.mode === 'title') {
      this.startNewRun();
      return;
    }
    this.mouseDown = true;
    this.mouse = this.toCanvasPoint(e.clientX, e.clientY);
  };

  private onMouseUp = (): void => {
    this.mouseDown = false;
  };

  private onTouchStart = (e: TouchEvent): void => {
    this.isTouchDevice = true;
    this.audio.ensure();
    if (this.mode !== 'playing') return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const pt = this.toCanvasPoint(t.clientX, t.clientY);
      if (pt.x < W / 2 && !this.moveStick.active) {
        this.moveStick = { active: true, id: t.identifier, sx: pt.x, sy: pt.y, x: pt.x, y: pt.y };
      } else if (pt.x >= W / 2 && !this.aimStick.active) {
        this.aimStick = { active: true, id: t.identifier, sx: pt.x, sy: pt.y, x: pt.x, y: pt.y };
      }
    }
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.mode !== 'playing') return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const pt = this.toCanvasPoint(t.clientX, t.clientY);
      if (this.moveStick.active && t.identifier === this.moveStick.id) {
        this.moveStick.x = pt.x;
        this.moveStick.y = pt.y;
      } else if (this.aimStick.active && t.identifier === this.aimStick.id) {
        this.aimStick.x = pt.x;
        this.aimStick.y = pt.y;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (this.moveStick.active && t.identifier === this.moveStick.id) {
        this.moveStick.active = false;
      }
      if (this.aimStick.active && t.identifier === this.aimStick.id) {
        this.aimStick.active = false;
      }
    }
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEnd);
    this.canvas.addEventListener('touchcancel', this.onTouchEnd);
  }

  private exposeDebugHooks(): void {
    const win = window as WindowWithGame;
    win.__game = {
      getFloor: () => this.floor,
      getMode: () => this.mode,
      getCache: () => ({ ...this.cache, shards: [...this.cache.shards] }),
      unlockSecret: () => this.unlockSecret(false),
      resetCache: () => this.resetCache(),
      startSecretFloor: () => this.startSecretFloor(),
      getShard: () => (this.activeShard ? { ...this.activeShard } : null),
      getStages: () => this.busStages.map((s) => ({ label: s.label, done: s.done })),
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      mode: this.mode,
      floor: this.floor,
      floorName: this.cfg.name,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      score: this.score,
      kills: this.kills,
      enemiesAlive: this.enemies.length,
      enemiesTotal: this.cfg.enemies,
      hasCase: this.player.hasCase,
      bombArmed: this.bombArmed,
      bombTimer: this.bombTimer,
      bombFuse: this.cfg.bombFuse,
      bombExploded: this.bombExploded,
      blastRadius: this.blastRadius,
      stagesDone: this.stageNext,
      stageNext: this.stageNext,
      isSecret: Boolean(this.cfg.isSecret),
      cache: {
        shards: [...this.cache.shards] as [boolean, boolean, boolean, boolean, boolean],
        unlocked: this.cache.unlocked,
        cleared: this.cache.cleared,
      },
      sfxOn: this.audio.sfxOn,
      musicOn: this.audio.musicOn,
      endReason: this.endReason,
      interludeFrom: this.interludeFrom,
      interludeTo: this.interludeTo,
      interludeLine: this.interludeLine,
      interludeHint: this.interludeHint,
      dossierOpen: this.dossierOpen,
      isTouchDevice: this.isTouchDevice,
    });
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchmove', this.onTouchMove);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    this.audio.destroy();
  }
}
