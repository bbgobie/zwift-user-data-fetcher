const test = require('node:test');
const assert = require('node:assert/strict');
const {
  buildCsv,
  comparisonColor,
  DEFAULT_LOOKBACK_DAYS,
  ensureTeamColors,
  FIELD_OPTIONS,
  fetchRider,
  groupRidersByTeam,
  homeTeamDifference,
  isValidLookbackDays,
  mapWithConcurrency,
  MAX_CONCURRENT_RIDER_FETCHES,
  parsePowerProfile,
  parseRiderId,
  parseRiderOverview
} = require('../extension/data.mjs');

test('parseRiderId accepts ZwiftRacing rider IDs and profile URLs only', () => {
  assert.equal(parseRiderId('12345'), '12345');
  assert.equal(parseRiderId('https://www.zwiftracing.app/riders/12345?tab=power'), '12345');
  assert.equal(parseRiderId('https://example.com/riders/12345'), null);
  assert.equal(parseRiderId('123abc'), null);
});

test('parseRiderOverview reads profile fields from the ZwiftRacing API shape', () => {
  const rider = parseRiderOverview({
    success: true,
    data: { riderId: 123, name: 'Rider Name (USA)', weight: 70.5, ftp: 250 }
  }, 123);

  assert.deepEqual(rider, { id: '123', name: 'Rider Name', weightKg: 70.5, ftp: 250 });
});

test('parsePowerProfile extracts 90-day efforts and calculates missing W/kg', () => {
  const power = parsePowerProfile({
    data: {
      curve: [
        { durationSec: 15, d90: { w: 1050, wkg: 15 } },
        { durationSec: 300, d90: { w: 350 } }
      ]
    }
  }, 70);

  assert.deepEqual(power['15s'], { watts: 1050, wkg: 15 });
  assert.deepEqual(power['5min'], { watts: 350, wkg: 5 });
  assert.deepEqual(power['20min'], { watts: null, wkg: null });
});

test('parsePowerProfile filters dated efforts to a custom lookback, including the cutoff day', () => {
  const nowSeconds = 1_700_000_000;
  const power = parsePowerProfile({
    data: {
      durationBests: {
        w15: [
          { achievedAt: nowSeconds - 25 * 86400, w: 800, wkg: 12 },
          { achievedAt: nowSeconds - 24 * 86400, w: 750, wkg: 15 },
          { achievedAt: nowSeconds - 26 * 86400, w: 1200, wkg: 20 },
          { achievedAt: nowSeconds + 1, w: 1500, wkg: 22 }
        ]
      }
    }
  }, 70, 25, nowSeconds);

  assert.deepEqual(power['15s'], { watts: 800, wkg: 15 });
  assert.deepEqual(power['30s'], { watts: null, wkg: null });
});

test('parsePowerProfile requires dated efforts for a non-default period', () => {
  assert.throws(
    () => parsePowerProfile({ data: { curve: [{ durationSec: 15, d90: { w: 1050 } }] } }, 70, 25),
    /did not return dated power efforts/
  );
  assert.equal(isValidLookbackDays(DEFAULT_LOOKBACK_DAYS), true);
  assert.equal(isValidLookbackDays(1), true);
  assert.equal(isValidLookbackDays(365), true);
  assert.equal(isValidLookbackDays(0), false);
  assert.equal(isValidLookbackDays(25.5), false);
  assert.equal(isValidLookbackDays(366), false);
});

test('buildCsv quotes cells and prevents spreadsheet formula execution in team and rider names', () => {
  const csv = buildCsv([{
    team: '=IMPORTXML("bad")',
    data: {
      id: '123',
      name: 'Rider, "A"',
      weightKg: 70,
      ftp: 250,
      power: { '15s': { wkg: 15, watts: 1050 } }
    }
  }]);

  assert.match(csv, /"'=IMPORTXML\(""bad""\)"/);
  assert.match(csv, /"Rider, ""A"""/);
  assert.match(csv, /"15\.00"/);
  assert.match(csv, /"1050"/);
  assert.equal(csv.split('\r\n').length, 3);
});

