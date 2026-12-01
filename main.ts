import { runBars } from './vendor/makefun-bars.ts';
import { Strategy } from './src/strategy.ts';

const strategy = new Strategy();

await runBars({
  onBatch(state, batch) {
    return strategy.decide(state, batch);
  },
});
