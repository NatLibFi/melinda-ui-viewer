//****************************************************************************//
//                                                                            //
// Merge log view: fields that came from the incoming record                  //
// (styles/recordCompare.css)                                                 //
//                                                                            //
//****************************************************************************//
//
// showMergeHighlight(log) marks the fields that are in the incoming record
// (#record1) and in the merged record (#record3) but not in the Melinda
// record (#record2): the fields the merge took from the incoming record.
// They are coloured in the incoming and merged records, and a legend above
// the records tells what the colour means and how many fields there are.
//
// clearMergeHighlight() removes the marks and the legend; the match log view
// and the empty view call it.
//
// Fields are compared as a whole (tag, indicators, subfields or value). The
// rows are the .row elements that marcRecordUi.js renders, one per field in
// record order after the leader row.

const PANEL = '#viewer .record-merge-panel';
const MARK_CLASS = 'merge-from-incoming';
const LEGEND_ID = 'mergeHighlightLegend';


export function fieldKey(field) {
  return JSON.stringify([field.tag, field.ind1 ?? '', field.ind2 ?? '', field.value ?? '', (field.subfields ?? []).map(sf => [sf.code, sf.value])]);
}

// Keys of the fields that are in incoming and merged but not in the Melinda record. Pure, no DOM.
export function fieldsFromIncoming({incomingRecord, databaseRecord, mergedRecord}) {
  const keys = record => new Set((record?.fields ?? []).map(fieldKey));
  const incoming = keys(incomingRecord);
  const melinda = keys(databaseRecord);
  const merged = keys(mergedRecord);

  return new Set([...merged].filter(key => incoming.has(key) && !melinda.has(key)));
}

export function showMergeHighlight(log) {
  clearMergeHighlight();

  const fromIncoming = fieldsFromIncoming(log);
  markRows('#record1', log.incomingRecord, fromIncoming);
  markRows('#record3', log.mergedRecord, fromIncoming);
  showLegend(fromIncoming.size);
}

export function clearMergeHighlight() {
  document.querySelectorAll(`${PANEL} .${MARK_CLASS}`).forEach(row => {
    row.classList.remove(MARK_CLASS);
    row.removeAttribute('title');
  });
  document.getElementById(LEGEND_ID)?.remove();
}

function markRows(selector, record, fromIncoming) {
  const rows = [...document.querySelectorAll(`${PANEL} ${selector} .marc-record .row`)];
  // The first row is the leader when the record has one
  const fieldRows = record?.leader ? rows.slice(1) : rows;

  (record?.fields ?? []).forEach((field, index) => {
    if (fieldRows[index] && fromIncoming.has(fieldKey(field))) {
      fieldRows[index].classList.add(MARK_CLASS);
      fieldRows[index].title = 'Tullut sisääntulevasta tietueesta';
    }
  });
}

function showLegend(count) {
  const panel = document.querySelector(PANEL);
  const legend = document.createElement('div');
  legend.id = LEGEND_ID;
  legend.className = 'merge-highlight-legend';
  legend.innerHTML = count === 0
    ? 'Yhdistettyyn tietueeseen ei tullut kenttiä sisääntulevasta tietueesta'
    : `<span class="merge-highlight-swatch" aria-hidden="true"></span><span><b>${count}</b> ${count === 1 ? 'kenttä' : 'kenttää'} tullut sisääntulevasta tietueesta yhdistettyyn (ei Melinda-tietueessa)</span>`;
  panel.before(legend);
}
