class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delay = 0,
  ): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  public click(): void {
    this.tone(660, 880, 0.06, 'sine', 0.05);
  }

  public hit(crit = false): void {
    if (crit) {
      this.tone(520, 1040, 0.12, 'sawtooth', 0.07);
      this.tone(780, 1480, 0.14, 'triangle', 0.06, 0.03);
    } else {
      this.tone(240, 110, 0.09, 'triangle', 0.08);
    }
  }

  public magic(): void {
    this.tone(523, 784, 0.16, 'sine', 0.06);
    this.tone(659, 1046, 0.2, 'triangle', 0.05, 0.05);
  }

  public heal(): void {
    this.tone(523, 523, 0.14, 'sine', 0.06, 0);
    this.tone(659, 659, 0.14, 'sine', 0.06, 0.07);
    this.tone(784, 1046, 0.24, 'sine', 0.06, 0.14);
  }

  public coin(): void {
    this.tone(988, 988, 0.07, 'sine', 0.05, 0);
    this.tone(1319, 1319, 0.16, 'sine', 0.05, 0.06);
  }

  public levelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.22, 'triangle', 0.08, idx * 0.09);
    });
  }

  public warp(): void {
    this.tone(330, 880, 0.28, 'sine', 0.06);
    this.tone(440, 1174, 0.3, 'triangle', 0.04, 0.06);
  }
}

export const sound = new SoundManager();
