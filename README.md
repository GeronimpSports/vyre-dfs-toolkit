# VYRE DFS Toolkit

Check an NBA Classic lineup before you use it in a spreadsheet, dashboard or historical study. A salary file and a row of player IDs are enough. The toolkit checks every seat in order, reports all roster violations together and keeps the two FanDuel utility columns distinct.

**Node.js 20+** · **ES modules** · **Zero dependencies** · **MIT**

## Try it in a minute

Download or clone the project, open its directory and run the fictional examples. No install, account or API key is required.

```sh
node bin/cli.js check dk examples/dk-salaries.csv examples/dk-lineups.csv
```

```json
[
  {
    "row": 2,
    "valid": true,
    "salary": 49700,
    "remaining": 300,
    "errors": []
  }
]
```

See what happens when a player is missing from the salary list or appears twice. The third lineup in this sample still passes.

```sh
node bin/cli.js check dk examples/dk-salaries.csv examples/rejections.csv
```

## Compare scoring and roster eras

The same 24-point triple-double earns **64 DraftKings points** and **58.5 FanDuel points**. See the [box score](examples/box.json) and change one value at a time.

```sh
node bin/cli.js score dk examples/box.json
node bin/cli.js score fd examples/box.json
node bin/cli.js check fd examples/fd-salaries.csv examples/fd-lineups.csv 2026-10-20
node bin/cli.js check fd examples/fd-salaries.csv examples/fd-legacy.csv 2026-10-19
node bin/cli.js export fd examples/fd-lineups.csv
```

| NBA Classic format | Salary cap | Slot order |
| --- | ---: | --- |
| DraftKings | $50,000 | PG · SG · SF · PF · C · G · F · UTIL |
| FanDuel from October 20, 2026 | $60,000 | PG · SG · SF · PF · C · G/F · F/C · UTIL · UTIL |
| Earlier FanDuel roster | $60,000 | PG · PG · SG · SG · SF · SF · PF · PF · C |

Both sites require players from at least two games. FanDuel also requires at least three teams and allows up to four players from one team. Use the contest's printed date in `YYYY-MM-DD` form. Omitting it selects the latest layout. Historical support covers the FanDuel slot change only.

## Use the library

From the project root, save this example as `check.mjs` and run `node check.mjs`.

```js
import { readFileSync } from 'node:fs';
import { readSalaries, assignSlots, validateLineup, writeLineups } from './src/index.js';

const csv = readFileSync('examples/fd-salaries.csv', 'utf8');
const nine = readSalaries('fd', csv);
const ordered = assignSlots('fd', nine, '2026-10-20');
if (!ordered) throw new Error('No legal position assignment');

const report = validateLineup('fd', ordered, '2026-10-20');
if (report.valid) {
  console.log(writeLineups('fd', [ordered.map(p => p.id)], '2026-10-20'));
} else {
  console.log(report.errors);
}
```

Use `validateLineup` on an existing ordered entry to detect misplaced players. Use `assignSlots` for a fixed, unordered group when you need one possible assignment. It never chooses players from a larger pool and it does not check salary, teams or games.

### API reference

Import from [src/index.js](src/index.js). Site keys are `dk`, `draftkings`, `fd` and `fanduel`. A trailing `date` is always optional.

| Function | Result |
| --- | --- |
| `rulesFor(site, date)` | Cap, slots, minimum games and teams, and team limit |
| `eligibleSlots(site, position, date)` | Distinct labels in roster order. Use base positions such as `SG/SF`. |
| `scoreBox(site, box)` | Total points for a completed box score. Supply nonnegative whole counts for points, rebounds, assists, steals, blocks and turnovers. DraftKings also needs threes made in `threes`. |
| `readSalaries(site, csv)` | An array of players with `id`, `name`, `position`, `team`, `game` and `salary` |
| `readLineups(site, csv, date)` | One ordered array of ID strings per entry |
| `writeLineups(site, rows, date)` | A slot header and ID rows with CRLF line endings |
| `assignSlots(site, players, date)` | Ordered player records or `null` when positions, size or duplicate IDs prevent assignment |
| `validateLineup(site, players, date)` | An object with `valid`, `salary`, `remaining` and an array of errors with `code` and `message` |

