import {compareRecords, markRuns} from '/scripts/recordDiff.mjs';

//****************************************************************************//
//                                                                            //
// Match compare mode of the match log view (styles/recordCompare.css)        //
//                                                                            //
//****************************************************************************//
//
// showMatchCompare(incomingRecord, melindaRecord) shows the incoming record
// (#record1) and the matching Melinda record (#record4) side by side with the
// fields aligned row by row: a field pair is on the same row, a field found
// in only one record leaves a gap in the other one. The parts that differ are
// marked. The bar above the records (#matchCompareBar) shows the counts and
// the filters.
//
// clearMatchCompare() ends the mode: the merge log view and the empty view
// call it before showing their records.
//
// The rows use the markup of marcRecordUi.js (row, tag, inds, subfield, code,
// value), so marc.css styles them as in the other views.

const PANEL = '#viewer .record-merge-panel';
const COMPARE_CLASS = 'match-compare';
const COLUMNS = {incoming: '#record1', melinda: '#record4'};


export function showMatchCompare(incomingRecord, melindaRecord) {
  const panel = document.querySelector(PANEL);
  const {rows, summary} = compareRecords(incomingRecord, melindaRecord);

  panel.classList.add(COMPARE_CLASS);

  Object.entries(COLUMNS).forEach(([side, selector]) => {
    const card = panel.querySelector(selector);
    const recordDiv = card.querySelector('.marc-record');

    // The "Ei tietuetta" text of an empty card (setRecordCard)
    card.querySelector('.record-card-empty')?.remove();
    recordDiv.replaceChildren(...rows.map(row => createRow(row, side)));

    // The column spans the header, the note and one grid row per field pair,
    // the card, its content and the record use the rows of the column (subgrid)
    card.parentElement.style.gridRow = `1 / span ${rows.length + 2}`;
  });

  showBar(summary);
}

export function clearMatchCompare() {
  const panel = document.querySelector(PANEL);
  const bar = document.querySelector('#viewer #matchCompareBar');

  if (!panel.classList.contains(COMPARE_CLASS)) {
    return;
  }

  panel.classList.remove(COMPARE_CLASS);
  Object.values(COLUMNS).forEach(selector => {
    const card = panel.querySelector(selector);
    card.parentElement.style.gridRow = '';
    card.querySelector('.marc-record').replaceChildren();
  });
  bar.hidden = true;
}


//****************************************************************************//

function showBar(summary) {
  const bar = document.querySelector('#viewer #matchCompareBar');
  const panel = document.querySelector(PANEL);

  // The bar shows the changed, incoming and melinda counts (not the same rows)
  bar.querySelectorAll('[data-count]').forEach(element => {
    element.textContent = summary[element.dataset.count];
  });

  if (!bar.dataset.initialized) {
    bar.dataset.initialized = 'true';
    const onlyDifferences = bar.querySelector('#matchCompareOnlyDifferences');
    const showIdentifiers = bar.querySelector('#matchCompareShowIdentifiers');
    const showInternal = bar.querySelector('#matchCompareShowInternal');

    onlyDifferences.addEventListener('change', () => panel.classList.toggle('match-compare-only-differences', onlyDifferences.checked));
    showIdentifiers.addEventListener('change', () => panel.classList.toggle('match-compare-hide-identifier', !showIdentifiers.checked));
    showInternal.addEventListener('change', () => panel.classList.toggle('match-compare-hide-internal', !showInternal.checked));
  }

  bar.hidden = false;
}

function createRow(row, side) {
  const field = row[side];
  const div = document.createElement('div');

  div.classList.add('row', `match-compare-${row.status}`);

  if (row.noise) {
    div.classList.add('match-compare-noise', `match-compare-noise-${row.noise}`);
  }

  if (!field) {
    div.classList.add('match-compare-gap');
    div.setAttribute('aria-hidden', 'true');
    return div;
  }

  const parts = row.parts?.[side];
  const mark = `match-compare-mark-${side}`;

  div.append(span('tag', field.tag));

  if (!field.subfields) {
    div.append(span('inds', '  '));
    const value = span('value');
    // Each run of characters that differ is one mark
    const runs = [];
    [...field.value ?? ''].forEach((char, index) => {
      const text = char === ' ' ? '#' : char;
      const differs = Boolean(parts?.positions.has(index));
      const last = runs.at(-1);
      if (last?.differs === differs) {
        last.text += text;
        return;
      }
      runs.push({text, differs});
    });
    runs.forEach(({text, differs}) => value.append(differs ? span(mark, text) : text));
    div.append(value);
    return div;
  }

  // Only the indicator that differs is marked
  const inds = span('inds');
  [field.ind1, field.ind2].forEach((indicator, index) => {
    inds.append(parts?.indicators[index] ? span(mark, blank(indicator)) : blank(indicator));
  });
  div.append(inds);

  const subfields = parts ? parts.subfields : field.subfields.map(subfield => ({subfield, mark: 'none'}));

  subfields.forEach(({subfield, mark: subfieldMark, words}) => {
    const element = span('subfield');
    const value = span('value');
    const code = span('code', subfield.code);

    if (subfieldMark === 'whole') {
      // A subfield only in this record: the mark is inside the subfield, so the line break
      // before the subfield (commons recordCard.css, subfield::before) is not inside the mark
      const marked = span(mark);
      marked.append(code, value);
      element.append(marked);
      value.textContent = subfield.value;
    } else if (subfieldMark === 'words') {
      element.append(code, value);
      element.classList.add(`match-compare-changed-${side}`);
      markRuns(words).forEach(({text, differs}) => value.append(differs ? span(mark, text) : text));
    } else {
      element.append(code, value);
      value.textContent = subfield.value;
    }

    div.append(element);
  });

  return div;
}

function blank(indicator) {
  return !indicator || indicator === ' ' ? '#' : indicator;
}

function span(className, text) {
  const element = document.createElement('span');
  element.className = className;
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}
