//****************************************************************************//
//                                                                            //
// Log filter: "Suodata sekvenssejä" under the ID field                       //
// (views/partials/searchBand.hbs, styles/searchBand.css)                     //
//                                                                            //
//****************************************************************************//
//
// The link button opens a panel of radio groups. The choices limit Sekvenssi
// (the select and its arrows) to the logs in all of them. The groups depend on
// the type of the logs shown.
//
// Match logs:
// 1. The match group:
//   noMatch   no matching Melinda record (matchResult is empty)
//   incoming  Yhdistäessä pohjana: Sisääntuleva    (preference.value 'A')
//   noMerge   Yhdistäessä pohjana: Ei yhdistetä    (no preference value)
//   melinda   Yhdistäessä pohjana: Melinda-tietue  (any other value: 'B', or true
//             when "both records passed all tests, but no winner was found" and
//             the merge is based on the Melinda record)
// The record info (searchLog.mjs) shows Yhdistäessä pohjana with the same rule.
// A log with several match results is in every group one of them is in.
//
// 2. Useita osumia: more than one matching Melinda record, that is several
// match results or a matcher report with more than one match ("2/2 osumaa").
//
// Merge logs:
// Suositaan: Kaikki, Sisääntuleva tietue (preference.recordName 'incomingRecord')
// or Melinda-tietue (preference.recordName 'databaseRecord').
//
// Each count in the panel tells how many logs the choice would show with the
// other choice kept; a choice with none is disabled, so the list is never
// empty. The chosen filters show as filter tags with a clear button.
//
// setMatchFilterLogs(logsBySequence) is called with the logs of every search
// (and of an opened file): it reads the logs and clears the filters. The
// button is disabled while no logs are shown (or the logs are of both types).
//
// The log functions have no DOM access and no imports, so the tests can
// import this module.

export const matchGroups = [
  {key: 'noMatch', label: 'Ei vastaavaa Melinda-tietuetta', tag: 'Ei vastaavaa Melinda-tietuetta'},
  {key: 'incoming', label: 'Yhdistäessä pohjana: Sisääntuleva', tag: 'Pohjana: Sisääntuleva'},
  {key: 'noMerge', label: 'Yhdistäessä pohjana: Ei yhdistetä', tag: 'Ei yhdistetä'},
  {key: 'melinda', label: 'Yhdistäessä pohjana: Melinda-tietue', tag: 'Pohjana: Melinda-tietue'}
];

const multipleTag = 'Useita osumia';

export const mergeGroups = [
  {key: 'incoming', label: 'Sisääntuleva tietue', tag: 'Suositaan: Sisääntuleva tietue'},
  {key: 'melinda', label: 'Melinda-tietue', tag: 'Suositaan: Melinda-tietue'}
];

// The preferred record of one merge log: 'incoming', 'melinda' or '' (unknown)
export function mergeLogPreferred(log) {
  const recordName = log?.preference?.recordName;
  return recordName === 'incomingRecord' ? 'incoming' : recordName === 'databaseRecord' ? 'melinda' : '';
}

// What the filters read from one merge log
export function mergeLogInfo(log) {
  return {preferred: mergeLogPreferred(log)};
}

// The groups of one match log, as a Set of group keys
export function matchLogGroups(log) {
  const results = log?.matchResult;

  if (!Array.isArray(results)) {
    return new Set();
  }

  if (results.length === 0) {
    return new Set(['noMatch']);
  }

  return new Set(results.map(matchResultBase));
}

// The record a merge of one match result would be based on: 'incoming', 'melinda' or 'noMerge'
export function matchResultBase(result) {
  const value = result?.preference?.value;

  if (value === undefined) {
    return 'noMerge';
  }

  return value === 'A' ? 'incoming' : 'melinda';
}

// True when the log has more than one matching Melinda record
export function hasMultipleMatches(log) {
  const results = Array.isArray(log?.matchResult) ? log.matchResult : [];
  const reports = [
    ...log?.matcherReports ?? [],
    ...results.flatMap(result => result?.matcherReports ?? [])
  ];

  return results.length > 1 || reports.some(report => report?.matchAmount > 1);
}

