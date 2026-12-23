export type MusicTrack = 'infiltration' | 'chase' | 'ioncore' | 'none';

interface SynthStep {
  bass?: number;
  arp?: number;
  kick?: boolean;
  hat?: boolean;
}

const INFILTRATION_SEQ: SynthStep[] = [
  { bass: 55.0, arp: 220.0, hat: true },
  { arp: 261.63 },
  { arp: 329.63, hat: true },
  { bass: 55.0, arp: 246.94 },
  { bass: 51.91, arp: 207.65, hat: true },
  { arp: 246.94 },
  { arp: 311.13, hat: true },
  { arp: 207.65 },
  { bass: 49.0, arp: 196.0, hat: true },
  { arp: 233.08 },
  { arp: 293.66, hat: true },
  { bass: 49.0, arp: 220.0 },
  { bass: 51.91, arp: 207.65, hat: true },
  { arp: 261.63 },
  { arp: 293.66, hat: true },
  { arp: 246.94 },
];

const CHASE_SEQ: SynthStep[] = [
  { bass: 110.0, arp: 440.0, kick: true, hat: true },
  { bass: 110.0, arp: 523.25, hat: true },
  { bass: 130.81, arp: 440.0, kick: true, hat: true },
  { bass: 110.0, arp: 587.33, hat: true },
  { bass: 98.0, arp: 392.0, kick: true, hat: true },
  { bass: 98.0, arp: 493.88, hat: true },
  { bass: 123.47, arp: 440.0, kick: true, hat: true },
  { bass: 110.0, arp: 523.25, hat: true },
];

const IONCORE_SEQ: SynthStep[] = [
  { bass: 41.2, arp: 164.81, kick: true },
  { arp: 246.94, hat: true },
  { arp: 329.63 },
  { arp: 293.66, hat: true },
  { bass: 43.65, arp: 174.61, kick: true },
  { arp: 261.63, hat: true },
  { arp: 349.23 },
  { arp: 311.13, hat: true },
];

const WHISTLE_NOTES = [
  { f: 659.25, d: 0.22 }, // E5
  { f: 783.99, d: 0.22 }, // G5
  { f: 880.0, d: 0.34 },  // A5
  { f: 783.99, d: 0.18 }, // G5
  { f: 659.25, d: 0.24 }, // E5
  { f: 587.33, d: 0.22 }, // D5
  { f: 523.25, d: 0.38 }, // C5
  { f: 587.33, d: 0.24 }, // D5
  { f: 659.25, d: 0.42 }, // E5
];

export class GameAudio {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public sfxOn = true;
  public musicOn = true;

  private activeTrack: MusicTrack = 'none';
  private stepTimer: number | null = null;
  private stepIndex = 0;

  private whistleTimer: number | null = null;
  private whistleActive = false;

  public ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxOn ? 0.55 : 0;
        this.sfxGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicOn ? 0.19 : 0;
        this.musicGain.connect(this.ctx.destination);

