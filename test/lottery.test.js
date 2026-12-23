import test from 'node:test';
import assert from 'node:assert/strict';
import { generateWinner } from '../src/lottery.js';

test('winner stays inside the range, endpoints included', () => {
  for (const [min, max] of [[1, 1000], [50, 100], [-10, 10], [5, 5]]) {
    for (let i = 0; i < 5000; i++) {
      const n = generateWinner(min, max);
      assert.ok(Number.isInteger(n) && n >= min && n <= max);
    }
  }
});

test('invalid ranges are rejected', () => {
  for (const [min, max] of [[10, 1], [1.5, 3], ['1', 3], [undefined, 3], [0, 3e9]])
    assert.throws(() => generateWinner(min, max));
});

test('fairness: chi-square test on 1 to 10', (t) => {
  const draws = 100000;
  const counts = Array(10).fill(0);
  for (let i = 0; i < draws; i++) counts[generateWinner(1, 10) - 1]++;
  const expected = draws / 10;
  const chi = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
  t.diagnostic(`counts: ${counts.join(', ')}`);
  t.diagnostic(`chi-square: ${chi.toFixed(2)}`);
  // 33.72 = critical value, 9 degrees of freedom, p = 0.0001
  assert.ok(chi < 33.72);
});