// What the filters read from one log
export function matchLogInfo(log) {
  return {groups: matchLogGroups(log), multiple: hasMultipleMatches(log)};
}

// The sequences that pass the filters {group, multiple, preferred}, in the given order; '' and false keep all
export function filterSequences(sequences, infoBySequence, {group = '', multiple = false, preferred = ''} = {}) {
  return sequences.filter(sequence => {
    const info = infoBySequence[sequence];
    return (!group || info?.groups?.has(group)) && (!multiple || info?.multiple === true) && (!preferred || info?.preferred === preferred);
  });
}

// The number of the given sequences in each group, and with several matches
export function countMatchLogs(sequences, infoBySequence) {
  const counts = Object.fromEntries(matchGroups.map(group => [group.key, 0]));
  counts.multiple = 0;

  sequences.forEach(sequence => {
    const info = infoBySequence[sequence];
    info?.groups?.forEach(key => counts[key]++);
    counts.multiple += info?.multiple ? 1 : 0;
  });

  return counts;
}

// The number of the given merge log sequences with each preferred record
export function countMergeLogs(sequences, infoBySequence) {
  const counts = Object.fromEntries(mergeGroups.map(group => [group.key, 0]));
  sequences.forEach(sequence => {
    const {preferred} = infoBySequence[sequence] ?? {};
    if (preferred) {
      counts[preferred]++;
    }
  });
  return counts;
}


//-----------------------------------------------------------------------------
// The filter in the search band
//-----------------------------------------------------------------------------

const logInfo = {MATCH_LOG: matchLogInfo, MERGE_LOG: mergeLogInfo};

// The filter of each radio group, by the radio name
const radioFilters = {
  matchFilterGroup: value => ({group: value}),
  matchFilterMultiple: value => ({multiple: value === 'multiple'}),
  mergeFilterPreferred: value => ({preferred: value})
};

const state = {
  logType: '',
  sequences: [],
  infoBySequence: {},
  group: '',
  multiple: false,
  preferred: ''
};

export function setMatchFilterLogs(logsBySequence = {}) {
  const logs = Object.values(logsBySequence);
  const logType = Object.keys(logInfo).find(type => logs.length > 0 && logs.every(log => log?.logItemType === type)) ?? '';

  state.logType = logType;
  state.sequences = logType ? Object.keys(logsBySequence) : [];
  state.infoBySequence = logType
    ? Object.fromEntries(Object.entries(logsBySequence).map(([sequence, log]) => [sequence, logInfo[logType](log)]))
    : {};
  state.group = '';
  state.multiple = false;
  state.preferred = '';

  closePanel(false);
  updateFilterView();
}

function setFilters(filters) {
  Object.assign(state, filters);

  const select = document.getElementById('sequence');
  const shown = select.value;
  const sequences = filterSequences(state.sequences, state.infoBySequence, state);

  select.replaceChildren(...sequences.map(sequence => new Option(sequence, sequence)));
  select.value = sequences.includes(shown) ? shown : sequences[0];
  // Loads the chosen sequence and updates the arrows
  select.dispatchEvent(new Event('change'));

  updateFilterView();
}

