import type { Bar, BarsState, Batch, OrderInput } from '../vendor/makefun-bars.ts';
import { buySlice, sellSlice, SYMBOL } from './execution.ts';
import { RegimeEngine, type Regime, type RegimeParams } from './regime.ts';

export interface Params extends RegimeParams {
  /** Bars of history before the first signal. */
  warmup: number;
  /** Entry / exit hysteresis on the blended trend score. */
  enter: number;
  exit: number;
  /** Minimum Kaufman efficiency to enter (filters chop). */
  minEfficiency: number;
  /** Chandelier trail: peak minus trailSigmas x sigma x sqrt(trailHorizon). */
  trailSigmas: number;
  trailHorizon: number;
  /** Profit lock: past lockAt trail units of gain, keep at least lockFrac of the run-up. */
  lockAt: number;
  lockFrac: number;
  /** Bars to wait after an exit before re-entering. */
  cooldown: number;
  /** Per-bar slice impact target (bps of pool depth) and slice floor (share of equity). */
  sliceImpactBps: number;
  minSliceFrac: number;
}

export const DEFAULTS: Params = {
  fast: 15, mid: 90, slow: 360, varHalfLife: 180, sigmaFloor: 0.0003, efficiencyWindow: 120,
  warmup: 45, enter: 1, exit: -1, minEfficiency: 0.08,
  trailSigmas: 2.5, trailHorizon: 60, lockAt: 4, lockFrac: 0.6,
  cooldown: 120, sliceImpactBps: 2, minSliceFrac: 0.2,
};

const WINDOW_BARS = 1440;
const PROBE_START = 1380;
const PROBE_NOTIONAL = 2_000_000n;

export class Strategy {
  private readonly p: Params;
  private readonly regime: RegimeEngine;
  private last: Regime | null = null;
  private filled = 0;
  private invested = false;
  private peak = 0;
  private entryLog = 0;
  private exitSeq = -1_000_000;

  constructor(overrides: Partial<Params> = {}) {
    this.p = { ...DEFAULTS, ...overrides };
    this.regime = new RegimeEngine(this.p);
  }

  decide(state: BarsState, batch: Batch): OrderInput[] {
    for (const fill of batch.fills) if (fill.status === 'filled' && !fill.client_id.startsWith('_')) this.filled++;
    const bar: Bar | undefined = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar !== undefined) this.last = this.regime.update(Number(bar.c));
    const seq = state.seq;
    // No order on the final bar (it could only be rejected) or on a minute without a CBBTC bar.
    if (seq >= WINDOW_BARS - 1 || bar === undefined || this.last === null) return [];

    const p = this.p;
    const qty = state.positions.get(SYMBOL)?.qty ?? 0n;
    const depth = BigInt(bar.c_depth[0]);
    const r = this.last;

    // Guardrail: at least one own fill per window, with a tiny round trip if the signal never fired.
    if (this.filled === 0 && seq >= PROBE_START) {
      if (qty > 0n) return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: 500 }];
      return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: PROBE_NOTIONAL, max_slippage_bps: 500 }];
    }

    if (r.bars > p.warmup) {
      if (!this.invested) {
        if (seq - this.exitSeq >= p.cooldown && r.score > p.enter && r.zMid > 0 && r.efficiency >= p.minEfficiency) {
          this.invested = true;
          this.peak = r.logClose;
          this.entryLog = r.logClose;
        }
      } else {
        if (r.logClose > this.peak) this.peak = r.logClose;
        const unit = r.sigma * Math.sqrt(p.trailHorizon);
        let stop = this.peak - p.trailSigmas * unit;
        if (this.peak - this.entryLog > p.lockAt * unit) stop = Math.max(stop, this.entryLog + p.lockFrac * (this.peak - this.entryLog));
        if (r.score < p.exit || r.logClose < stop) {
          this.invested = false;
          this.exitSeq = seq;
        }
      }
    }

    // Slice floor bounds the number of orders per transition when the pool is thin.
    const floor = (state.equity * BigInt(Math.round(p.minSliceFrac * 10_000))) / 10_000n;
    if (this.invested) {
      const buy = buySlice(state.cash, depth, p.sliceImpactBps, floor);
      return buy === null ? [] : [buy];
    }
    const sell = sellSlice(qty, state.value(SYMBOL, qty), depth, p.sliceImpactBps, floor);
    return sell === null ? [] : [sell];
  }
}