test('buildCsv orders fields, adds team averages, and compares home against away for two teams', () => {
  const csv = buildCsv([
    {
      team: 'Team B',
      data: { id: '3', name: 'Rider C', weightKg: 90, ftp: 300, power: { '1min': { wkg: 3, watts: 270 }, '5min': { wkg: 4, watts: 360 } } }
    },
    {
      team: 'Team A',
      data: { id: '2', name: 'Rider B', weightKg: 80, ftp: 280, power: { '1min': { wkg: 5, watts: 400 }, '5min': { wkg: 4, watts: 320 } } }
    },
    {
      team: 'Team A',
      data: { id: '1', name: 'Rider A', weightKg: 70, ftp: 260, power: { '1min': { wkg: 4, watts: 280 }, '5min': { wkg: 3, watts: 210 } } }
    }
  ], ['weightKg', 'watts_5min', 'wkg_1min', 'watts_1min', 'wkg_5min']);

  const rows = csv.split('\r\n');
  assert.equal(rows[0], 'Team,Rider,Zwift Rider ID,Weight (kg),1 min W/kg,5 min W/kg,1 min Watts,5 min Watts');
  assert.equal(rows[1], '"Team B","Rider C","3","90.0","3.00","4.00","270","360"');
  assert.equal(rows[2], '"Team B","Average","","90.0","3.00","4.00","270.0","360.0"');
  assert.equal(rows[3], '"Team A","Rider A","1","70.0","4.00","3.00","280","210"');
  assert.equal(rows[4], '"Team A","Rider B","2","80.0","5.00","4.00","400","320"');
  assert.equal(rows[5], '"Team A","Average","","75.0","4.50","3.50","340.0","265.0"');
  assert.equal(rows[6], Array(8).fill('""').join(','));
  assert.equal(rows[7], '"Team B","Home vs Team A (+ better, - worse)","","-20.0%","-33.3%","+14.3%","-20.6%","+35.8%"');
  assert.equal(rows.length, 8);
});

test('groupRidersByTeam keeps the first-added team first', () => {
  const grouped = groupRidersByTeam([
    { team: 'Team B', data: { id: '1', name: 'Rider B' } },
    { team: 'Team A', data: { id: '2', name: 'Rider A' } },
    { team: 'Team B', data: { id: '3', name: 'Another B' } }
  ]);

  assert.deepEqual(grouped.map(({ team }) => team), ['Team B', 'Team A']);
});

test('buildCsv omits the home-versus-away row unless there are exactly two teams', () => {
  const rider = (team, id) => ({
    team,
    data: { id: String(id), name: `Rider ${id}`, weightKg: 70, ftp: 250 }
  });
  const singleTeamCsv = buildCsv([rider('Solo', 1)]);
  const threeTeamCsv = buildCsv([
    rider('Team A', 1),
    rider('Team B', 2),
    rider('Team C', 3)
  ]);

  assert.equal(singleTeamCsv.split('\r\n').length, 3);
  assert.doesNotMatch(singleTeamCsv, /Home vs/);
  assert.equal(threeTeamCsv.split('\r\n').length, 7);
  assert.doesNotMatch(threeTeamCsv, /Home vs/);
});

test('power fields are consistently ordered with all W/kg before watts', () => {
  const powerMetrics = FIELD_OPTIONS
    .filter(({ type }) => type === 'power')
    .map(({ metric }) => metric);
  assert.deepEqual(powerMetrics, [
    'wkg', 'wkg', 'wkg', 'wkg', 'wkg', 'wkg',
    'watts', 'watts', 'watts', 'watts', 'watts', 'watts'
  ]);
});

test('homeTeamDifference is signed relative to away and treats lower weight as better', () => {
  const wkgField = { type: 'power', duration: '1min', metric: 'wkg' };
  const weightField = { type: 'profile', id: 'weightKg' };
  const teams = [
    { riders: [{ data: { weightKg: 75, power: { '1min': { wkg: 4.5 } } } }] },
    { riders: [{ data: { weightKg: 90, power: { '1min': { wkg: 3 } } } }] }
  ];

  assert.equal(homeTeamDifference(teams, wkgField), 50);
  assert.ok(Math.abs(homeTeamDifference(teams, weightField) - 16.666666666666668) < 1e-10);
  assert.equal(homeTeamDifference(teams.slice(0, 1), wkgField), null);
  assert.equal(homeTeamDifference([...teams, { riders: [] }], wkgField), null);
  assert.equal(homeTeamDifference([
    { riders: [{ data: { power: { '1min': { wkg: 4 } } } }] },
    { riders: [{ data: { power: { '1min': { wkg: 0 } } } }] }
  ], wkgField), null);
});

