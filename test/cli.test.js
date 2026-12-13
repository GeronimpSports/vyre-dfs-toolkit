import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

function run(...args) {
  return spawnSync(process.execPath, ['bin/cli.js', ...args], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', timeout: 5000
  });
}

test('score and check run from a clean checkout', () => {
  for (const [site, points] of [['dk', 64], ['fd', 58.5]]) {
    const score = run('score', site, 'examples/box.json');
    assert.equal(score.status, 0);
    assert.equal(JSON.parse(score.stdout).points, points);
    const check = run('check', site, 'examples/' + site + '-salaries.csv', 'examples/' + site + '-lineups.csv');
    assert.equal(check.status, 0);
    assert.ok(JSON.parse(check.stdout)[0].valid);
  }
});

test('invalid rosters return status 1 and preserve other results', () => {
  const check = run('check', 'dk', 'examples/dk-salaries.csv', 'examples/rejections.csv');
  assert.equal(check.status, 1);
  const results = JSON.parse(check.stdout);
  assert.deepEqual(results.map(r => r.valid), [false, false, true]);
  assert.equal(results[0].errors[0].code, 'unknown');
  assert.equal(results[1].errors[0].code, 'duplicate');
});

test('input failures return status 2 with a readable message', () => {
  const result = run('check', 'fd', 'examples/fd-salaries.csv', 'examples/fd-legacy.csv');
  assert.equal(result.status, 2);
  assert.match(result.stderr, /header/);
  assert.equal(result.stdout, '');
});

test('export writes only slot headers and clean IDs', () => {
  const result = run('export', 'dk', 'examples/dk-lineups.csv');
  assert.equal(result.status, 0);
  assert.equal(result.stdout, 'PG,SG,SF,PF,C,G,F,UTIL\r\n101,102,103,104,105,106,107,108\r\n');
});