        // Shared white-noise buffer for snares, explosions, and hats
        const sr = this.ctx.sampleRate;
        const buf = this.ctx.createBuffer(1, sr * 0.5, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public setSfx(on: boolean): void {
    this.sfxOn = on;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.03);
    }
  }

  public setMusic(on: boolean): void {
    this.musicOn = on;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(on ? 0.19 : 0, this.ctx.currentTime, 0.08);
    }
    if (!on) {
      this.stopMusicLoop();
    } else if (this.activeTrack !== 'none' && this.stepTimer === null) {
      this.startMusicLoop(this.activeTrack);
    }
  }

  public playMusic(track: MusicTrack): void {
    if (this.activeTrack === track && (this.stepTimer !== null || !this.musicOn || track === 'none')) {
      return;
    }
    this.activeTrack = track;
    this.stopMusicLoop();
    if (track === 'none' || !this.musicOn) return;
    this.startMusicLoop(track);
  }

  private stopMusicLoop(): void {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private startMusicLoop(track: MusicTrack): void {
    if (track === 'none') return;
    const seq =
      track === 'infiltration'
        ? INFILTRATION_SEQ
        : track === 'chase'
          ? CHASE_SEQ
          : IONCORE_SEQ;
    const stepMs = track === 'chase' ? 145 : track === 'ioncore' ? 240 : 255;
    this.stepIndex = 0;

    const tick = () => {
      if (!this.musicOn || !this.ctx || !this.musicGain || this.ctx.state !== 'running') {
        return;
      }
      const step = seq[this.stepIndex % seq.length];
      this.stepIndex++;
      const now = this.ctx.currentTime;

      if (step.bass) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = track === 'ioncore' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(step.bass, now);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(track === 'chase' ? 680 : 340, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(track === 'ioncore' ? 0.55 : 0.45, now + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, now + (stepMs / 1000) * 1.45);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + (stepMs / 1000) * 1.5);
      }

      if (step.arp) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = track === 'ioncore' ? 'sine' : 'square';
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(track === 'chase' ? 1200 : 880, now);
        osc.frequency.setValueAtTime(step.arp, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(track === 'infiltration' ? 0.14 : 0.18, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, now + (stepMs / 1000) * 0.9);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + (stepMs / 1000) * 0.95);
      }

      if (step.kick) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
        g.gain.setValueAtTime(0.5, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.14);
      }

      if (step.hat && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6500, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(track === 'chase' ? 0.12 : 0.06, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.04);
      }
    };

    tick();
    this.stepTimer = window.setInterval(tick, stepMs);
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    vol = 0.25,
    delay = 0,
  ): void {
    if (!this.sfxOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private noiseBurst(dur: number, vol: number, cutoff = 1200): void {
    if (!this.sfxOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(cutoff, now);
    flt.frequency.exponentialRampToValueAtTime(120, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  public shoot(): void {
    this.tone(720, 170, 0.085, 'square', 0.17);
    this.noiseBurst(0.045, 0.12, 2400);
  }

  public enemyShoot(): void {
    this.tone(360, 110, 0.11, 'sawtooth', 0.14);
  }

  public hit(): void {
    this.tone(240, 80, 0.09, 'sawtooth', 0.22);
    this.noiseBurst(0.06, 0.18, 900);
  }

  public pickup(): void {
    this.tone(523.25, 523.25, 0.09, 'triangle', 0.25, 0);
    this.tone(659.25, 659.25, 0.09, 'triangle', 0.25, 0.07);
    this.tone(783.99, 1046.5, 0.18, 'triangle', 0.28, 0.14);
  }

  public beep(urgent = false): void {
    this.tone(urgent ? 1320 : 940, urgent ? 1240 : 900, urgent ? 0.08 : 0.055, 'sine', urgent ? 0.22 : 0.11);
  }

  public boom(): void {
    this.tone(110, 28, 0.65, 'sawtooth', 0.45);
    this.noiseBurst(0.48, 0.48, 950);
  }

  public click(): void {
    this.tone(620, 420, 0.04, 'triangle', 0.15);
  }

  public ding(): void {
    this.tone(1046.5, 1046.5, 0.65, 'sine', 0.26, 0);
    this.tone(1567.98, 1567.98, 0.45, 'sine', 0.11, 0.01);
  }

  public servo(): void {
    this.tone(160, 95, 0.42, 'sawtooth', 0.08, 0);
    this.tone(210, 140, 0.36, 'triangle', 0.07, 0.06);
  }

  public stageOn(idx: number): void {
    const base = 360 + idx * 140;
    this.tone(base, base * 1.5, 0.2, 'triangle', 0.26, 0);
    this.tone(base * 1.5, base * 2, 0.24, 'sine', 0.2, 0.09);
  }

  public coreUnlock(): void {
    this.tone(329.63, 329.63, 0.18, 'triangle', 0.24, 0);
    this.tone(440, 440, 0.18, 'triangle', 0.24, 0.1);
    this.tone(554.37, 554.37, 0.18, 'triangle', 0.24, 0.2);
    this.tone(659.25, 880, 0.4, 'sine', 0.3, 0.32);
  }

  public denied(): void {
    this.tone(185, 140, 0.14, 'square', 0.2, 0);
    this.tone(145, 110, 0.18, 'square', 0.2, 0.14);
  }

  public alarm(): void {
    this.tone(440, 620, 0.16, 'sawtooth', 0.13, 0);
  }

  public shardSparkle(): void {
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((n, i) => {
      this.tone(n, n * 1.02, 0.22, 'sine', 0.18, i * 0.055);
    });
  }

  public gameOver(): void {
    this.tone(392, 349, 0.22, 'triangle', 0.25, 0);
    this.tone(329, 293, 0.24, 'triangle', 0.25, 0.18);
    this.tone(246, 196, 0.45, 'sawtooth', 0.22, 0.36);
  }

  public victory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, n, i === 3 ? 0.55 : 0.16, 'triangle', 0.26, i * 0.11);
    });
  }

  public startWhistle(): void {
    this.stopWhistle();
    if (!this.sfxOn) return;
    this.whistleActive = true;
    const playPhrase = () => {
      if (!this.whistleActive || !this.sfxOn) return;
      const ctx = this.ensure();
      if (!ctx || !this.sfxGain) return;
      let t = ctx.currentTime + 0.06;
      for (const note of WHISTLE_NOTES) {
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibG = ctx.createGain();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.f, t);
        vib.type = 'sine';
        vib.frequency.setValueAtTime(5.6, t);
        vibG.gain.setValueAtTime(note.f * 0.011, t);
        vib.connect(vibG);
        vibG.connect(osc.frequency);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.035);
        g.gain.exponentialRampToValueAtTime(0.0001, t + note.d * 0.94);

        osc.connect(g);
        g.connect(this.sfxGain);
        osc.start(t);
        vib.start(t);
        osc.stop(t + note.d);
        vib.stop(t + note.d);
        t += note.d;
      }
      this.whistleTimer = window.setTimeout(playPhrase, (t - ctx.currentTime + 0.9) * 1000);
    };
    playPhrase();
  }

  public stopWhistle(): void {
    this.whistleActive = false;
    if (this.whistleTimer !== null) {
      window.clearTimeout(this.whistleTimer);
      this.whistleTimer = null;
    }
  }

  public destroy(): void {
    this.stopMusicLoop();
    this.stopWhistle();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