test('comparisonColor uses the red-to-green range and reverses weight desirability', () => {
  assert.equal(comparisonColor(10, 10, 20), 'rgb(234,67,53)');
  assert.equal(comparisonColor(20, 10, 20), 'rgb(52,168,83)');
  assert.equal(comparisonColor(12.5, 10, 20), 'rgb(245,126,23)');
  assert.equal(comparisonColor(15, 10, 20), 'rgb(251,188,4)');
  assert.equal(comparisonColor(17.5, 10, 20), 'rgb(155,187,47)');
  assert.equal(comparisonColor(10, 10, 20, true), 'rgb(52,168,83)');
  assert.equal(comparisonColor(20, 10, 20, true), 'rgb(234,67,53)');
  assert.equal(comparisonColor(null, 10, 20), '#eef1f4');
});

test('ensureTeamColors assigns the requested defaults and preserves user selections', () => {
  const defaults = ensureTeamColors(['Team A', 'Unassigned', 'Team B']);
  assert.equal(defaults['Team A'], '#e68744');
  assert.equal(defaults['Team B'], '#47351f');
  assert.equal(defaults.Unassigned, '#687786');

  const updated = ensureTeamColors(['Team A', 'Team B', 'Team C'], {
    ...defaults,
    'Team A': '#123456'
  });
  assert.equal(updated['Team A'], '#123456');
  assert.equal(updated['Team B'], '#47351f');
  assert.equal(updated['Team C'], '#23866a');
});

test('mapWithConcurrency limits simultaneous rider jobs and preserves result order', async () => {
  let active = 0;
  let maximumActive = 0;
  const results = await mapWithConcurrency([1, 2, 3, 4, 5], MAX_CONCURRENT_RIDER_FETCHES, async (value) => {
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 1));
    active -= 1;
    return value * 2;
  });

  assert.equal(MAX_CONCURRENT_RIDER_FETCHES, 2);
  assert.equal(maximumActive, 2);
  assert.deepEqual(results, [2, 4, 6, 8, 10]);
});

test('fetchRider relies on browser-managed credentials and requests only ZwiftRacing API data', async () => {
  const originalFetch = global.fetch;
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    const body = String(url).endsWith('/power')
      ? { data: { curve: [{ durationSec: 15, d90: { w: 1050, wkg: 15 } }] } }
      : { data: { riderId: 123, name: 'Rider Name', weight: 70, ftp: 250 } };
    return { ok: true, status: 200, json: async () => body };
  };

  try {
    const rider = await fetchRider('123');

    assert.equal(rider.id, '123');
    assert.equal(rider.power['15s'].wkg, 15);
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.match(call.url, /^https:\/\/api\.zwiftracing\.app\/api\/v2\/riders\/123/);
      assert.equal(call.options.credentials, 'include');
      assert.equal(call.options.headers.Cookie, undefined);
    }
  } finally {
    global.fetch = originalFetch;
  }
});

test('fetchRider applies the selected custom lookback to dated power efforts', async () => {
  const originalFetch = global.fetch;
  const nowSeconds = Date.now() / 1000;
  global.fetch = async (url) => {
    const body = String(url).endsWith('/power')
      ? {
          data: {
            curve: [{ durationSec: 15, d90: { w: 1500, wkg: 20 } }],
            durationBests: {
              w15: [{ achievedAt: nowSeconds - 10 * 86400, w: 900, wkg: 12 }]
            }
          }
        }
      : { data: { riderId: 123, name: 'Rider Name', weight: 70, ftp: 250 } };
    return { ok: true, status: 200, json: async () => body };
  };

  try {
    const rider = await fetchRider('123', 25);

    assert.equal(rider.lookbackDays, 25);
    assert.deepEqual(rider.power['15s'], { watts: 900, wkg: 12 });
  } finally {
    global.fetch = originalFetch;
  }
});

test('fetchRider gives a sign-in instruction when ZwiftRacing rejects the session', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({ ok: false, status: 401 });

  try {
    await assert.rejects(fetchRider('123'), /Sign in to ZwiftRacing in this browser profile/);
  } finally {
    global.fetch = originalFetch;
  }
});
