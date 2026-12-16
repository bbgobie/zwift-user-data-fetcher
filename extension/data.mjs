/* global fetch */

export const POWER_DURATIONS = [
  { seconds: 15, label: '15s' },
  { seconds: 30, label: '30s' },
  { seconds: 60, label: '1min' },
  { seconds: 120, label: '2min' },
  { seconds: 300, label: '5min' },
  { seconds: 1200, label: '20min' }
];

export const DEFAULT_LOOKBACK_DAYS = 90;
export const MIN_LOOKBACK_DAYS = 1;
export const MAX_LOOKBACK_DAYS = 365;

export const FIELD_OPTIONS = [
  { id: 'weightKg', label: 'Weight (kg)', type: 'profile' },
  { id: 'ftp', label: 'FTP (W)', type: 'profile' },
  ...POWER_DURATIONS.map(({ label }) => ({
    id: `wkg_${label}`,
    label: `${label.replace('min', ' min')} W/kg`,
    type: 'power',
    duration: label,
    metric: 'wkg'
  })),
  ...POWER_DURATIONS.map(({ label }) => ({
    id: `watts_${label}`,
    label: `${label.replace('min', ' min')} Watts`,
    type: 'power',
    duration: label,
    metric: 'watts'
  }))
];

export const DEFAULT_SELECTED_FIELDS = FIELD_OPTIONS.map(({ id }) => id);
export const MAX_CONCURRENT_RIDER_FETCHES = 2;

export function isValidLookbackDays(value) {
  return Number.isInteger(value) && value >= MIN_LOOKBACK_DAYS && value <= MAX_LOOKBACK_DAYS;
}

const TEAM_COLOR_PALETTE = [
  '#e68744',
  '#47351f',
  '#23866a',
  '#b46422',
  '#b33d55',
  '#506b29'
];

export const TEAM_COLOR_CHOICES = [
  ...TEAM_COLOR_PALETTE,
  '#d93025',
  '#f9ab00',
  '#188038',
  '#1a73e8',
  '#a142f4',
  '#5f6368'
];

const POWER_BASE_URL = 'https://api.zwiftracing.app/api/v2/riders';

