import test from 'node:test';
import assert from 'node:assert/strict';
import { rulesFor, eligibleSlots, scoreBox } from '../src/index.js';

const empty = { points: 0, threes: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0 };

test('each box score category has the expected independent weight', () => {
  const factors = { points: [1, 1], threes: [0.5, 0], rebounds: [1.25, 1.2], assists: [1.5, 1.5],
    steals: [2, 3], blocks: [2, 3], turnovers: [-0.5, -1] };
  for (const [stat, values] of Object.entries(factors)) {
    for (const [i, site] of ['dk', 'fd'].entries()) {
      const start = stat === 'threes' ? 3 : 0;
      assert.equal(scoreBox(site, { ...empty, points: start, [stat]: 1 }), start + values[i]);
    }
  }
});

test('bonuses stack once each and ignore turnovers and made threes', () => {
  const line = { ...empty, points: 30, threes: 10, turnovers: 10 };
  assert.equal(scoreBox('dk', line), 30);
  assert.equal(scoreBox('dk', { ...line, assists: 10 }), 46.5);
  assert.equal(scoreBox('dk', { ...line, assists: 10, steals: 10 }), 69.5);
  assert.equal(scoreBox('dk', { ...line, assists: 10, steals: 10, blocks: 10 }), 89.5);
  assert.equal(scoreBox('fd', { ...line, assists: 10, steals: 10 }), 65);
});

test('FanDuel accepts a box without threes and returns stable decimals', () => {
  const { threes, ...basic } = empty;
  assert.equal(scoreBox('fanduel', { ...basic, rebounds: 3 }), 3.6);
  assert.throws(() => scoreBox('draftkings', basic), /threes/);
});

test('bad counts never turn into silent zeros', () => {
  for (const n of [undefined, -1, 0.5, '1', NaN, Infinity, null]) {
    assert.throws(() => scoreBox('dk', { ...empty, assists: n }), /assists/);
  }
  assert.throws(() => scoreBox('dk', { ...empty, threes: 1 }), /exceed/);
  assert.throws(() => scoreBox('other', empty), /Expected/);
});

test('FanDuel uses the slate calendar date at the 2026 switch', () => {
  assert.deepEqual(rulesFor('fd', '2026-10-19').slots, 'PG PG SG SG SF SF PF PF C'.split(' '));
  assert.deepEqual(rulesFor('fd', '2026-10-20').slots, 'PG SG SF PF C G/F F/C UTIL UTIL'.split(' '));
  assert.deepEqual(rulesFor('fd'), rulesFor('fd', '2026-10-20'));
  assert.deepEqual(rulesFor('dk').slots, 'PG SG SF PF C G F UTIL'.split(' '));
  assert.equal(rulesFor('dk').cap, 50000);
  assert.equal(rulesFor('fd').cap, 60000);
});

test('date typos, invalid calendar days and unknown sites fail', () => {
  for (const d of ['2026-02-29', '', '2026-1-08', '10/19/2026', '2026-10-20T00:00Z', null]) {
    assert.throws(() => rulesFor('fd', d), /calendar/);
  }
  assert.doesNotThrow(() => rulesFor('fd', '2024-02-29'));
  assert.throws(() => rulesFor('other'), /Expected/);
});

test('returned rule sets cannot mutate future calls', () => {
  rulesFor('fd').slots.pop();
  assert.equal(rulesFor('fd').slots.length, 9);
});

test('position labels are unique even when more than one seat exists', () => {
  assert.deepEqual(eligibleSlots('dk', ' sg / sf '), ['SG', 'SF', 'G', 'F', 'UTIL']);
  assert.deepEqual(eligibleSlots('fd', 'C'), ['C', 'F/C', 'UTIL']);
  assert.deepEqual(eligibleSlots('fd', 'SF'), ['SF', 'G/F', 'F/C', 'UTIL']);
  assert.deepEqual(eligibleSlots('fd', 'SG/PG', '2026-10-19'), ['PG', 'SG']);
  for (const pos of ['PG/BAD', 'G', 'UTIL', '', 'PG/', null]) {
    assert.throws(() => eligibleSlots('dk', pos));
  }
});
