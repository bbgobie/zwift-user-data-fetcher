/* global Blob, document, URL, setTimeout */

import {
  DEFAULT_LOOKBACK_DAYS,
  DEFAULT_SELECTED_FIELDS,
  FIELD_OPTIONS,
  MAX_LOOKBACK_DAYS,
  MAX_CONCURRENT_RIDER_FETCHES,
  MIN_LOOKBACK_DAYS,
  TEAM_COLOR_CHOICES,
  averageFieldValue,
  buildCsv,
  comparisonColor,
  ensureTeamColors,
  getFieldValue,
  groupRidersByTeam,
  homeTeamDifference,
  isValidLookbackDays,
  mapWithConcurrency,
  parseRiderId
} from './data.mjs';

const extensionApi = globalThis.browser ?? globalThis.chrome;
const DEFAULT_STATE = {
  riders: [],
  selectedFields: DEFAULT_SELECTED_FIELDS,
  teamColors: {},
  powerLookbackDays: DEFAULT_LOOKBACK_DAYS
};
const form = document.querySelector('#add-riders-form');
const riderInput = document.querySelector('#rider-input');
const teamInput = document.querySelector('#team-input');
const lookbackInput = document.querySelector('#lookback-days');
const fieldOptionsElement = document.querySelector('#field-options');
const teamColorsElement = document.querySelector('#team-colors');
const rosterElement = document.querySelector('#roster');
const fetchButton = document.querySelector('#fetch-button');
const clearRidersButton = document.querySelector('#clear-riders-button');
const csvButton = document.querySelector('#csv-button');
const pngButton = document.querySelector('#png-button');
const copyPngButton = document.querySelector('#copy-png-button');
const statusElement = document.querySelector('#status');
const canvas = document.querySelector('#graphic');
let riders = [];
let selectedFields = [...DEFAULT_SELECTED_FIELDS];
let teamColors = {};
let powerLookbackDays = DEFAULT_LOOKBACK_DAYS;

function setStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle('error', isError);
}

async function saveRiders() {
  await extensionApi.storage.local.set({ riders });
}

async function saveTeamColors() {
  try {
    await extensionApi.storage.local.set({ teamColors });
  } catch (error) {
    setStatus(`Could not save team colors: ${error.message}`, true);
  }
}

function availableData() {
  return riders.filter((rider) => rider.data);
}

function renderTeamColors() {
  const teams = [...new Set(riders.map((rider) => rider.team?.trim() || 'Unassigned'))]
    .sort((teamA, teamB) => teamA.localeCompare(teamB));
  const updatedColors = ensureTeamColors(teams, teamColors);
  const hasNewColors = Object.keys(updatedColors).length !== Object.keys(teamColors).length;
  teamColors = updatedColors;
  if (hasNewColors) void saveTeamColors();

  teamColorsElement.replaceChildren();
  for (const team of teams) {
    const option = document.createElement('div');
    option.className = 'team-color-option';
    const name = document.createElement('span');
    name.className = 'team-color-name';
    name.textContent = team;
    const swatches = document.createElement('div');
    swatches.className = 'team-color-swatches';
    swatches.setAttribute('role', 'group');
    swatches.setAttribute('aria-label', `Color choices for ${team}`);
    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.maxLength = 7;
    hexInput.value = teamColors[team];
    hexInput.setAttribute('aria-label', `Hex color for ${team}`);

    const applyColor = async (color) => {
      teamColors[team] = color;
      hexInput.value = color;
      for (const swatch of swatches.children) {
        swatch.setAttribute('aria-pressed', String(swatch.dataset.color === color));
      }
      renderGraphic();
      await saveTeamColors();
    };

    for (const color of TEAM_COLOR_CHOICES) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'team-color-swatch';
      swatch.style.backgroundColor = color;
      swatch.dataset.color = color;
      swatch.setAttribute('aria-label', `Set ${team} color to ${color}`);
      swatch.setAttribute('aria-pressed', String(teamColors[team] === color));
      swatch.addEventListener('click', () => applyColor(color));
      swatches.append(swatch);
    }

    hexInput.addEventListener('change', async () => {
      const color = hexInput.value.trim();
      if (!/^#[\da-f]{6}$/i.test(color)) {
        setStatus('Enter a hex color in #RRGGBB format.', true);
        hexInput.value = teamColors[team];
        return;
      }
      await applyColor(color.toLowerCase());
    });
    option.append(name, swatches, hexInput);
    teamColorsElement.append(option);
  }
}

