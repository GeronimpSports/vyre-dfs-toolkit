import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assignSlots, validateLineup, readSalaries, readLineups, writeLineups,
  rulesFor, eligibleSlots } from '../src/index.js';

const read = file => readFileSync(new URL('../examples/' + file + '.csv', import.meta.url), 'utf8');
const pool = site => readSalaries(site, read(site + '-salaries'));
const codes = (site, lineup) => validateLineup(site, lineup).errors.map(e => e.code);
const legacy = '2026-10-19';

for (const [site, file, date, salary] of [
  ['dk', 'dk-lineups', undefined, 49700],
  ['fd', 'fd-lineups', '2026-10-20', 57100],
  ['fd', 'fd-legacy', legacy, 57100]
]) {
  test(file + ' imports and exports without losing a repeated slot', () => {
    const players = pool(site);
    const [ids] = readLineups(site, read(file), date);
    const lineup = ids.map(id => players.find(p => p.id === id));
    const result = validateLineup(site, lineup, date);
    assert.deepEqual(result, { valid: true, salary, remaining: rulesFor(site).cap - salary, errors: [] });
    const rows = [ids, ids.slice().reverse()];
    assert.deepEqual(readLineups(site, writeLineups(site, rows, date), date), rows);
    const matched = assignSlots(site, players.reverse(), date);
    assert.equal(validateLineup(site, matched, date).valid, true);
  });
}

test('the salary cap is inclusive and reports a one dollar overage', () => {
  for (const site of ['dk', 'fd']) {
    const players = pool(site);
    players[0].salary += validateLineup(site, players).remaining;
    assert.equal(validateLineup(site, players).valid, true);
    players[0].salary++;
    assert.deepEqual(codes(site, players), ['cap']);
    assert.equal(validateLineup(site, players).remaining, -1);
  }
});

test('ordered checks do not rearrange a bad roster, even if a legal order exists', () => {
  const players = pool('dk');
  [players[4], players[0]] = [players[0], players[4]];
  const snapshot = structuredClone(players);
  assert.deepEqual(codes('dk', players), ['position', 'position']);
  assert.ok(validateLineup('dk', assignSlots('dk', players)).valid);
  assert.deepEqual(players, snapshot);
});

test('duplicates, missing players and impossible assignments are rejected', () => {
  const players = pool('dk');
  players[7] = players[4];
  assert.deepEqual(codes('dk', players), ['duplicate', 'cap']);
  assert.equal(validateLineup('dk', players).remaining, -1300);
  players[7] = players[6];
  assert.deepEqual(codes('dk', players), ['duplicate']);
  assert.equal(assignSlots('dk', players), null);
  assert.ok(codes('dk', players.slice(1)).includes('size'));
  assert.equal(assignSlots('dk', pool('dk').map(p => ({ ...p, position: 'C' }))), null);
});

test('FanDuel enforces the four-player team limit and team diversity', () => {
  const players = pool('fd');
  for (let i = 0; i < 5; i++) Object.assign(players[i], { team: 'ASH', game: 'ASH@BAY' });
  assert.ok(codes('fd', players).includes('team_limit'));
  players.forEach(p => Object.assign(p, { team: 'ASH', game: 'ASH@BAY' }));
  assert.deepEqual(codes('fd', players), ['games', 'teams', 'team_limit']);
});

test('a single game or conflicting team assignments are reported', () => {
  const players = pool('dk');
  players.forEach(p => { p.game = 'game1'; });
  assert.deepEqual(codes('dk', players), ['games']);
  players[0].game = 'game2';
  assert.ok(codes('dk', players).includes('game'));
});

test('malformed player data throws with row context', () => {
  for (const bad of [{ salary: -1 }, { salary: 0 }, { team: '' }, { game: null }, { id: 1 }, { position: 'F' }]) {
    const players = pool('dk');
    Object.assign(players[0], bad);
    assert.throws(() => validateLineup('dk', players), /Player 1/);
  }
});

test('matching agrees with an independent set of reachable slot masks', () => {
  let seed = 2371;
  const roles = ['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'PF/C', 'SF/PF'];
  for (const [site, date] of [['dk'], ['fd'], ['fd', legacy]]) {
    const { slots } = rulesFor(site, date);
    const players = pool(site);
    for (let trial = 0; trial < 80; trial++) {
      let masks = new Set([0]);
      for (const player of players) {
        seed = Math.imul(1664525, seed) + 1013904223 >>> 0;
        player.position = roles[seed % roles.length];
        const eligible = eligibleSlots(site, player.position, date);
        const next = new Set();
        for (const mask of masks) {
          slots.forEach((slot, i) => {
            const bit = 1 << i;
            if (eligible.includes(slot) && !(mask & bit)) next.add(mask | bit);
          });
        }
        masks = next;
      }
      const found = assignSlots(site, players, date);
      assert.equal(Boolean(found), masks.size === 1);
      if (found) assert.ok(validateLineup(site, found, date).valid);
    }
  }
});

test('CSV supports BOM, CRLF, quotes, embedded line breaks and long IDs', () => {
  const csv = '\uFEFF' + read('dk-salaries').replaceAll('\n', '\r\n')
    .replace('"Brook, Kim"', '"K ""B""\r\nBrook"').replace(',101,', ',001234567890123456789,');
  const [first] = readSalaries('dk', csv);
  assert.equal(first.name, 'K "B"\r\nBrook');
  assert.equal(first.id, '001234567890123456789');
});

test('salary CSV rejects damaged or ambiguous data', () => {
  const csv = read('dk-salaries');
  for (const bad of [csv.replace('Salary', 'ID'), csv.replace('Salary', 'Price'),
    csv.replace(',102,', ',101,'), csv.replace('8100', '1e4'), csv.replace('ASH@BAY', 'ELM@FOX'),
    csv.replace('"Brook, Kim"', '"Brook, Kim"x'), csv + '"oops', csv + 'incomplete,record\n', '']) {
    assert.throws(() => readSalaries('dk', bad), SyntaxError);
  }
});

test('lineup CSV rejects the wrong era, extra columns and invalid IDs', () => {
  assert.throws(() => readLineups('fd', read('fd-legacy')), /header/);
  assert.throws(() => readLineups('fd', read('fd-lineups'), legacy), /header/);
  assert.throws(() => readLineups('dk', read('dk-lineups').replace('102', '102,103')), /fields/);
  assert.throws(() => readLineups('dk', read('dk-lineups').replace('102', 'unknown')), /row 2, column 2/);
  assert.throws(() => writeLineups('dk', []));
  assert.throws(() => writeLineups('dk', [['101']]));
  for (const bad of ['=1+1', '+111', '@ref', '101,102', '1-2', '']) {
    assert.throws(() => writeLineups('dk', [Array(8).fill(bad)]));
  }
});
