# mf-btc-race-24h-02

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/kitworks-lab/mf-btc-race-24h-02/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/kitworks-lab/mf-btc-race-24h-02/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A deterministic, long-only cbBTC/USDC trend bot for the make.fun 24-hour BTC race. It uses Node 22 TypeScript with type stripping and has zero dependencies. The only vendored file is the kit SDK shim.

## How it works

| File | Role |
|---|---|
| `main.ts` | Wires `runBars` (kit SDK) to `Strategy.decide`. |
| `src/math.ts` | Ring buffer and EWMA primitives. |
| `src/regime.ts` | Scale-free regime signals: EWMA per-bar sigma with a cost-aware floor (3 bps), log-return z-scores over 15/90/360 bars (with partial history early on), and the Kaufman efficiency ratio over 120 bars. |
| `src/strategy.ts` | Decision logic with hysteresis. It enters when the blended z-score is above 1, `zMid > 0` and efficiency is at least 0.08, after a 120-bar post-exit cooldown. It exits when the blended score falls below −1, on a Chandelier trail (peak − 2.5·σ·√60), or on a profit lock: once the gain exceeds 4 trail units, it keeps at least 60% of the run-up. If the signal never fires, a $2 probe round trip from bar 1380 meets the ≥ 1-trade guardrail. |
| `src/execution.ts` | Liquidity-adaptive slicing: one order per bar, sized to about 2 bps of impact against the latest `c_depth`, with a floor of 20% of equity so that thin pools never need many orders. Uses `max_slippage_bps` 150 on buys and 400 on sells. |

Determinism: the bot uses no clock, randomness, environment, filesystem or `hello.seed`. All state comes from the batches it receives. It sends no order on the final bar (`seq >= 1439`) or on a minute with no CBBTC bar. A position still open at the end is sold by the replay at the last close.

## Verified local grade (dev window)

Command: `makefun grade-local --driver process --json` on the committed HEAD.

| Metric | Value |
|---|---|
| Net PnL | **+34.870240 USDC** (return 3.487%) |
| Net PnL at 2× fees | +34.042677 USDC |
| Max drawdown | 0.978% |
| Trades / rejected | 10 / 0 |
| Exposure | 67.9% |
| Guardrails (`compliant`) | true |
| `l1.reproduced` | true |

For comparison, buy-and-hold on dev makes +25.255 USDC (2× fees: +24.436) with a 1.94% max drawdown.

## Stress suite (16 synthetic and transformed 24 h windows)

The windows are: dev, dev-inverted, dev-reversed, dev shifted by 360/720/1080 bars, and synthetic paths built from block-bootstrapped dev noise:
- strong-bull +5%, grind-bull +2.5%, sharp-bear −5%, flash-crash −6%
- v-recovery, inverted-v, double-top
- chop ±1.2%, dead-flat (low volatility, 60% flat bars)
- thin0.4-missing (0.4× depth and 1.8% missing bars)

Synthetic windows are re-drawn per seed. These scripts live outside the repo.

**Seed 1, process driver, mean net PnL per window (USDC):**

| Bot | Mean | Mean at 2× fees | Guardrails met | Worst max DD | Rejected |
|---|---|---|---|---|---|
| **v3 (this repo)** | **+18.13** | **+16.86** | 16/16 | 2.88% | 0 |
| v2 | +17.61 | +16.30 | 16/16 | 2.89% | 0 |
| v1 | +8.64 | +6.28 | 16/16 | 2.53% | 0 |
| buy-and-hold | −1.13 | −1.88 | 15/16 | 8.41% | 1 |
| rsi-bollinger | −31.32 | −36.31 | 16/16 | 7.97% | 0 |
| adx-momentum | −33.09 | −41.90 | 15/16 | 9.25% | 1 |
| ema-cross | −109.56 | −132.01 | 5/16 | 22.28% | 1 |

**Multi-seed, in-process harness (identical fills to the process driver), mean per window:**

