import { WeaponSpec } from './types';

/**
 * Pure Web Audio API WW2 synthesizer — zero external audio files.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.75;
  private muted = false;
  private propOsc: OscillatorNode | null = null;
  private propGain: GainNode | null = null;
  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
        this.buildNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio failures in restricted environments
    }
  }

  public setVolume(volume: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): boolean {
    return Boolean(this.ctx && this.masterGain && this.noiseBuffer && !this.muted && this.ctx.state === 'running');
  }

  private jitter(spread = 0.08): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  public playGunshot(category: WeaponSpec['category'], distanceAtten = 1): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (distanceAtten < 0.05) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(1, distanceAtten);

    if (category === 'bazooka') {
      // Rocket whoosh + soft thump
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520 * this.jitter(), t);
      filter.frequency.exponentialRampToValueAtTime(190, t + 0.42);
      filter.Q.value = 1.6;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.01, t);
      gain.gain.linearRampToValueAtTime(0.46 * vol, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      noise.connect(filter).connect(gain).connect(this.masterGain);
      noise.start(t);
      noise.stop(t + 0.48);
      return;
    }

    // Crisp noise crack
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    let dur = 0.12;
    let peak = 0.34;
    let freq = 1400;
    let thumpFreq = 160;
    let thumpVol = 0.25;

    switch (category) {
      case 'smg':
        dur = 0.085;
        peak = 0.28;
        freq = 1650;
        thumpFreq = 190;
        thumpVol = 0.22;
        break;
      case 'pistol':
        dur = 0.09;
        peak = 0.24;
        freq = 1800;
        thumpFreq = 220;
        thumpVol = 0.16;
        break;
      case 'mg':
        dur = 0.115;
        peak = 0.36;
        freq = 1280;
        thumpFreq = 145;
        thumpVol = 0.3;
        break;
      case 'rifle':
        dur = 0.19;
        peak = 0.42;
        freq = 1150;
        thumpFreq = 135;
        thumpVol = 0.35;
        break;
      case 'sniper':
        dur = 0.29;
        peak = 0.52;
        freq = 980;
        thumpFreq = 110;
        thumpVol = 0.44;
        break;
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * this.jitter(), t);
    filter.frequency.exponentialRampToValueAtTime(220, t + dur);
    gain.gain.setValueAtTime(peak * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    noise.connect(filter).connect(gain).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + dur + 0.02);

    // Punchy low oscillator thump
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const oscGain = this.ctx.createGain();
    osc.frequency.setValueAtTime(thumpFreq * this.jitter(0.06), t);
    osc.frequency.exponentialRampToValueAtTime(42, t + Math.min(0.14, dur));
    oscGain.gain.setValueAtTime(thumpVol * vol, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + Math.min(0.15, dur));
    osc.connect(oscGain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + Math.min(0.16, dur + 0.01));
  }

  public playTankCannon(distanceAtten = 1): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (distanceAtten < 0.04) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(1, distanceAtten);

    // Sub boom
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const og = this.ctx.createGain();
    osc.frequency.setValueAtTime(125 * this.jitter(0.05), t);
    osc.frequency.exponentialRampToValueAtTime(26, t + 0.55);
    og.gain.setValueAtTime(0.75 * vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    osc.connect(og).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.65);

    // Rolling thunder noise
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(880, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + 0.72);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.68 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.78);
    noise.connect(filter).connect(ng).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.8);
  }

  public playExplosion(distanceAtten = 1): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (distanceAtten < 0.04) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(1, distanceAtten);

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const og = this.ctx.createGain();
    osc.frequency.setValueAtTime(92, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 0.65);
    og.gain.setValueAtTime(0.78 * vol, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    osc.connect(og).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.75);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(640, t);
    filter.frequency.exponentialRampToValueAtTime(95, t + 0.85);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.72 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    noise.connect(filter).connect(ng).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.92);
  }

  public playReload(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const clicks = [0, 0.16, 0.42];
    clicks.forEach((offset, idx) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'square';
      const g = this.ctx!.createGain();
      osc.frequency.setValueAtTime(idx === 2 ? 780 : 460 + idx * 140, t + offset);
      osc.frequency.exponentialRampToValueAtTime(200, t + offset + 0.04);
      g.gain.setValueAtTime(0.08, t + offset);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.045);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.05);
    });
  }

  public playHitmarker(isKill: boolean): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(isKill ? 1280 : 960, t);
    osc.frequency.exponentialRampToValueAtTime(isKill ? 580 : 420, t + (isKill ? 0.11 : 0.055));
    g.gain.setValueAtTime(isKill ? 0.24 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (isKill ? 0.12 : 0.06));
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + (isKill ? 0.13 : 0.065));
  }

  public playGrenadeBounce(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(340 * this.jitter(0.15), t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.06);
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  public playFootstep(onIce = false): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((onIce ? 980 : 280) * this.jitter(0.18), t);
    filter.Q.value = onIce ? 2.2 : 1.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.06);
  }

  public playFlagCaptured(allies: boolean): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const notes = allies ? [392, 493.88, 587.33] : [311.13, 277.18, 233.08];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      const g = this.ctx!.createGain();
      osc.frequency.setValueAtTime(freq, t + i * 0.1);
      g.gain.setValueAtTime(0.14, t + i * 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.34);
      osc.connect(g).connect(this.masterGain!);
      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 0.36);
    });
  }

  public playMatchEnd(victory: boolean): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const notes = victory ? [392, 493.88, 587.33, 783.99] : [293.66, 261.63, 233.08, 196];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      const g = this.ctx!.createGain();
      osc.frequency.setValueAtTime(freq, t + i * 0.16);
      g.gain.setValueAtTime(0.12, t + i * 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.16 + 0.52);
      osc.connect(filter).connect(g).connect(this.masterGain!);
      osc.start(t + i * 0.16);
      osc.stop(t + i * 0.16 + 0.55);
    });
  }

  public updatePropHum(active: boolean, throttle: number, diveSirenAmt: number): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') {
      if (this.propGain && this.ctx) {
        this.propGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      if (this.sirenGain && this.ctx) {
        this.sirenGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      }
      return;
    }
    const t = this.ctx.currentTime;
    if (active && !this.propOsc) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      const g = this.ctx.createGain();
      g.gain.value = 0;
      osc.connect(filter).connect(g).connect(this.masterGain);
      osc.start();
      this.propOsc = osc;
      this.propGain = g;

      const sOsc = this.ctx.createOscillator();
      sOsc.type = 'sine';
      const sG = this.ctx.createGain();
      sG.gain.value = 0;
      sOsc.connect(sG).connect(this.masterGain);
      sOsc.start();
      this.sirenOsc = sOsc;
      this.sirenGain = sG;
    }
    if (this.propOsc && this.propGain) {
      const freq = 52 + Math.max(0, Math.min(1, throttle)) * 54;
      this.propOsc.frequency.setTargetAtTime(freq, t, 0.09);
      this.propGain.gain.setTargetAtTime(active ? 0.055 + throttle * 0.045 : 0, t, 0.12);
    }
    if (this.sirenOsc && this.sirenGain) {
      const sAmt = active ? Math.max(0, Math.min(1, diveSirenAmt)) : 0;
      this.sirenOsc.frequency.setTargetAtTime(300 + sAmt * 320, t, 0.1);
      this.sirenGain.gain.setTargetAtTime(sAmt * 0.075, t, 0.12);
    }
  }

  public playBombWhistle(): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(1120, t);
    osc.frequency.exponentialRampToValueAtTime(280, t + 1.15);
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    osc.connect(g).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 1.22);
  }

  public playRocketWhoosh(): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(640 * this.jitter(), t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.36);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.02, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.4);
  }

  public playFlakBurst(distanceAtten = 1): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    if (distanceAtten < 0.05) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(1, distanceAtten);
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420 * this.jitter(0.18), t);
    filter.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.45 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    noise.connect(filter).connect(g).connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.34);
  }

  public dispose(): void {
    try {
      this.propOsc?.stop();
      this.sirenOsc?.stop();
    } catch {
      // Ignore already stopped oscillators
    }
    this.propOsc = null;
    this.propGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
