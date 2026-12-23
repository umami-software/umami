import { v4 as uuidv4 } from 'uuid';

export interface WeightedOption<T> {
  value: T;
  weight: number;
}

let rng: () => number = Math.random;
let extraRng: () => number = Math.random;

// Mulberry32. With a seed, every run produces the same data, which docs screenshots rely on.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function setSeed(seed: number): void {
  rng = mulberry32(seed);
  extraRng = mulberry32(seed ^ 0x9e3779b9);
}

export function random(): number {
  return rng();
}

// A separate stream for data added after the docs screenshots were set up. Drawing from
// it doesn't shift the main stream, so the rest of the seeded data stays the same.
export function extraRandom(): number {
  return extraRng();
}

export function weightedRandom<T>(options: WeightedOption<T>[], rand = random): T {
  const totalWeight = options.reduce((sum, opt) => sum + opt.weight, 0);
  let remaining = rand() * totalWeight;

  for (const option of options) {
    remaining -= option.weight;
    if (remaining <= 0) {
      return option.value;
    }
  }

  return options[options.length - 1].value;
}

export function randomInt(min: number, max: number): number {
  return Math.floor(random() * (max - min + 1)) + min;
}

export function randomFloat(min: number, max: number): number {
  return random() * (max - min) + min;
}

export function pickRandom<T>(array: T[]): T {
  return array[Math.floor(random() * array.length)];
}

export function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function uuid(): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = Math.floor(random() * 256);
  }
  return uuidv4({ random: bytes });
}

export function generateDatesBetween(startDate: Date, endDate: Date): Date[] {
  const dates: Date[] = [];
  const current = new Date(startDate);
  current.setHours(0, 0, 0, 0);

  while (current <= endDate) {
    dates.push(new Date(current));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 60 * 60 * 1000);
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

export function addSeconds(date: Date, seconds: number): Date {
  return new Date(date.getTime() + seconds * 1000);
}

export function subDays(date: Date, days: number): Date {
  return new Date(date.getTime() - days * 24 * 60 * 60 * 1000);
}

export function formatNumber(num: number): string {
  return num.toLocaleString();
}

export function progressBar(current: number, total: number, width = 30): string {
  const percent = current / total;
  const filled = Math.round(width * percent);
  const empty = width - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${Math.round(percent * 100)}%`;
}
