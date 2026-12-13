import type { SfxKind } from '../sim/types';

export class WildsAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        this.ctx = new AudioCtor();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
  }

  public playSfx(kind: SfxKind): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const tone = (
      freqStart: number,
      freqEnd: number,
      dur: number,
      type: OscillatorType = 'triangle',
      gainVal = 0.12,
      delay = 0
    ) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now + delay);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + dur);
      g.gain.setValueAtTime(gainVal, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.02);
    };

    switch (kind) {
      case 'chop':
        tone(190, 85, 0.09, 'square', 0.1);
        break;
      case 'mine':
        tone(680, 420, 0.08, 'triangle', 0.12);
        tone(960, 720, 0.06, 'sine', 0.07, 0.03);
        break;
      case 'pickup':
        tone(520, 780, 0.11, 'sine', 0.11);
        break;
      case 'hit':
        tone(220, 90, 0.1, 'sawtooth', 0.11);
        break;
      case 'hurt':
        tone(170, 70, 0.18, 'sawtooth', 0.13);
        break;
      case 'drink':
        tone(380, 620, 0.1, 'sine', 0.1);
        tone(460, 740, 0.11, 'sine', 0.09, 0.09);
        break;
      case 'eat':
        tone(340, 480, 0.09, 'triangle', 0.11);
        tone(440, 620, 0.1, 'triangle', 0.1, 0.08);
        break;
      case 'tame':
        tone(523, 659, 0.12, 'sine', 0.12);
        tone(659, 880, 0.16, 'sine', 0.12, 0.1);
        break;
      case 'build':
        tone(240, 360, 0.08, 'triangle', 0.13);
        tone(360, 540, 0.12, 'triangle', 0.12, 0.08);
        break;
      case 'harvest':
        tone(440, 660, 0.1, 'sine', 0.11);
        tone(587, 880, 0.12, 'sine', 0.1, 0.07);
        break;
      case 'recruit':
        tone(440, 554, 0.11, 'triangle', 0.12);
        tone(554, 659, 0.12, 'triangle', 0.12, 0.09);
        tone(659, 880, 0.2, 'triangle', 0.13, 0.18);
        break;
      case 'rankup':
        tone(523, 659, 0.14, 'triangle', 0.14);
        tone(659, 784, 0.14, 'triangle', 0.14, 0.12);
        tone(784, 1046, 0.3, 'triangle', 0.15, 0.24);
        break;
      case 'arrow':
        tone(720, 320, 0.08, 'triangle', 0.08);
        break;
    }
  }
}