function updateFilterView() {
  const button = document.getElementById('matchFilterButton');

  if (!button) {
    return;
  }

  const enabled = state.sequences.length > 0;
  const chosenGroup = matchGroups.find(group => group.key === state.group);
  const chosenPreferred = mergeGroups.find(group => group.key === state.preferred);
  const filtered = Boolean(chosenGroup) || state.multiple || Boolean(chosenPreferred);
  const shownCount = filterSequences(state.sequences, state.infoBySequence, state).length;

  // The counts of one radio group keep the choice of the other
  const groupCounts = countMatchLogs(filterSequences(state.sequences, state.infoBySequence, {multiple: state.multiple}), state.infoBySequence);
  const inGroup = filterSequences(state.sequences, state.infoBySequence, {group: state.group});
  const counts = {
    ...groupCounts,
    all: filterSequences(state.sequences, state.infoBySequence, {multiple: state.multiple}).length,
    multipleAll: inGroup.length,
    multiple: countMatchLogs(inGroup, state.infoBySequence).multiple
  };
  const preferredCounts = countMergeLogs(state.sequences, state.infoBySequence);
  counts.preferredAll = state.sequences.length;
  counts.preferredIncoming = preferredCounts.incoming;
  counts.preferredMelinda = preferredCounts.melinda;

  // The radio groups of the type of the logs shown
  document.querySelectorAll('#matchFilterPanel fieldset[data-log-type]').forEach(fieldset => {
    fieldset.hidden = fieldset.dataset.logType !== state.logType;
  });

  button.disabled = !enabled;
  button.querySelector('.icon-link-text').textContent = filtered ? 'Suodatettu' : 'Suodata sekvenssejä';

  updateTags([
    chosenGroup && {text: chosenGroup.tag, clear: {group: ''}},
    state.multiple && {text: multipleTag, clear: {multiple: false}},
    chosenPreferred && {text: chosenPreferred.tag, clear: {preferred: ''}}
  ].filter(Boolean));

  document.getElementById('matchFilterSummary').textContent = enabled && filtered
    ? `Näytetään ${shownCount} / ${state.sequences.length} sekvenssiä`
    : '';

  document.querySelectorAll('#matchFilterPanel input[type="radio"]').forEach(radio => {
    const chosen = {matchFilterGroup: state.group, matchFilterMultiple: state.multiple ? 'multiple' : '', mergeFilterPreferred: state.preferred};
    radio.checked = radio.value === chosen[radio.name];
    const count = counts[radio.dataset.count];
    radio.disabled = !radio.checked && count === 0;
    // commons: a disabled radio has disabled="true" on its form-field-container
    radio.closest('.form-field-container').setAttribute('disabled', String(radio.disabled));
  });

  document.querySelectorAll('#matchFilterPanel .search-filter-count').forEach(count => {
    count.textContent = counts[count.dataset.count];
  });
}

// The chosen filters as commons filter tags, each with a button that clears it
function updateTags(tags) {
  const container = document.getElementById('matchFilterTags');

  container.replaceChildren(...tags.map(({text, clear}) => {
    const tag = document.createElement('span');
    tag.className = 'tag-wrapper filter search-filter-tag';

    const label = document.createElement('span');
    label.textContent = text;

    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.className = 'search-filter-clear';
    clearButton.setAttribute('aria-label', `Poista suodatin ${text}`);
    clearButton.innerHTML = '<i class="fa-light fa-xmark" aria-hidden="true"></i>';
    clearButton.addEventListener('click', () => {
      setFilters(clear);
      document.getElementById('matchFilterButton').focus();
    });

    tag.append(label, clearButton);
    return tag;
  }));
}


//-----------------------------------------------------------------------------
// The panel: opens under the button, closes with Esc, outside click or a choice
//-----------------------------------------------------------------------------

function openPanel() {
  const panel = document.getElementById('matchFilterPanel');
  panel.hidden = false;
  document.getElementById('matchFilterButton').setAttribute('aria-expanded', 'true');
  (panel.querySelector('input:checked') ?? panel.querySelector('input')).focus();
}

function closePanel(returnFocus = true) {
  const panel = document.getElementById('matchFilterPanel');
  const button = document.getElementById('matchFilterButton');

  if (!panel || panel.hidden) {
    return;
  }

  panel.hidden = true;
  button.setAttribute('aria-expanded', 'false');

  if (returnFocus) {
    button.focus();
  }
}

export function initMatchFilter() {
  const filter = document.getElementById('matchFilter');
  const button = document.getElementById('matchFilterButton');
  const panel = document.getElementById('matchFilterPanel');

  if (!filter) {
    return;
  }

  button.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));

  // A radio choice filters at once (also with the arrow keys). The panel stays open for the other choice;
  // Esc, Enter, the button or a click outside closes it.
  panel.addEventListener('change', event => {
    const radio = event.target;
    setFilters(radioFilters[radio.name](radio.value));
  });

  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape' || event.key === 'Enter') {
      event.preventDefault();
      closePanel();
    }
  });

  document.addEventListener('click', event => {
    if (!filter.contains(event.target)) {
      closePanel(false);
    }
  });

  filter.addEventListener('focusout', event => {
    if (event.relatedTarget && !filter.contains(event.relatedTarget)) {
      closePanel(false);
    }
  });

  updateFilterView();
}
