import { calcBpm, DURATION_OPTIONS, multiplierOf } from '../bpm';

describe('BPM calculation & multipliers', () => {
  it('exposes 15s, 30s, and 60s duration modes with expected multipliers', () => {
    expect(DURATION_OPTIONS).toEqual([15, 30, 60]);
    expect(multiplierOf(15)).toBe(4);
    expect(multiplierOf(30)).toBe(2);
    expect(multiplierOf(60)).toBe(1);
  });

  it('calculates BPM accurately across 15s, 30s, and 60s durations', () => {
    expect(calcBpm(6, 15)).toBe(24);
    expect(calcBpm(8, 15)).toBe(32);
    expect(calcBpm(12, 30)).toBe(24);
    expect(calcBpm(16, 30)).toBe(32);
    expect(calcBpm(23, 60)).toBe(23);
  });

  it('clamps negative tap counts to 0', () => {
    expect(calcBpm(0, 30)).toBe(0);
    expect(calcBpm(-3, 15)).toBe(0);
  });
});