function renderFieldOptions() {
  fieldOptionsElement.replaceChildren();
  const groups = [
    { label: 'Profile', fields: FIELD_OPTIONS.filter((field) => field.type === 'profile') },
    { label: 'W/kg', fields: FIELD_OPTIONS.filter((field) => field.metric === 'wkg') },
    { label: 'Watts', fields: FIELD_OPTIONS.filter((field) => field.metric === 'watts') }
  ];

  for (const group of groups) {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = group.label;
    fieldset.append(legend);

    for (const field of group.fields) {
      const label = document.createElement('label');
      label.className = 'field-checkbox';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.value = field.id;
      checkbox.checked = selectedFields.includes(field.id);
      checkbox.addEventListener('change', async () => {
        selectedFields = checkbox.checked
          ? [...selectedFields, field.id]
          : selectedFields.filter((id) => id !== field.id);
        try {
          await extensionApi.storage.local.set({ selectedFields });
        } catch (error) {
          setStatus(`Could not save field selection: ${error.message}`, true);
        }
        renderGraphic();
      });
      label.append(checkbox, document.createTextNode(field.label));
      fieldset.append(label);
    }

    fieldOptionsElement.append(fieldset);
  }
}

function render() {
  rosterElement.replaceChildren();
  for (const rider of riders) {
    const item = document.createElement('li');
    item.className = 'rider-row';

    const summary = document.createElement('div');
    summary.className = 'rider-summary';
    const name = document.createElement('div');
    name.className = 'rider-name';
    name.textContent = rider.data?.name || `Rider ${rider.id}`;
    const detail = document.createElement('div');
    detail.className = 'rider-detail';
    detail.textContent = rider.data
      ? `ID ${rider.id} · ${rider.data.lookbackDays ?? DEFAULT_LOOKBACK_DAYS}-day power data loaded`
      : `ID ${rider.id} · ${rider.error ? 'fetch failed' : 'not loaded'}`;
    summary.append(name, detail);

    const team = document.createElement('input');
    team.type = 'text';
    team.maxLength = 40;
    team.value = rider.team || '';
    team.placeholder = 'Team';
    team.setAttribute('aria-label', `Team for rider ${rider.id}`);
    team.addEventListener('change', async () => {
      rider.team = team.value.trim();
      await saveRiders();
      renderTeamColors();
      renderGraphic();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove rider ${rider.id}`);
    remove.addEventListener('click', async () => {
      riders = riders.filter((entry) => entry.id !== rider.id);
      await saveRiders();
      render();
    });

    item.append(summary, team, remove);
    if (rider.error) {
      const error = document.createElement('div');
      error.className = 'rider-error';
      error.textContent = rider.error;
      item.append(error);
    }
    rosterElement.append(item);
  }

  fetchButton.disabled = riders.length === 0;
  clearRidersButton.disabled = riders.length === 0;
  const hasData = availableData().length > 0;
  csvButton.disabled = !hasData;
  pngButton.disabled = !hasData;
  copyPngButton.disabled = !hasData;
  renderTeamColors();
  renderGraphic();
}

function parseInputList(value) {
  return String(value || '').split(/[\s,;]+/).filter(Boolean);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = parseInputList(riderInput.value);
  const team = teamInput.value.trim();
  const invalid = [];
  let added = 0;

  for (const value of values) {
    const id = parseRiderId(value);
    if (!id) {
      invalid.push(value);
      continue;
    }
    if (riders.some((rider) => rider.id === id)) continue;
    riders.push({ id, team, data: null, error: null });
    added += 1;
  }

  await saveRiders();
  render();
  riderInput.value = '';
  if (invalid.length) {
    setStatus(`Added ${added}. Could not read these as ZwiftRacing rider IDs or profile URLs: ${invalid.join(', ')}`, true);
  } else if (added) {
    setStatus(`Added ${added} rider${added === 1 ? '' : 's'} to the field.`);
  } else {
    setStatus('All entered riders are already in the field.');
  }
});

clearRidersButton.addEventListener('click', async () => {
  if (riders.length === 0) return;
  const confirmed = globalThis.confirm(
    `Clear all ${riders.length} riders and their fetched data? Your field settings and team colors will be kept.`
  );
  if (!confirmed) return;

  clearRidersButton.disabled = true;
  try {
    await extensionApi.storage.local.set({ riders: [] });
    riders = [];
    render();
    setStatus('All riders cleared. Your field settings and team colors were kept.');
  } catch (error) {
    clearRidersButton.disabled = false;
    setStatus(`Could not clear riders: ${error.message}`, true);
  }
});

lookbackInput.addEventListener('change', async () => {
  const days = Number(lookbackInput.value);
  if (!isValidLookbackDays(days)) {
    lookbackInput.value = String(powerLookbackDays);
    setStatus(
      `Enter a whole number from ${MIN_LOOKBACK_DAYS} to ${MAX_LOOKBACK_DAYS} days.`,
      true
    );
    return;
  }

  try {
    await extensionApi.storage.local.set({ powerLookbackDays: days });
    powerLookbackDays = days;
    renderGraphic();
    setStatus(`Power lookback set to ${days} days. Fetch power data again to apply it.`);
  } catch (error) {
    lookbackInput.value = String(powerLookbackDays);
    setStatus(`Could not save power lookback: ${error.message}`, true);
  }
});

fetchButton.addEventListener('click', async () => {
  fetchButton.disabled = true;
  clearRidersButton.disabled = true;
  setStatus(`Fetching ${powerLookbackDays}-day power data from ZwiftRacing…`);
  let loaded = 0;

  riders = await mapWithConcurrency(riders, MAX_CONCURRENT_RIDER_FETCHES, async (rider) => {
    try {
      const result = await extensionApi.runtime.sendMessage({
        type: 'fetch-rider',
        riderId: rider.id,
        lookbackDays: powerLookbackDays
      });
      if (!result?.ok) throw new Error(result?.error || 'Could not load rider data.');
      loaded += 1;
      return { ...rider, data: result.data, error: null };
    } catch (error) {
      return { ...rider, data: null, error: error.message || 'Could not load rider data.' };
    }
  });

  await saveRiders();
  render();
  const failed = riders.length - loaded;
  setStatus(
    failed
      ? `Loaded ${loaded} of ${riders.length}. See the affected rider rows for errors.`
      : `Loaded power data for ${loaded} rider${loaded === 1 ? '' : 's'}.`
  , failed > 0);
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

csvButton.addEventListener('click', () => {
  const csv = buildCsv(riders, selectedFields);
  downloadBlob(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }), 'zwift-racing-power-field.csv');
});

function createPngBlob() {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not create the PNG graphic.'));
      }
    }, 'image/png');
  });
}

pngButton.addEventListener('click', async () => {
  try {
    downloadBlob(await createPngBlob(), 'zwift-racing-power-field.png');
  } catch (error) {
    setStatus(error.message || 'Could not create the PNG graphic.', true);
  }
});

copyPngButton.addEventListener('click', async () => {
  const clipboard = globalThis.navigator?.clipboard;
  const ClipboardItemConstructor = globalThis.ClipboardItem;
  if (!clipboard?.write || typeof ClipboardItemConstructor !== 'function') {
    setStatus('This browser cannot copy PNG images to the clipboard. Download the PNG instead.', true);
    return;
  }

  copyPngButton.disabled = true;
  try {
    const blob = await createPngBlob();
    await clipboard.write([new ClipboardItemConstructor({ [blob.type]: blob })]);
    setStatus('PNG copied to the clipboard. Paste it where you want to share it.');
  } catch (error) {
    setStatus(`Could not copy PNG to the clipboard: ${error.message || 'clipboard access was denied.'}`, true);
  } finally {
    copyPngButton.disabled = availableData().length === 0;
  }
});

function renderGraphic() {
  const context = canvas.getContext('2d');
  if (!context) {
    setStatus('This browser could not create the power graphic.', true);
    return;
  }

  const teams = groupRidersByTeam(availableData());
  const fields = FIELD_OPTIONS.filter(({ id }) => selectedFields.includes(id));
  const left = 24;
  const top = 96;
  const headerHeight = 42;
  const rowHeight = 42;
  const teamGap = 15;
  const averageGap = 2;
  const nameWidth = 220;
  const fieldWidth = 100;
  const width = left * 2 + nameWidth + fields.length * fieldWidth;
  const teamDifferenceRowCount = teams.length === 2 ? 2 : 0;
  const rowCount = teams.reduce((count, group) => count + group.riders.length + 2, 0) +
    teamDifferenceRowCount;
  const height = top + headerHeight + Math.max(rowCount, 1) * rowHeight +
    Math.max(teams.length - 1, 0) * teamGap + teams.length * averageGap + 24;
  canvas.width = width;
  canvas.height = height;
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  context.fillStyle = '#162b43';
  context.fillRect(0, 0, width, 76);
  context.fillStyle = '#ffffff';
  context.font = 'bold 26px system-ui, sans-serif';
  context.fillText('Zwift Racing Power Field', left, 34);
  context.font = '14px system-ui, sans-serif';
  context.fillStyle = '#d7e3ef';
  const riderCount = teams.reduce((count, group) => count + group.riders.length, 0);
  const lookbackDays = [...new Set(availableData()
    .map(({ data }) => data.lookbackDays ?? DEFAULT_LOOKBACK_DAYS))];
  const powerPeriod = lookbackDays.length === 0
    ? powerLookbackDays
    : lookbackDays.length === 1
      ? lookbackDays[0]
      : null;
  const powerPeriodLabel = powerPeriod === null ? 'mixed lookback power' : `${powerPeriod}-day power`;
  context.fillText(`${riderCount} rider${riderCount === 1 ? '' : 's'} · ${powerPeriodLabel}`, left, 58);

  const columns = [
    { label: 'Rider', width: nameWidth },
    ...fields.map((field) => ({ label: field.label, width: fieldWidth }))
  ];
  let x = left;
  context.font = 'bold 13px system-ui, sans-serif';
  for (const column of columns) {
    context.fillStyle = '#e8edf3';
    context.fillRect(x, top, column.width, headerHeight);
    context.fillStyle = '#283b50';
    context.textAlign = column.label === 'Rider' ? 'left' : 'center';
    context.fillText(column.label, x + (context.textAlign === 'left' ? 8 : column.width / 2), top + 18);
    x += column.width;
  }

  if (teams.length === 0) {
    context.fillStyle = '#657384';
    context.font = '15px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('Fetch rider data to create the comparison graphic.', left, top + headerHeight + 28);
    return;
  }

  const fieldBounds = fields.map((field) => {
    const values = teams.flatMap((group) => group.riders
      .map((rider) => getFieldValue(rider.data, field))
      .filter(Number.isFinite));
    return values.length
      ? { min: Math.min(...values), max: Math.max(...values) }
      : { min: 0, max: 0 };
  });
  const teamAverageBounds = fields.map((field) => {
    const values = teams
      .map((group) => averageFieldValue(group.riders, field))
      .filter(Number.isFinite);
    return values.length
      ? { min: Math.min(...values), max: Math.max(...values) }
      : { min: 0, max: 0 };
  });
  context.font = '13px system-ui, sans-serif';
  context.textAlign = 'left';
  let y = top + headerHeight;

  for (const [groupIndex, group] of teams.entries()) {
    if (groupIndex > 0) y += teamGap;
    const teamColor = teamColors[group.team];
    const channels = teamColor.slice(1).match(/.{2}/g).map((channel) => Number.parseInt(channel, 16));
    const brightness = (channels[0] * 299 + channels[1] * 587 + channels[2] * 114) / 1000;
    context.fillStyle = teamColor;
    context.fillRect(left, y, width - left * 2, rowHeight);
    context.fillStyle = brightness > 145 ? '#17212b' : '#ffffff';
    context.font = 'bold 14px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText(group.team, left + 9, y + 26);
    context.font = '13px system-ui, sans-serif';
    y += rowHeight;

    group.riders.forEach((rider, rowIndex) => {
      x = left;
      context.fillStyle = rowIndex % 2 ? '#f8fafc' : '#ffffff';
      context.fillRect(x, y, nameWidth, rowHeight);
      context.fillStyle = '#1c2a38';
      context.textAlign = 'left';
      context.fillText(rider.data.name, x + 9, y + 26, nameWidth - 14);
      x += nameWidth;
      fields.forEach((field, fieldIndex) => {
        const value = getFieldValue(rider.data, field);
        const bounds = fieldBounds[fieldIndex];
        context.fillStyle = comparisonColor(value, bounds.min, bounds.max, field.id === 'weightKg');
        context.fillRect(x, y, fieldWidth, rowHeight);
        context.fillStyle = '#1c2a38';
        context.textAlign = 'center';
        const formatted = value === null
          ? '—'
          : field.metric === 'wkg'
            ? value.toFixed(2)
            : field.id === 'weightKg'
              ? value.toFixed(1).replace(/\.0$/, '')
              : Math.round(value).toString();
        context.fillText(formatted, x + fieldWidth / 2, y + 26, fieldWidth - 4);
        x += fieldWidth;
      });
      context.strokeStyle = '#d8e0e8';
      context.beginPath();
      context.moveTo(left, y + rowHeight);
      context.lineTo(width - left, y + rowHeight);
      context.stroke();
      y += rowHeight;
    });

    y += averageGap;
    x = left;
    context.fillStyle = '#dcefe3';
    context.fillRect(x, y, nameWidth, rowHeight);
    context.fillStyle = '#1c2a38';
    context.font = 'bold 13px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('Average', x + 9, y + 26, nameWidth - 14);
    x += nameWidth;
    fields.forEach((field, fieldIndex) => {
      const value = averageFieldValue(group.riders, field);
      const bounds = teamAverageBounds[fieldIndex];
      context.fillStyle = comparisonColor(value, bounds.min, bounds.max, field.id === 'weightKg');
      context.fillRect(x, y, fieldWidth, rowHeight);
      context.fillStyle = '#1c2a38';
      context.textAlign = 'center';
      const formatted = value === null
        ? '—'
        : field.metric === 'wkg'
          ? value.toFixed(2)
          : value.toFixed(1);
      context.fillText(formatted, x + fieldWidth / 2, y + 26, fieldWidth - 4);
      x += fieldWidth;
    });
    context.strokeStyle = '#000000';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(left, y - 0.5);
    context.lineTo(width - left, y - 0.5);
    context.stroke();
    y += rowHeight;
  }

  if (teams.length === 2) {
    y += rowHeight;
    context.strokeStyle = '#7b8794';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(width - left, y);
    context.stroke();
    context.lineWidth = 1;

    x = left;
    context.fillStyle = '#e8edf3';
    context.fillRect(x, y, nameWidth, rowHeight);
    context.fillStyle = '#1c2a38';
    context.font = 'bold 13px system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText('Home vs away (+ better, - worse)', x + 9, y + 26, nameWidth - 14);
    x += nameWidth;
    fields.forEach((field) => {
      const difference = homeTeamDifference(teams, field);
      context.fillStyle = '#e8edf3';
      context.fillRect(x, y, fieldWidth, rowHeight);
      context.fillStyle = '#1c2a38';
      context.font = 'bold 13px system-ui, sans-serif';
      context.textAlign = 'center';
      context.fillText(
        difference === null ? '—' : `${difference > 0 ? '+' : ''}${difference.toFixed(1)}%`,
        x + fieldWidth / 2,
        y + 26,
        fieldWidth - 4
      );
      x += fieldWidth;
    });
  }
}

async function initialize() {
  try {
    const stored = await extensionApi.storage.local.get(DEFAULT_STATE);
    riders = Array.isArray(stored.riders) ? stored.riders : [];
    powerLookbackDays = isValidLookbackDays(stored.powerLookbackDays)
      ? stored.powerLookbackDays
      : DEFAULT_LOOKBACK_DAYS;
    lookbackInput.value = String(powerLookbackDays);
    teamColors = stored.teamColors && typeof stored.teamColors === 'object' && !Array.isArray(stored.teamColors)
      ? Object.fromEntries(Object.entries(stored.teamColors)
        .filter(([, color]) => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)))
      : {};
    const validFieldIds = new Set(FIELD_OPTIONS.map(({ id }) => id));
    selectedFields = Array.isArray(stored.selectedFields)
      ? [...new Set(stored.selectedFields.filter((id) => validFieldIds.has(id)))]
      : [...DEFAULT_SELECTED_FIELDS];
    renderFieldOptions();
    render();
  } catch (error) {
    setStatus(`Could not load the saved race field: ${error.message}`, true);
  }
}

initialize();