export function parseRiderId(input) {
  const value = String(input || '').trim();
  if (/^\d+$/.test(value)) return value;

  const match = value.match(/^https?:\/\/(?:www\.)?zwiftracing\.app\/riders\/(\d+)(?:[/?#]|$)/i);
  return match ? match[1] : null;
}

function coerceNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function unwrap(payload) {
  return payload && typeof payload === 'object' && payload.data ? payload.data : payload;
}

export function parseRiderOverview(payload, riderId) {
  const data = unwrap(payload);
  if (!data || typeof data !== 'object') {
    throw new Error(`ZwiftRacing returned no rider profile for ${riderId}.`);
  }

  const rider = data.rider || data;
  const latestRace = rider.latest?.[0]?.race;
  return {
    id: String(riderId),
    name: String(rider.name || rider.fullName || rider.displayName || rider.username || `Rider ${riderId}`)
      .replace(/\s+\([^)]*\)$/, ''),
    weightKg: coerceNumber(rider.weight ?? latestRace?.weight),
    ftp: coerceNumber(rider.ftp ?? rider.thresholdPower ?? data.ftp ?? data.thresholdPower)
  };
}

export function parsePowerProfile(
  payload,
  weightKg,
  lookbackDays = DEFAULT_LOOKBACK_DAYS,
  nowSeconds = Date.now() / 1000
) {
  if (!isValidLookbackDays(lookbackDays)) {
    throw new RangeError(`Power lookback must be a whole number from ${MIN_LOOKBACK_DAYS} to ${MAX_LOOKBACK_DAYS} days.`);
  }

  const data = unwrap(payload);
  const curve = Array.isArray(data?.curve)
    ? data.curve
    : Array.isArray(data?.power?.curve)
      ? data.power.curve
      : [];
  const durationBests = data?.durationBests ?? data?.power?.durationBests;
  const hasDatedEfforts = durationBests &&
    typeof durationBests === 'object' &&
    POWER_DURATIONS.some(({ seconds }) => Array.isArray(durationBests[`w${seconds}`]));

  if (lookbackDays !== DEFAULT_LOOKBACK_DAYS && !hasDatedEfforts) {
    throw new Error('ZwiftRacing did not return dated power efforts for a custom lookback. Try 90 days or sign in again.');
  }

  const profile = {};
  const cutoff = nowSeconds - lookbackDays * 86400;

  for (const { seconds, label } of POWER_DURATIONS) {
    if (lookbackDays === DEFAULT_LOOKBACK_DAYS) {
      const point = curve.find((entry) => Number(entry?.durationSec ?? entry?.seconds) === seconds);
      const watts = coerceNumber(point?.d90?.w ?? point?.live?.w ?? point?.watts ?? point?.value);
      const rawWkg = coerceNumber(point?.d90?.wkg ?? point?.live?.wkg ?? point?.wkg);
      profile[label] = {
        watts,
        wkg: rawWkg === null && watts !== null && weightKg
          ? Number((watts / weightKg).toFixed(2))
          : rawWkg === null
            ? null
            : Number(rawWkg.toFixed(2))
      };
      continue;
    }

    const durationEfforts = Array.isArray(durationBests[`w${seconds}`])
      ? durationBests[`w${seconds}`]
      : [];
    let watts = null;
    let wkg = null;
    for (const effort of durationEfforts) {
      const achievedAt = coerceNumber(effort?.achievedAt);
      if (achievedAt === null || achievedAt < cutoff || achievedAt > nowSeconds) continue;

      const effortWatts = coerceNumber(effort?.w);
      const effortWkg = coerceNumber(effort?.wkg) ??
        (effortWatts !== null && Number.isFinite(weightKg) && weightKg > 0
          ? effortWatts / weightKg
          : null);
      if (effortWatts !== null && (watts === null || effortWatts > watts)) watts = effortWatts;
      if (effortWkg !== null && (wkg === null || effortWkg > wkg)) wkg = effortWkg;
    }

    profile[label] = {
      watts,
      wkg: wkg === null ? null : Number(wkg.toFixed(2))
    };
  }

  if (lookbackDays === DEFAULT_LOOKBACK_DAYS &&
      Object.values(profile).every((point) => point.watts === null && point.wkg === null)) {
    throw new Error('ZwiftRacing did not return a power curve for this rider.');
  }

  return profile;
}

export function getFieldValue(data, field) {
  if (field.type === 'profile') return coerceNumber(data?.[field.id]);
  return coerceNumber(data?.power?.[field.duration]?.[field.metric]);
}

export function groupRidersByTeam(riders) {
  const teams = new Map();
  for (const rider of riders.filter((entry) => entry.data)) {
    const team = rider.team?.trim() || 'Unassigned';
    if (!teams.has(team)) teams.set(team, []);
    teams.get(team).push(rider);
  }

  return [...teams.entries()]
    .map(([team, teamRiders]) => ({
      team,
      riders: teamRiders.sort((a, b) => a.data.name.localeCompare(b.data.name))
    }));
}

export function ensureTeamColors(teamNames, currentColors = {}) {
  const colors = new Map(Object.entries(currentColors));
  let nextColor = [...colors.keys()].filter((team) => team !== 'Unassigned').length;

  for (const team of teamNames) {
    if (colors.has(team)) continue;
    colors.set(team, team === 'Unassigned'
      ? '#687786'
      : TEAM_COLOR_PALETTE[nextColor++ % TEAM_COLOR_PALETTE.length]);
  }

  return Object.fromEntries(colors);
}

export async function mapWithConcurrency(items, concurrency, mapper) {
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError('Concurrency must be a positive integer.');
  }

  const results = new Array(items.length);
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await mapper(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export function averageFieldValue(riders, field) {
  const values = riders
    .map((rider) => getFieldValue(rider.data, field))
    .filter(Number.isFinite);
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

export function homeTeamDifference(teams, field) {
  if (teams.length !== 2) return null;

  const homeAverage = averageFieldValue(teams[0].riders, field);
  const awayAverage = averageFieldValue(teams[1].riders, field);
  if (!Number.isFinite(homeAverage) || !Number.isFinite(awayAverage) || awayAverage === 0) return null;

  const difference = field.id === 'weightKg'
    ? awayAverage - homeAverage
    : homeAverage - awayAverage;
  return (difference / Math.abs(awayAverage)) * 100;
}

export function comparisonColor(value, min, max, lowerIsBetter = false) {
  if (!Number.isFinite(value)) return '#eef1f4';

  let ratio = max === min ? 0.5 : Math.max(0, Math.min(1, (value - min) / (max - min)));
  if (lowerIsBetter) ratio = 1 - ratio;

  const stops = [
    { at: 0, rgb: [234, 67, 53] },
    { at: 0.25, rgb: [245, 126, 23] },
    { at: 0.5, rgb: [251, 188, 4] },
    { at: 0.75, rgb: [155, 187, 47] },
    { at: 1, rgb: [52, 168, 83] }
  ];
  let index = 1;
  while (ratio > stops[index].at) index += 1;

  const left = stops[index - 1];
  const right = stops[index];
  const local = (ratio - left.at) / (right.at - left.at);
  const rgb = left.rgb.map((component, componentIndex) =>
    Math.round(component + (right.rgb[componentIndex] - component) * local));
  return `rgb(${rgb.join(',')})`;
}

async function fetchJson(url, riderId) {
  let response;
  try {
    response = await fetch(url, {
      credentials: 'include',
      headers: { Accept: 'application/json' },
      cache: 'no-store'
    });
  } catch {
    throw new Error(`Could not connect to ZwiftRacing for rider ${riderId}. Check your connection and sign-in.`);
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error(`ZwiftRacing denied access for rider ${riderId}. Sign in to ZwiftRacing in this browser profile, then try again.`);
  }
  if (!response.ok) {
    throw new Error(`ZwiftRacing returned HTTP ${response.status} for rider ${riderId}.`);
  }

  try {
    return await response.json();
  } catch {
    throw new Error(`ZwiftRacing returned an unexpected response for rider ${riderId}. Check your sign-in and try again.`);
  }
}

export async function fetchRider(riderId, lookbackDays = DEFAULT_LOOKBACK_DAYS) {
  const id = parseRiderId(riderId);
  if (!id) throw new Error('Enter a ZwiftRacing rider ID or rider profile URL.');
  if (!isValidLookbackDays(lookbackDays)) {
    throw new RangeError(`Power lookback must be a whole number from ${MIN_LOOKBACK_DAYS} to ${MAX_LOOKBACK_DAYS} days.`);
  }

  const baseUrl = `${POWER_BASE_URL}/${encodeURIComponent(id)}`;
  const [overviewPayload, powerPayload] = await Promise.all([
    fetchJson(baseUrl, id),
    fetchJson(`${baseUrl}/power`, id)
  ]);
  const overview = parseRiderOverview(overviewPayload, id);

  return {
    ...overview,
    ftp: overview.ftp ?? coerceNumber(unwrap(powerPayload)?.ftp ?? unwrap(powerPayload)?.thresholdPower),
    power: parsePowerProfile(powerPayload, overview.weightKg, lookbackDays),
    lookbackDays
  };
}

function csvCell(value, untrustedText = false) {
  let text = value === null || value === undefined ? '' : String(value);
  if (untrustedText && /^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function buildCsv(riders, selectedFields = DEFAULT_SELECTED_FIELDS) {
  const selected = new Set(selectedFields);
  const fields = FIELD_OPTIONS.filter(({ id }) => selected.has(id));
  const teams = groupRidersByTeam(riders);
  const headers = [
    'Team',
    'Rider',
    'Zwift Rider ID',
    ...fields.map(({ label }) => label)
  ];
  const formatValue = (value, field, average = false) => {
    if (value === null) return '';
    const precision = field.metric === 'wkg' ? 2 : field.id === 'weightKg' || average ? 1 : 0;
    return value.toFixed(precision);
  };
  const rows = [];

  for (const group of teams) {
    for (const rider of group.riders) {
      rows.push([
        csvCell(group.team, true),
        csvCell(rider.data.name, true),
        csvCell(rider.data.id),
        ...fields.map((field) => csvCell(formatValue(getFieldValue(rider.data, field), field)))
      ]);
    }

    rows.push([
      csvCell(group.team, true),
      csvCell('Average'),
      csvCell(''),
      ...fields.map((field) => csvCell(formatValue(averageFieldValue(group.riders, field), field, true)))
    ]);
  }

  if (teams.length === 2) {
    rows.push(headers.map(() => csvCell('')));
    rows.push([
      csvCell(teams[0].team, true),
      csvCell(`Home vs ${teams[1].team} (+ better, - worse)`, true),
      csvCell(''),
      ...fields.map((field) => {
        const difference = homeTeamDifference(teams, field);
        const value = difference === null
          ? ''
          : `${difference > 0 ? '+' : ''}${difference.toFixed(1)}%`;
        return csvCell(value);
      })
    ]);
  }

  return [headers, ...rows].map((row) => row.join(',')).join('\r\n');
}
