import { Ewma, Ring } from './math.ts';

/** Scale-free trend snapshot of the latest close (z-scores are in units of per-bar sigma). */
export interface Regime {
  bars: number;
  logClose: number;
  sigma: number;
  zFast: number;
  zMid: number;
  zSlow: number;
  efficiency: number;
  score: number;
}

export interface RegimeParams {
  fast: number;
  mid: number;
  slow: number;
  varHalfLife: number;
  sigmaFloor: number;
  efficiencyWindow: number;
}

export class RegimeEngine {
  private readonly p: RegimeParams;
  private readonly closes: Ring;
  private readonly variance: Ewma;

  constructor(p: RegimeParams) {
    this.p = p;
    this.closes = new Ring(Math.max(p.slow, p.efficiencyWindow) + 1);
    this.variance = new Ewma(p.varHalfLife);
  }

  update(close: number): Regime {
    const logClose = Math.log(close);
    if (this.closes.size > 0) {
      const step = logClose - this.closes.back(0);
      this.variance.update(step * step);
    }
    this.closes.push(logClose);
    // The floor keeps z-scores honest when the pool barely trades: moves smaller than costs are not trends.
    const sigma = Math.max(Math.sqrt(this.variance.value ?? 0), this.p.sigmaFloor);
    const history = this.closes.size - 1;
    // Horizon z-score; a horizon longer than the history seen so far uses the whole history.
    const z = (h: number): number => {
      const n = Math.min(h, history);
      return n < 1 ? 0 : (logClose - this.closes.back(n)) / (sigma * Math.sqrt(n));
    };
    const zFast = z(this.p.fast);
    const zMid = z(this.p.mid);
    const zSlow = z(this.p.slow);
    return { bars: this.closes.size, logClose, sigma, zFast, zMid, zSlow, efficiency: this.efficiency(), score: (zFast + zMid + zSlow) / 3 };
  }

  /** Kaufman efficiency ratio: net move over path length (1 = straight line, 0 = pure chop). */
  private efficiency(): number {
    const n = Math.min(this.p.efficiencyWindow, this.closes.size - 1);
    if (n < 2) return 0;
    let path = 0;
    for (let i = 0; i < n; i++) path += Math.abs(this.closes.back(i) - this.closes.back(i + 1));
    return path > 0 ? Math.abs(this.closes.back(0) - this.closes.back(n)) / path : 0;
  }
}
