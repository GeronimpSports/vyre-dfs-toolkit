import { positions, rulesFor } from './rules.js';
import { playerId } from './roster.js';

// Read one complete field per match. Anchoring at the cursor keeps bad
// quotes from being silently treated as delimiters in a later column.
function table(text) {
  if (typeof text !== 'string') throw new TypeError('Expected CSV text');
  const input = text.replace(/^\uFEFF/, '');
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(\r\n|[\r\n,]|$)/y;
  const rows = [];
  let record = [];
  for (;;) {
    const match = field.exec(input);
    if (!match) throw new SyntaxError('Malformed CSV in record ' + (rows.length + 1));
    record.push(match[2] ?? match[1].replaceAll('""', '"'));
    if (match[3] === ',') continue;
    if (record.length !== 1 || record[0].trim()) rows.push(record);
    if (field.lastIndex >= input.length) break;
    record = [];
  }
  if (rows.length < 2) throw new SyntaxError('Expected a header and at least one data row');
  const [header, ...body] = rows;
  for (const [i, row] of body.entries()) {
    if (row.length !== header.length) throw new SyntaxError('Wrong number of fields in row ' + (i + 2));
  }
  return { header: header.map(value => value.trim().toUpperCase()), body };
}

function parseId(site, value) {
  const text = value.trim();
  const id = site === 'dk' ? text.match(/\((\d+)\)$/)?.[1] : text.split(':', 1)[0].trim();
  return playerId(site, id ?? text);
}

// Accept standalone player pools. Ignore unrelated columns by name.
export function readSalaries(site, text) {
  const rules = rulesFor(site);
  const { header, body } = table(text);
  const required = rules.site === 'dk'
    ? ['ID', 'NAME', 'POSITION', 'SALARY', 'TEAMABBREV', 'GAME INFO']
    : ['ID', 'NICKNAME', 'POSITION', 'SALARY', 'TEAM', 'GAME'];
  const indexes = required.map(key => {
    const i = header.indexOf(key);
    if (i < 0 || i !== header.lastIndexOf(key)) throw new SyntaxError('Expected one ' + key + ' column');
    return i;
  });
  const seen = new Set();
  return body.map((row, i) => {
    try {
      const [raw, name, role, cost, club, matchup] = indexes.map(index => row[index].trim());
      const id = playerId(rules.site, raw);
      if (seen.has(id)) throw new Error('Duplicate player ID ' + id);
      seen.add(id);
      if (!name) throw new Error('Missing name');
      if (!/^\d+$/.test(cost) || +cost < 1 || +cost > 1_000_000) throw new Error('Invalid salary');
      const team = club.toUpperCase();
      const match = /^([A-Z0-9]+)\s*@\s*([A-Z0-9]+)(?:\s|$)/.exec(matchup.toUpperCase());
      if (!match || match[1] === match[2] || (team !== match[1] && team !== match[2])) {
        throw new Error('Expected an AWAY@HOME matchup containing the team');
      }
      return { id, name, position: positions(role).join('/'), salary: +cost, team,
        game: match[1] + '@' + match[2] };
    } catch (error) {
      throw new SyntaxError('Salary row ' + (i + 2) + ' — ' + error.message);
    }
  });
}

// Repeated labels (PG, PG or UTIL, UTIL) are separate seats by index.
export function readLineups(site, text, date) {
  const rules = rulesFor(site, date);
  const { header, body } = table(text);
  if (header.length !== rules.slots.length || header.some((cell, i) => cell !== rules.slots[i])) {
    throw new SyntaxError('Expected slot header ' + rules.slots.join(','));
  }
  return body.map((row, i) => row.map((value, j) => {
    try { return parseId(rules.site, value); }
    catch { throw new SyntaxError('Invalid ID in lineup row ' + (i + 2) + ', column ' + (j + 1)); }
  }));
}

export function writeLineups(site, lineups, date) {
  const rules = rulesFor(site, date);
  if (!Array.isArray(lineups) || !lineups.length) throw new TypeError('Expected at least one lineup');
  const rows = Array.from(lineups, ids => {
    if (!Array.isArray(ids) || ids.length !== rules.slots.length) throw new RangeError('Wrong lineup length');
    // Only numeric or hyphenated site IDs are emitted, never names or formulas.
    return Array.from(ids, id => playerId(rules.site, id)).join(',');
  });
  return [rules.slots.join(','), ...rows, ''].join('\r\n');
}
