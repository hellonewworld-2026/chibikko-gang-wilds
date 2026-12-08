import type { BiomeId } from '../sim/types';
import type { WildsSfxId } from '../sim/world';

const BIOME_SCALES: Record<BiomeId, readonly number[]> = {
  meadow: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25], // C major pentatonic warm
  forest: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0], // A minor airy woods
  snow: [246.94, 293.66, 369.99, 440.0, 493.88, 587.33], // High crystalline frost
  ruins: [233.08, 277.18, 311.13, 415.3, 466.16], // Ancient mysterious Zonai scale
  sky: [293.66, 329.63, 440.0, 493.88, 587.33, 659.25], // Ethereal lofty sky
};

export class WildsAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private currentBiome: BiomeId = 'meadow';
  private noteIndex = 0;

  public unlock(): void {
    try {
      if (!this.ctx && typeof AudioContext !== 'undefined') {
        this.ctx = new AudioContext();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Headless or blocked audio context
    }
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public startAmbient(): void {
    if (this.musicTimer) return;
    this.musicTimer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      // Sparse BotW/TotK style resonant piano note every ~1.6s
      if (Math.random() < 0.28) return;
      const scale = BIOME_SCALES[this.currentBiome];
      const freq = scale[(this.noteIndex++ + Math.floor(Math.random() * 2)) % scale.length];
      this.playTone(freq, 'sine', 0.045, 0.9, freq * 0.998);
    }, 1650);
  }

  public stopAmbient(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public setBiome(biome: BiomeId): void {
    this.currentBiome = biome;
  }

  public playSfx(id: WildsSfxId): void {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    switch (id) {
      case 'jump':
        this.playTone(260, 'triangle', 0.09, 0.14, 420);
        break;
      case 'glideOpen':
        this.playTone(340, 'sine', 0.08, 0.25, 620);
        break;
      case 'slash':
        this.playTone(520, 'sawtooth', 0.06, 0.09, 180);
        break;
      case 'hit':
        this.playTone(170, 'square', 0.11, 0.12, 75);
        break;
      case 'flurry':
        this.playTone(587.3, 'triangle', 0.11, 0.22, 880);
        setTimeout(() => this.playTone(1046.5, 'sine', 0.1, 0.28, 1318.5), 75);
        break;
      case 'bowShot':
        this.playTone(460, 'triangle', 0.08, 0.11, 220);
        break;
      case 'pickup':
        this.playTone(660, 'sine', 0.07, 0.12, 880);
        break;
      case 'glue':
        this.playTone(392, 'sine', 0.08, 0.18, 523.25);
        break;
      case 'fuse':
        this.playTone(329.6, 'triangle', 0.09, 0.2, 659.2);
        break;
      case 'cook':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 'triangle', 0.08, 0.16, f), idx * 95);
        });
        break;
      case 'shrine':
      case 'victory':
        [392.0, 493.88, 587.33, 783.99].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 'sine', 0.1, 0.35, f), idx * 120);
        });
        break;
      case 'hurt':
        this.playTone(135, 'sawtooth', 0.12, 0.2, 65);
        break;
      case 'bossLaser':
        this.playTone(120, 'sawtooth', 0.12, 0.38, 48);
        break;
    }
  }

  private playTone(
    startFreq: number,
    type: OscillatorType,
    volume: number,
    durSec: number,
    endFreq: number
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durSec);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durSec + 0.02);
  }
}
