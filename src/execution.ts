import type { BuyInput, SellInput } from '../vendor/makefun-bars.ts';

export const SYMBOL = 'CBBTC';
const MIN_NOTIONAL = 1_000_000n;
const BUY_SLIPPAGE_BPS = 150;
const SELL_SLIPPAGE_BPS = 400;

/** Largest notional (quote units) to trade in one bar so that its own impact stays near `impactBps` of the pool. */
export function sliceBudget(depth: bigint, impactBps: number, floor: bigint): bigint {
  const budget = (depth * BigInt(Math.round(impactBps * 100))) / 1_000_000n;
  return budget > floor ? budget : floor;
}

export function buySlice(cash: bigint, depth: bigint, impactBps: number, floor: bigint): BuyInput | null {
  const budget = sliceBudget(depth, impactBps, floor);
  let notional = cash < budget ? cash : budget;
  // Never leave a dust remainder that would need its own sub-minimum order.
  if (cash - notional < 2n * MIN_NOTIONAL) notional = cash;
  if (notional < MIN_NOTIONAL) return null;
  return { side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: BUY_SLIPPAGE_BPS };
}

export function sellSlice(qty: bigint, value: bigint, depth: bigint, impactBps: number, floor: bigint): SellInput | null {
  if (qty <= 0n) return null;
  const budget = sliceBudget(depth, impactBps, floor);
  if (value <= budget + 2n * MIN_NOTIONAL) return { side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: SELL_SLIPPAGE_BPS };
  const part = (qty * budget) / value;
  return { side: 'sell', symbol: SYMBOL, qty: part > 0n ? part : qty, max_slippage_bps: SELL_SLIPPAGE_BPS };
}