| Bot | Seeds 1–5 (80 windows) | Holdout seeds 6–10 (80 windows) | All 160 | Rejected (160) |
|---|---|---|---|---|
| **v3** | **+15.15** | **+14.35** | **+14.75** | **0** |
| v2 | +14.03 | +13.56 | +13.79 | 0 |
| v1 | +5.56 | +7.88 | +6.72 | 15 |
| buy-and-hold | −1.14 | — | — | — |

**v3 per window, seeds 1–5 (USDC; max DD is the worst over the 5 seeds):**

| Window | v3 | buy-and-hold | v3 max DD |
|---|---|---|---|
| dev | +34.87 | +25.26 | 0.98% |
| dev-inverted | −13.87 | −32.07 | 2.26% |
| dev-reversed | −6.08 | −30.54 | 1.04% |
| dev-shift360 | +24.51 | +24.23 | 1.26% |
| dev-shift720 | +31.53 | +23.19 | 1.09% |
| dev-shift1080 | +35.58 | +23.77 | 0.81% |
| strong-bull+5 | +32.68 | +45.92 | 1.84% |
| grind-bull+2.5 | +18.00 | +21.13 | 2.08% |
| sharp-bear-5 | −9.49 | −53.52 | 2.56% |
| flash-crash-6 | −8.69 | −61.60 | 2.64% |
| v-recovery | +39.72 | +16.17 | 2.35% |
| inverted-v | +23.55 | −3.78 | 1.97% |
| double-top | +20.99 | −8.82 | 2.82% |
| chop±1.2 | −4.72 | −3.80 | 2.88% |
| dead-flat | −0.83 | −3.78 | 0.64% |
| thin0.4-missing | +24.70 | 0.00 | 2.28% |

### Known limits

- In bear windows (sharp-bear, flash-crash, dev-inverted) the bot loses about $9–14. That is far less than buy-and-hold, but it is not ~$0: false breakouts inside a downtrend still cost a round trip each.
- In strong and grind bull windows the bot captures about 70–85% of buy-and-hold.
- `no_bar` rejections depend on which bars are missing, which the bot cannot know in advance. The 20% slice floor keeps order counts low, and none occurred in the 160 stress windows. This is an empirical result, not a guarantee.

## Progression

| Version | Change | Seeds 1–10 mean | Dev PnL |
|---|---|---|---|
| v1 | 20/60/180 z-score blend, 3σ trail, 3 bps slices, forced unwind over the last 10 bars | +6.72 (15 `no_bar` rejections) | +18.05 |
| v2 | Longer 15/90/360 horizons with partial-history z-scores, wide exit hysteresis (+1 / −1), Kaufman efficiency filter, 120-bar cooldown, 2 bps slices with a 20%-of-equity floor, hold to the end instead of a forced unwind | +13.79 (0 rejections) | +34.87 |
| v3 | Cost-aware sigma floor (3 bps), tighter volatility-adaptive Chandelier trail (2.5σ√60), profit lock (at 4 units, keep 60%) | **+14.75 (0 rejections)** | +34.87 |

Diagnosis that drove v2: on dev, v1 sat out H0–H2 (warm-up), and a tight score exit in H11 missed the H12–14 leg (+0.74%). It then whipsawed through H15–H21: H21 lost $6.40 while the market moved only −0.08%. In thin pools it sent about 80 tiny slices, each exposed to `no_bar`. v3 leaves the dev path unchanged (same action log as v2), so its gain comes entirely from non-dev windows.

Each version was selected on seeds 1–5 and checked on holdout seeds 6–10. The chosen parameters sit on a broad plateau: every neighbouring grid point is within about $0.5/window.

**Tested and rejected** (no gain, or a loss over 10 seeds):
- fractional two-tier exposure: −$5.6/window
- multi-horizon alignment gates (`zSlow > 0`): −$2.2
- downside semi-variance gate
- structural higher-low gate
- loss-streak entry penalty
- late-window entry boost
- pullback-only entries
- asymmetric (faster) exit slicing

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
