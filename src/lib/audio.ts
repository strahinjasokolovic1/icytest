/**
 * Web Audio API Sound Synthesizer for Icy Tower Arcade
 * Dynamic retro 8-bit / arcade sound effects without external audio files.
 */

type Tone = {
  type: OscillatorType;
  /** start offset from the sequence base time */
  at?: number;
  freq: number;
  /** exponential frequency ramps as [targetFreq, offsetFromStart] */
  sweep?: ReadonlyArray<readonly [number, number]>;
  /** peak gain, multiplied by the master volume */
  gain: number;
  /** absolute starting gain; defaults to the peak (no attack ramp) */
  from?: number;
  /** offset at which the gain linearly reaches the peak */
  attack?: number;
  /** offset at which the gain decays to silence */
  decay: number;
  /** offset at which the oscillator stops */
  stop: number;
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;
  private volume: number = 0.4;

  private initCtx() {
    if (!this.ctx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioContextClass();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /**
   * Wakes the audio context and returns the base time for a sound, or null when
   * muted or unavailable. All tones of one sound share this base so a sequence
   * keeps its spacing even if the context clock advances between calls.
   */
  private begin(): number | null {
    if (this.isMuted) return null;
    this.initCtx();
    return this.ctx ? this.ctx.currentTime : null;
  }

  /** Single oscillator + gain envelope, the shape every effect below is built from. */
  private tone(base: number, o: Tone) {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const t = base + (o.at ?? 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = o.type;
      osc.frequency.setValueAtTime(o.freq, t);
      for (const [target, dt] of o.sweep ?? []) {
        osc.frequency.exponentialRampToValueAtTime(target, t + dt);
      }

      const peak = this.volume * o.gain;
      gain.gain.setValueAtTime(o.from ?? peak, t);
      if (o.attack !== undefined) gain.gain.linearRampToValueAtTime(peak, t + o.attack);
      gain.gain.exponentialRampToValueAtTime(0.001, t + o.decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + o.stop);
    } catch {
      // Ignore audio context errors
    }
  }

  /** Plays one tone per note, spaced `spacing` seconds apart. */
  private arpeggio(base: number, notes: readonly number[], spacing: number, shape: Omit<Tone, 'freq' | 'at'>) {
    notes.forEach((freq, i) => this.tone(base, { ...shape, freq, at: i * spacing }));
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  // Standard jump, pitched by horizontal speed
  public playJump(speedRatio: number = 0) {
    const now = this.begin();
    if (now === null) return;
    this.tone(now, {
      type: 'square',
      freq: 180 + speedRatio * 140,
      sweep: [[420 + speedRatio * 260, 0.12]],
      gain: 0.35,
      decay: 0.14,
      stop: 0.15,
    });
  }

  // Super / hyper jump: high pitched sweeping rocket sound
  public playSuperJump(comboScore: number = 0) {
    const now = this.begin();
    if (now === null) return;
    this.tone(now, {
      type: 'sawtooth',
      freq: 300 + Math.min(comboScore * 50, 400),
      sweep: [[950 + Math.min(comboScore * 100, 800), 0.25]],
      gain: 0.45,
      decay: 0.28,
      stop: 0.3,
    });
  }

  // Combo announcement fanfare
  public playCombo(skippedFloors: number) {
    const now = this.begin();
    if (now === null) return;
    const notes =
      skippedFloors >= 5
        ? [523.25, 659.25, 783.99, 1046.5] // C5, E5, G5, C6 (Ultra Fanfare)
        : skippedFloors >= 3
          ? [440.0, 554.37, 659.25] // A4, C#5, E5
          : [329.63, 415.3]; // E4, G#4
    this.arpeggio(now, notes, 0.07, {
      type: 'triangle',
      gain: 0.4,
      from: 0,
      attack: 0.02,
      decay: 0.18,
      stop: 0.2,
    });
  }

  // Rocket jet launch: boost sweep plus a chime arpeggio for the +2000 points
  public playRocketLaunch() {
    const now = this.begin();
    if (now === null) return;
    this.tone(now, {
      type: 'sawtooth',
      freq: 220,
      sweep: [
        [1400, 0.55],
        [600, 0.9],
      ],
      gain: 0.6,
      from: this.volume * 0.5,
      attack: 0.2,
      decay: 0.95,
      stop: 1.0,
    });
    this.arpeggio(now, [659.25, 830.61, 987.77, 1318.51, 1661.22], 0.08, {
      type: 'sine',
      gain: 0.35,
      decay: 0.25,
      stop: 0.28,
    });
  }

  public playPlatformBreak() {
    const now = this.begin();
    if (now === null) return;
    this.tone(now, {
      type: 'square',
      freq: 360,
      sweep: [[80, 0.12]],
      gain: 0.4,
      decay: 0.14,
      stop: 0.15,
    });
  }

  public playWallBounce() {
    const now = this.begin();
    if (now === null) return;
    this.tone(now, {
      type: 'sine',
      freq: 320,
      sweep: [[140, 0.08]],
      gain: 0.35,
      decay: 0.09,
      stop: 0.1,
    });
  }

  // Descending arcade notes
  public playGameOver() {
    const now = this.begin();
    if (now === null) return;
    this.arpeggio(now, [440, 392, 349.23, 293.66, 220], 0.12, {
      type: 'sawtooth',
      gain: 0.35,
      decay: 0.15,
      stop: 0.16,
    });
  }

  // Victory arpeggio
  public playHighScore() {
    const now = this.begin();
    if (now === null) return;
    this.arpeggio(now, [523.25, 659.25, 783.99, 1046.5, 1318.51], 0.09, {
      type: 'square',
      gain: 0.45,
      from: 0.05,
      attack: 0.02,
      decay: 0.22,
      stop: 0.25,
    });
  }
}

export const sound = new SoundEngine();