A player passed directly to the library needs an ID string, a base position string, a positive integer salary and consistent team and game labels. Name is optional. Use the same game label for both teams. Malformed data throws an exception. Roster violations appear in the returned report.

### CSV formats and exit codes

* Use a **standalone salary file** from one slate. [DraftKings](examples/dk-salaries.csv) requires ID, Name, Position, Salary, TeamAbbrev and Game Info. [FanDuel](examples/fd-salaries.csv) requires Id, Nickname, Position, Salary, Team and Game. Column order and case are flexible. The matchup starts with `AWAY@HOME`. Extra columns are ignored.
* Use a **slot-only lineup CSV** with the exact headers shown in the table, in order. IDs stay strings. DraftKings accepts `123` or `Name (123)`. FanDuel accepts `123-456` or `123-456:Name`. Use [the examples](examples/) to check your layout. Strip entry metadata and side tables first.
* `export` normalizes lineup rows to IDs only. Run `check` separately for validation. Exported rows are for data exchange. The tool does not submit entries, edit contests or generate account-specific upload templates.
* Exit **0** means success, **1** means at least one invalid lineup, and **2** means an input or command error. Records start at row 2 after the header. Blank lines are ignored.

## Scope and verification

This offline tool covers standard multi-game NBA Classic contests. It cannot verify locks, scratches, slate membership beyond the supplied pool, special contest restrictions or single-game multipliers. Check your contest rules before relying on a result. Examples use invented teams, players and IDs.

Scoring references include [DraftKings NBA Classic](https://external.draftkings.com/help/rules/nba/classic), [FanDuel scoring](https://www.fanduel.com/research/fantasy-basketball-printable-cheat-sheets-player-rankings-and-nba-schedule-grid) and [stacked bonuses](https://dfs.studio/projections/nba/scoring). The FanDuel layout follows the [2026 roster change](https://dfshero.com/help/sports/nba) and [team limits](https://softspotdfs.com/guides/draftkings-vs-fanduel-nba-dfs-scoring/).

Run `node --test --test-concurrency=1` to check scoring, CSV handling, roster restrictions and slot matching. See [Contributing](CONTRIBUTING.md) for ways to help. If you use this in another project, a public example or a small reproducible issue helps guide future releases.

## Project history

The DFS work behind this toolkit began in June 2026, before the VYRE name. The standalone library [first shipped as open source on December 13, 2026](https://github.com/GeronimpSports/vyre-dfs-toolkit/commit/4615c60707d328bdbf45ee3f453d9afeaf98c0a4).

| Date | Milestone |
| --- | --- |
| June 18, 2026 | The original NBA DFS workflow required all eight DraftKings Classic positions to be filled legally before scoring a lineup. |
| August 2026 | Early VYREDFS prototypes added a lineup builder, fixed its behavior and tested CSV exports against a historical slate. |
| November 18, 2026 | Work on the VYREDFS site covered multi-position eligibility for DraftKings flex slots and parsing CSV files with extra columns. |
| December 8, 2026 | VYREDFS replayed archived DraftKings and FanDuel slates to check salaries, position eligibility, roster composition and duplicate lineups. |
| December 13, 2026 | The standalone toolkit launched under the MIT license with a command-line interface, fictional examples and 25 passing tests. |

### Compatibility with earlier exports

On December 13, we used version 0.1.0 to read, write and reread three archived VYREDFS lineup files. All 150 DraftKings rows from November 27 and 500 FanDuel rows from December 1 retained the same player IDs in the same slots, including both FanDuel utility columns. This check measured CSV compatibility only. The archive dates refer to the source files.

An independent project from [VYRE DFS](https://vyredfs.com). No affiliation with DraftKings, FanDuel or the NBA. [MIT license](LICENSE).
