#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { scoreBox, readSalaries, readLineups, validateLineup, writeLineups } from '../src/index.js';

const usage = [
  'vyre-dfs score dk|fd box.json',
  'vyre-dfs check dk|fd salaries.csv lineups.csv [YYYY-MM-DD]',
  'vyre-dfs export dk|fd lineups.csv [YYYY-MM-DD]'
].join('\n');
const load = path => readFileSync(path, 'utf8');
const print = value => console.log(JSON.stringify(value, null, 2));

function main([command, site, ...args]) {
  if (!command || command === '--help' || command === '-h') return console.log(usage);
  if (command === 'score' && args.length === 1) {
    return print({ points: scoreBox(site, JSON.parse(load(args[0]))) });
  }
  if (command === 'export' && [1, 2].includes(args.length)) {
    const [file, date] = args;
    const rows = readLineups(site, load(file), date);
    process.stdout.write(writeLineups(site, rows, date));
    return;
  }
  if (command !== 'check' || ![2, 3].includes(args.length)) throw new Error(usage);
  const [salaryFile, lineupFile, date] = args;
  const pool = new Map(readSalaries(site, load(salaryFile)).map(p => [p.id, p]));
  const results = readLineups(site, load(lineupFile), date).map((ids, i) => {
    const unknown = ids.filter(id => !pool.has(id));
    if (unknown.length) {
      return { row: i + 2, valid: false, errors: unknown.map(id =>
        ({ code: 'unknown', message: 'No salary entry for ID ' + id })) };
    }
    return { row: i + 2, ...validateLineup(site, ids.map(id => pool.get(id)), date) };
  });
  print(results);
  if (results.some(result => !result.valid)) process.exitCode = 1;
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
