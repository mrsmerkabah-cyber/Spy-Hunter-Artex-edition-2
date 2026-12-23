export const W = 960;
export const H = 640;

export const TUNE = {
  playerSpeed: 220,
  playerFireDelay: 0.22,
  playerBulletSpeed: 520,
  enemyBulletSpeed: 300,
  playerRadius: 12,
  enemyRadius: 13,
  bulletRadius: 4,
} as const;

export interface FloorConfig {
  floorNum: number;
  name: string;
  enemies: number;
  enemySpeed: number;
  enemyFireDelay: number;
  enemySight: number;
  bombFuse: number;
  blastSpeed: number;
  isSecret?: boolean;
}

export const FLOOR_PRESETS: Record<number, Omit<FloorConfig, 'floorNum'>> = {
  1: {
    name: 'Lobby',
    enemies: 3,
    enemySpeed: 95,
    enemyFireDelay: 1.6,
    enemySight: 260,
    bombFuse: 14,
    blastSpeed: 130,
  },
  2: {
    name: 'Offices',
    enemies: 4,
    enemySpeed: 105,
    enemyFireDelay: 1.4,
    enemySight: 280,
    bombFuse: 13,
    blastSpeed: 140,
  },
  3: {
    name: 'Labs',
    enemies: 5,
    enemySpeed: 115,
    enemyFireDelay: 1.2,
    enemySight: 300,
    bombFuse: 12,
    blastSpeed: 150,
  },
};

export function floorConfig(n: number): FloorConfig {
  if (n === 0) {
    return {
      floorNum: 0,
      name: 'Ion Core Sub-Basement',
      enemies: 6,
      enemySpeed: 132,
      enemyFireDelay: 0.95,
      enemySight: 340,
      bombFuse: 16,
      blastSpeed: 175,
      isSecret: true,
    };
  }
  const preset = FLOOR_PRESETS[n];
  if (preset) {
    return { floorNum: n, ...preset };
  }
  return {
    floorNum: n,
    name: `Vault ${n}`,
    enemies: Math.min(4 + n, 8),
    enemySpeed: Math.min(115 + n * 4, 150),
    enemyFireDelay: Math.max(1.2 - n * 0.06, 0.7),
    enemySight: 300 + n * 5,
    bombFuse: Math.max(12 - (n - 3) * 0.5, 9),
    blastSpeed: 150 + (n - 3) * 8,
  };
}

export const CACHE_WORD = 'DYSON';
export const CACHE_KEY = 'floorrun-cache-v1';

export const CACHE_HINTS = [
  'His coat pocket ticks. Something small was palmed in the top-left corner of this floor...',
  'Top-right this time. Corners first, vault second, always...',
  'Inside the core, the pocket behind the first baffle hums when you pass...',
  'Bottom-left, by the wall the entry pad never faces...',
  'Top-centre, above the vault roof, where the whistle echoes...',
] as const;

export const SPY_LINES = [
  'Agent waits by the elevator, hands in trench-coat pockets...',
  'He whistles a little tune while the doors hesitate...',
  'Floor cleared. Somewhere above, another bomb ticks...',
  'The doors groan. The whistle doesn\'t stop...',
] as const;

export const DYSON_ART_SRC = '/src/assets/images/dyson_processor_1797987536665.jpg';

export const PROGRAM_OUTLINE = `PROGRAM: Cloak & Dagger — Floor Run

1. INIT
   Canvas 960 × 640 · 60 Hz fixed clamp
   Load dead-drop cache state (floorrun-cache-v1)
   Arm procedural Web Audio synth engine

2. BUILD FLOOR(n)
   Outer walls + bottom-center elevator bay
   Rotating center vault maze · gap = (n - 1) mod 4
   Inner zig-zag baffles · briefcase & bomb at core
   Plant hidden cipher shard D·Y·S·O·N (floors 1–5)
   Floor 0: reactor ring, 8 ring nodes, bus S1→S2→S3

3. UPDATE(dt)
   Player move (WASD / Arrows / left touch stick)
   Aim + shoot (mouse / Space / right touch stick)
   Enemy AI: patrol → LOS alert → strafe & fire
   Briefcase pickup arms fuse countdown
   Fuse 0 triggers expanding radial blast wave
   Reach elevator alive before blast consumes bay

4. INTERLUDE
   Elevator doors hesitate then part (2.2s)
   Spy whistles motif in E5–G5–A5–G5–E5–D5–C5
   Surface subtle whisper hint for floor shard

5. SECRET FLOOR 0
   Energize shed bus strictly in order: S1 → S2 → S3
   Extract core briefcase → Core Breached Dossier
   Live Metatron Codex 6-bit + ℝ⁴ lift encoder`;

export interface CacheState {
  shards: [boolean, boolean, boolean, boolean, boolean];
  unlocked: boolean;
  cleared: boolean;
}

export type GameMode =
  | 'title'
  | 'playing'
  | 'interlude'
  | 'gameover'
  | 'secret_victory';

export interface HudSnapshot {
  mode: GameMode;
  floor: number;
  floorName: string;
  hp: number;
  maxHp: number;
  score: number;
  kills: number;
  enemiesAlive: number;
  enemiesTotal: number;
  hasCase: boolean;
  bombArmed: boolean;
  bombTimer: number;
  bombFuse: number;
  bombExploded: boolean;
  blastRadius: number;
  stagesDone: number;
  stageNext: number;
  isSecret: boolean;
  cache: CacheState;
  sfxOn: boolean;
  musicOn: boolean;
  endReason: string;
  interludeFrom: number;
  interludeTo: number;
  interludeLine: string;
  interludeHint: string;
  dossierOpen: boolean;
  isTouchDevice: boolean;
}
