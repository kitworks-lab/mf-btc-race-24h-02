export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}

export class Ring {
  private readonly data: number[];
  private head = 0;
  private count = 0;

  constructor(capacity: number) {
    this.data = new Array<number>(capacity).fill(0);
  }

  get size(): number {
    return this.count;
  }

  push(value: number): void {
    this.data[this.head] = value;
    this.head = (this.head + 1) % this.data.length;
    if (this.count < this.data.length) this.count++;
  }

  back(lag: number): number {
    const index = (this.head - 1 - lag + this.data.length * 2) % this.data.length;
    return this.data[index];
  }
}

export class Ewma {
  private readonly alpha: number;
  value: number | null = null;

  constructor(halfLife: number) {
    this.alpha = 1 - Math.pow(0.5, 1 / halfLife);
  }

  update(sample: number): number {
    this.value = this.value === null ? sample : this.value + this.alpha * (sample - this.value);
    return this.value;
  }
}
