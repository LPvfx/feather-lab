import { clamp } from './math.ts';
/** Air and rustle, made from filtered noise. Off until asked for. */
export class Sound {
  on = false; private c: AudioContext | null = null; private out!: GainNode; private air!: GainNode; private airF!: BiquadFilterNode; private rub!: GainNode; private rubF!: BiquadFilterNode;
  toggle(v: boolean) {
    this.on = v; if (v && !this.c) {
      const c = this.c = new AudioContext(), n = c.sampleRate * 4, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let p = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p = p * 0.97 + w * 0.03; d[i] = p * 3 + w * 0.25; } }
      this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
      const lane = (type: BiquadFilterType, f: number, q: number, rate: number): [GainNode, BiquadFilterNode] => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; const y = c.createBiquadFilter(); y.type = type; y.frequency.value = f; y.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(y).connect(g).connect(this.out); s.start(); return [g, y]; };
      [this.air, this.airF] = lane('bandpass', 420, 0.6, 0.8); [this.rub, this.rubF] = lane('bandpass', 3600, 0.8, 1.13);
    }
    if (this.c) { if (v) void this.c.resume(); this.out.gain.setTargetAtTime(v ? 0.8 : 0, this.c.currentTime, 0.12); }
  }
  update(wind: number, gust: number, rub: number) {
    if (!this.c || !this.on) return; const t = this.c.currentTime; this.air.gain.setTargetAtTime(0.10 * wind + 0.65 * gust, t, 0.12); this.airF.frequency.setTargetAtTime(300 + 260 * wind + 900 * gust, t, 0.12);
    this.rub.gain.setTargetAtTime(clamp(rub, 0, 1.4) * 0.34 + gust * 0.05, t, 0.035); this.rubF.frequency.setTargetAtTime(2600 + 2400 * clamp(rub, 0, 1.4), t, 0.05);
  }
  hidden(h: boolean) { if (this.c && this.on) void (h ? this.c.suspend() : this.c.resume()); }
}
