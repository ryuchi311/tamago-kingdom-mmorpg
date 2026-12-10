type BgmTheme = 'town' | 'meadow' | 'sakura' | 'cavern' | 'desert' | 'citadel' | 'tower';

interface BgmTrack {
  tempoMs: number;
  wave: OscillatorType;
  bassWave: OscillatorType;
  melody: number[]; // Hz, 0 = rest
  bass: number[];
}

const BGM_TRACKS: Record<BgmTheme, BgmTrack> = {
  town: {
    // Sunny cheerful Prontera music-box melody in C Major
    tempoMs: 280,
    wave: 'triangle',
    bassWave: 'sine',
    melody: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 0, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 0],
    bass: [261.63, 0, 329.63, 0, 220.0, 0, 261.63, 0, 196.0, 0, 246.94, 0, 261.63, 0, 196.0, 0],
  },
  meadow: {
    // Upbeat breezy G-major adventure theme
    tempoMs: 230,
    wave: 'triangle',
    bassWave: 'sine',
    melody: [392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 493.88, 587.33, 523.25, 659.25, 587.33, 493.88, 440.0, 493.88, 392.0, 0],
    bass: [196.0, 0, 246.94, 0, 164.81, 0, 196.0, 0, 130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0],
  },
  sakura: {
    // Gentle spring pentatonic cherry blossom melody
    tempoMs: 300,
    wave: 'sine',
    bassWave: 'sine',
    melody: [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 0, 659.25, 587.33, 523.25, 440.0, 523.25, 587.33, 659.25, 0],
    bass: [220.0, 0, 261.63, 0, 174.61, 0, 220.0, 0, 196.0, 0, 220.0, 0, 261.63, 0, 196.0, 0],
  },
  cavern: {
    // Ethereal crystal arpeggio in A Minor
    tempoMs: 320,
    wave: 'sine',
    bassWave: 'triangle',
    melody: [440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 523.25, 0, 392.0, 493.88, 659.25, 783.99, 659.25, 523.25, 440.0, 0],
    bass: [110.0, 0, 164.81, 0, 130.81, 0, 164.81, 0, 98.0, 0, 146.83, 0, 110.0, 0, 164.81, 0],
  },
  desert: {
    // Warm golden exotic Sograt Phrygian melody
    tempoMs: 250,
    wave: 'triangle',
    bassWave: 'triangle',
    melody: [440.0, 466.16, 554.37, 587.33, 659.25, 587.33, 554.37, 466.16, 440.0, 554.37, 466.16, 440.0, 392.0, 440.0, 466.16, 0],
    bass: [146.83, 0, 220.0, 0, 146.83, 0, 233.08, 0, 146.83, 0, 220.0, 0, 130.81, 0, 146.83, 0],
  },
  citadel: {
    // Dramatic gothic Glast Eggheim boss theme in D Minor
    tempoMs: 210,
    wave: 'sawtooth',
    bassWave: 'triangle',
    melody: [293.66, 349.23, 440.0, 466.16, 440.0, 349.23, 329.63, 293.66, 349.23, 440.0, 587.33, 523.25, 466.16, 440.0, 392.0, 440.0],
    bass: [146.83, 146.83, 116.54, 116.54, 130.81, 130.81, 110.0, 110.0, 146.83, 146.83, 174.61, 174.61, 116.54, 130.81, 146.83, 110.0],
  },
  tower: {
    // Heroic Endless Tower Boss Rush theme!
    tempoMs: 195,
    wave: 'square',
    bassWave: 'triangle',
    melody: [440.0, 523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 659.25, 880.0, 783.99, 659.25, 587.33, 659.25, 523.25, 440.0, 587.33],
    bass: [110.0, 110.0, 146.83, 146.83, 130.81, 130.81, 164.81, 164.81, 174.61, 174.61, 130.81, 130.81, 146.83, 164.81, 110.0, 110.0],
  },
};

class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmMuted = false;
  public bgmVolume = 0.032;

  private currentTheme: BgmTheme | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensure(): AudioContext | null {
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

  public setBiomeBgm(theme: BgmTheme): void {
    if (this.currentTheme === theme && this.bgmTimer !== null) return;
    this.currentTheme = theme;
    this.bgmStep = 0;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    const track = BGM_TRACKS[theme];
    if (!track) return;

    this.bgmTimer = window.setInterval(() => {
      if (this.muted || this.bgmMuted || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.bgmStep % track.melody.length;
      this.bgmStep++;
      const note = track.melody[idx];
      const bass = track.bass[idx];
      const dur = (track.tempoMs / 1000) * 0.85;
      if (note > 0) {
        const gainMul = track.wave === 'sawtooth' || track.wave === 'square' ? 0.45 : 1.0;
        this.rawTone(note, note, dur, track.wave, this.bgmVolume * gainMul, 0);
      }
      if (bass > 0) {
        this.rawTone(bass, bass, dur * 1.15, track.bassWave, this.bgmVolume * 0.72, 0);
      }
    }, track.tempoMs);
  }

  public toggleBgm(): void {
    this.bgmMuted = !this.bgmMuted;
    if (!this.bgmMuted) {
      this.ensure();
    }
  }

  private rawTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay: number,
  ): void {
    const ctx = this.ctx;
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
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.08,
    delay = 0,
  ): void {
    if (this.muted) return;
    if (!this.ensure()) return;
    this.rawTone(freq, endFreq, duration, type, gainPeak, delay);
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
