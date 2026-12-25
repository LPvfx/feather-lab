import type { Engine } from '../gpu/frame';
/** Keeps the frame rate by easing the resolution in small steps, too fine to notice. */
export class Governor {
  fps = 0; ms = 0; scale = 1; note = 'measuring'; private acc: number[] = []; private skip = 30; private calm = 0; private cuts = 0; private from = 1; private fromMs = 0; private capped = false; private roof = 1;
  rest(n = 20) { this.acc.length = 0; this.skip = n; }
  /** Returns true when the resolution changed. */
  sample(ms: number, e: Engine): boolean {
    if (this.skip > 0) { this.skip--; return false; } this.acc.push(ms); let sum = 0; for (const x of this.acc) sum += x; if (sum < 700 || this.acc.length < 6) return false;
    const s = [...this.acc].sort((a, b) => a - b), mid = s[s.length >> 1]; this.ms = sum / s.length; this.fps = 1000 / this.ms; this.acc.length = 0;
    if (mid > 19.5 && !this.capped) {
      this.calm = 0; if (!this.cuts) { this.from = this.scale; this.fromMs = mid; }
      if (this.scale <= 0.5) { this.note = 'at lowest detail'; return false; }
      if (++this.cuts > 4 && mid > this.fromMs * 0.94) { this.capped = true; this.scale = this.from; this.cuts = 0; this.note = 'frame rate capped by the device'; this.rest(); return true; } // low-power mode, for one
      this.roof = this.scale; this.scale = Math.max(0.5, this.scale * Math.max(0.82, Math.sqrt(16.7 / mid))); this.note = 'easing detail'; this.rest(8); return true;
    }
    this.cuts = 0; this.calm++; if (mid < 18.2) this.capped = false; if (this.calm % 40 === 0) this.roof = Math.min(1, this.roof * 1.1);
    if (mid < 18.2 && this.scale < Math.min(1, this.roof * 0.95) && this.calm > 2 && (!e.gpuMs || e.gpuMs < 11)) { this.scale = Math.min(1, this.scale * 1.06); this.note = 'adding detail'; this.rest(6); return true; }
    this.note = 'steady'; return false;
  }
}
