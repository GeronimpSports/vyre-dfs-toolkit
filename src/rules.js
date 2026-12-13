const base = ['PG', 'SG', 'SF', 'PF', 'C'];
const flex = new Map([
  ['G', ['PG', 'SG']],
  ['F', ['SF', 'PF']],
  ['G/F', ['PG', 'SG', 'SF', 'PF']],
  ['F/C', ['SF', 'PF', 'C']],
  ['UTIL', base]
]);

function platform(site) {
  if (site === 'dk' || site === 'draftkings') return 'dk';
  if (site === 'fd' || site === 'fanduel') return 'fd';
  throw new TypeError('Expected dk, draftkings, fd or fanduel');
}

// Use the printed slate date. A local time zone must never change a roster.
export function rulesFor(site, date) {
  const key = platform(site);
  if (date !== undefined) {
    const instant = new Date(String(date) + 'T00:00:00Z');
    if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(+instant) || instant.toISOString().slice(0, 10) !== date) {
      throw new RangeError('Expected a calendar date in YYYY-MM-DD format');
    }
  }
  if (key === 'dk') {
    return { site: key, cap: 50000, minGames: 2, minTeams: 2, maxPerTeam: 8,
      slots: [...base, 'G', 'F', 'UTIL'] };
  }
  const legacy = date !== undefined && date < '2026-10-20';
  return { site: key, cap: 60000, minGames: 2, minTeams: 3, maxPerTeam: 4,
    slots: legacy ? ['PG', 'PG', 'SG', 'SG', 'SF', 'SF', 'PF', 'PF', 'C']
                  : [...base, 'G/F', 'F/C', 'UTIL', 'UTIL'] };
}

export function positions(value) {
  if (typeof value !== 'string') throw new TypeError('Position must be a string');
  const parts = value.trim().toUpperCase().split(/\s*[/,]\s*|\s+/);
  if (parts.some(p => !base.includes(p))) {
    throw new RangeError('Use base positions PG, SG, SF, PF or C, separated by /');
  }
  return [...new Set(parts)];
}

export function eligibleSlots(site, position, date) {
  const eligible = positions(position);
  return [...new Set(rulesFor(site, date).slots)].filter(slot =>
    eligible.some(p => (flex.get(slot) ?? [slot]).includes(p)));
}

// Count in hundredths to make fractional rebounds and bonuses exact.
export function scoreBox(site, box) {
  const dk = platform(site) === 'dk';
  const weights = dk
    ? { points: 100, threes: 50, rebounds: 125, assists: 150, steals: 200, blocks: 200, turnovers: -50 }
    : { points: 100, rebounds: 120, assists: 150, steals: 300, blocks: 300, turnovers: -100 };
  let total = 0;
  for (const [field, multiplier] of Object.entries(weights)) {
    const value = box?.[field];
    if (!Number.isSafeInteger(value) || value < 0 || value > 1_000_000) {
      throw new RangeError('Missing or invalid box score count for ' + field);
    }
    total += multiplier * value;
  }
  if (dk) {
    if (box.threes * 3 > box.points) throw new RangeError('Made threes exceed points');
    const tens = ['points', 'assists', 'rebounds', 'steals', 'blocks']
      .filter(field => box[field] >= 10).length;
    if (tens >= 2) total += 150;
    if (tens >= 3) total += 300;
  }
  return total / 100;
}
