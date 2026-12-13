import { rulesFor, eligibleSlots } from './rules.js';

export function playerId(site, id) {
  const syntax = site === 'dk' ? /^\d+$/ : /^\d+(?:-\d+)?$/;
  if (typeof id !== 'string' || !syntax.test(id)) throw new TypeError('Invalid player ID');
  return id;
}

function inspect(rules, players, date) {
  if (!Array.isArray(players)) throw new TypeError('Expected an array of players');
  return Array.from(players, (player, index) => {
    try {
      playerId(rules.site, player?.id);
      if (!Number.isSafeInteger(player.salary) || player.salary <= 0 || player.salary > 1_000_000) {
        throw new RangeError('Salary must be a positive whole dollar amount up to 1000000');
      }
      for (const key of ['team', 'game']) {
        if (typeof player[key] !== 'string' || !player[key].trim()) throw new TypeError('Missing ' + key);
      }
      return { id: player.id, salary: player.salary, team: player.team.trim().toUpperCase(),
        game: player.game.trim().toUpperCase(), allowed: eligibleSlots(rules.site, player.position, date) };
    } catch (error) {
      throw new TypeError('Player ' + (index + 1) + ' — ' + error.message);
    }
  });
}

// Match a fixed group of players to distinct slot indices. When a position
// is occupied, first try to move that player into another eligible slot.
export function assignSlots(site, players, date) {
  const rules = rulesFor(site, date);
  const rows = inspect(rules, players, date);
  const owner = rules.slots.map(() => -1);
  if (rows.length !== owner.length || new Set(rows.map(p => p.id)).size !== rows.length) return null;

  function place(index, visited) {
    for (const [i, slot] of rules.slots.entries()) {
      if (visited.has(i) || !rows[index].allowed.includes(slot)) continue;
      visited.add(i);
      if (owner[i] === -1 || place(owner[i], visited)) {
        owner[i] = index;
        return true;
      }
    }
    return false;
  }
  if (!rows.every((_, i) => place(i, new Set()))) return null;
  return owner.map(i => players[i]);
}

// Validate the order supplied by the caller without moving any player.
export function validateLineup(site, players, date) {
  const rules = rulesFor(site, date);
  const rows = inspect(rules, players, date);
  const errors = [];
  const ids = new Set();
  const teams = new Map();
  const games = new Set();
  const teamGames = new Map();
  let salary = 0;
  function issue(code, message) { errors.push({ code, message }); }

  if (rows.length !== rules.slots.length) issue('size', 'Expected ' + rules.slots.length + ' players');
  for (const [index, row] of rows.entries()) {
    if (ids.has(row.id)) issue('duplicate', 'Repeated ID ' + row.id);
    ids.add(row.id);
    const slot = rules.slots[index];
    if (slot && !row.allowed.includes(slot)) {
      issue('position', 'Column ' + (index + 1) + ' (' + slot + ') cannot hold ID ' + row.id);
    }
    salary += row.salary;
    games.add(row.game);
    teams.set(row.team, (teams.get(row.team) ?? 0) + 1);
    if (teamGames.has(row.team) && teamGames.get(row.team) !== row.game) {
      issue('game', 'Conflicting game IDs for ' + row.team);
    }
    teamGames.set(row.team, row.game);
  }
  if (salary > rules.cap) issue('cap', 'Over salary cap by $' + (salary - rules.cap));
  if (games.size < rules.minGames) issue('games', 'Use at least ' + rules.minGames + ' games');
  if (teams.size < rules.minTeams) issue('teams', 'Use at least ' + rules.minTeams + ' teams');
  for (const [team, count] of teams) {
    if (count > rules.maxPerTeam) issue('team_limit', 'Too many players from ' + team);
  }
  return { valid: errors.length === 0, salary, remaining: rules.cap - salary, errors };
}
