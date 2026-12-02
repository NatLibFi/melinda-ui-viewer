//-----------------------------------------------------------------------------------------
// Functions to start search for log, browse records and clear view
//-----------------------------------------------------------------------------------------


/* Local imports */
import {idbClearList, idbClearLogs, idbGetLogs, idbSetLogs} from '/scripts/indexedDB.mjs';
import {setLogActions, setProtectButton} from '/scripts/logActions.mjs';
import {getMatchLog, getMergeLog} from '/scripts/callRest.mjs';
import {escapeHtml} from '/scripts/htmlUtils.mjs';
import {clearMatchCompare, showMatchCompare} from '/scripts/recordCompare.mjs';
import {clearMergeHighlight, showMergeHighlight} from '/scripts/mergeHighlight.mjs';
import {setLastSearched} from '/scripts/searchModal.mjs';
import {setMatchFilterLogs} from '/scripts/matchFilter.mjs';

/* Shared imports */
import {createElementOption, disableElement, enableElement, highlightElement} from '/shared/scripts/elements.js';
import {setRecordCard, setRecordCardNote} from '/shared/scripts/recordCard.js';
import {startProcess, stopProcess} from '/shared/scripts/progressbar.js';
import {showSnackbar} from '/shared/scripts/snackbar.js';
import {eventHandled} from '/shared/scripts/uiUtils.js';

/* Local globals defined in Viewer app */
/* global
    doFetch, clearLogView
*/


//-----------------------------------------------------------------------------
// Do button actions
//-----------------------------------------------------------------------------

window.doSearchPress = function (event = undefined) {
  const id = document.querySelector(`#viewer #id`).value || '';
  const logType = document.querySelector(`#viewer #logType`).value;
  const sequenceInputField = document.querySelector(`#viewer #sequenceInput`);
  const sequenceSelect = document.querySelector(`#viewer #sequence`);
  const sequence = sequenceInputField.value || sequenceSelect.value || 0;

  doFetch(event, id, sequence, logType);
};

window.clearLogView = function (event = undefined) {
  eventHandled(event);
  const logType = document.querySelector(`#viewer #logType`);
  const sequenceSelect = document.querySelector(`#viewer #sequence`);

  logType.value = 'EMPTY_LOG';

  idbClearLogs();
  idbClearList();

  return sequenceSelect.dispatchEvent(new Event('change'));
};

window.selectPrevious = function (event) {
  eventHandled(event);
  const select = document.querySelector(`#viewer #sequence`);
  setNewSelect(select.selectedIndex - 1);
};

window.selectNext = function (event) {
  eventHandled(event);
  const select = document.querySelector(`#viewer #sequence`);
  setNewSelect(select.selectedIndex + 1);
};

function setNewSelect(newIndex) {
  const select = document.querySelector(`#viewer #sequence`);

  select.selectedIndex = newIndex;

  const newEvent = new Event('change');
  newEvent.data = select;
  select.dispatchEvent(newEvent);
}


//-----------------------------------------------------------------------------------------
// Functions to fetch log, set it to indexedDB and load record for viewing with notes
//-----------------------------------------------------------------------------------------

window.doFetch = function (event = undefined, id = '', sequence = 0, logType = 'MERGE_LOG') {
  eventHandled(event);
  startProcess();
  idbClearLogs();

  const sequenceSelect = document.querySelector('#viewer #sequence');
  sequenceSelect.innerHTML = '';
  disableElement(sequenceSelect);
  setMatchFilterLogs();
  setLogActions();
  const idInputField = document.querySelector(`#viewer #id`);
  console.log('Fetching...');

  if (id === '') {
    showSnackbar({style: 'alert', text: 'Lisää ID haun aloittamista varten'});
    highlightElement(idInputField);
    console.log('Nothing to fetch...');
    return stopProcess();
  }

  updateInfoTextWithSearchedId();

  if (logType === 'MERGE_LOG') {
    getMergeLog(id)
      .then(logs => setDataToIndexedDB(logs, sequence, id))
      .catch(error => {
        showLogError();
        console.log('Error fetching merge log: ', error);
        return stopProcess();
      });
  }

  if (logType === 'MATCH_LOG') {
    getMatchLog(id)
      .then(logs => setDataToIndexedDB(logs, sequence, id))
      .catch(error => {
        showLogError();
        console.log('Error fetching match log: ', error);
        return stopProcess();
      });
  }

  // the log list dialog marks this log with the "Edellinen haku" tag
  function updateInfoTextWithSearchedId() {
    setLastSearched(id, logType);
  }

  function showLogError() {
    const clearButton = document.querySelector(`#viewer #clearLogs`);
    const protectButton = document.querySelector(`#viewer #protect`);

    const button = createClearViewButton();

    console.log('An error occurred while fetching the log: probably the correlation id was malformatted.');

    showSnackbar({style: 'error', text: `Ei tuloksia ID:lle '${escapeHtml(id)}'. ID '${escapeHtml(id)}' ei ole kelvollinen ID.`, linkButton: button});
    highlightElement(idInputField);
    enableElement(clearButton);
    disableElement(protectButton);
    setLogActions();

    function createClearViewButton() {
      const button = document.createElement('button');
      button.innerHTML = 'Tyhjää haku';

      button.addEventListener('click', () => {
        clearLogView();
      });

      return button;
    }
  }

};

window.loadLog = (event) => {
  eventHandled(event);

  const logTypeSelect = document.querySelector(`#viewer #logType`);
  const logType = document.querySelector(`#viewer #logType`).value;
  const idInputField = document.querySelector(`#viewer #id`);
  const sequenceInputField = document.querySelector(`#viewer #sequenceInput`);
  const sequenceSelect = document.querySelector(`#viewer #sequence`);

  const previousButton = document.querySelector(`#viewer #previousSequence`);
  const nextButton = document.querySelector(`#viewer #nextSequence`);
  const clearButton = document.querySelector(`#viewer #clearLogs`);
  const protectButton = document.querySelector(`#viewer #protect`);

  const col2 = document.querySelector('#viewer #record2').parentElement;
  const col3 = document.querySelector('#viewer #record3').parentElement;
  const col4 = document.querySelector('#viewer #record4').parentElement;

  const matchSelectWrap = document.querySelector('#viewer #record4 .record-card-actions');
  matchSelectWrap.style.display = 'none';

  const matchSelect = document.querySelector('#viewer #record4 #match');
  matchSelect.innerHTML = '';

  if (logType === 'EMPTY_LOG') {
    console.log('Clearing record view');
    clearMatchCompare();
    clearMergeHighlight();

    const infoCol1 = document.querySelector(`#viewer #recordsInfo #panelContent #infoCol1`);
    const infoCol2 = document.querySelector(`#viewer #recordsInfo #panelContent #infoCol2`);

    idInputField.value = '';
    logTypeSelect.value = 'MERGE_LOG';
    sequenceInputField.value = '';
    sequenceSelect.replaceChildren();
    sequenceSelect.value = '';

    col2.style.display = 'block';
    col3.style.display = 'block';
    col4.style.display = 'none';
    sequenceInputField.style.display = 'block';
    sequenceSelect.style.display = 'none';

    disableElement(previousButton);
    disableElement(nextButton);
    disableElement(clearButton);
    disableElement(protectButton);
    setLogActions();

    setRecordTopInfo('record1', `Sisääntuleva tietue`);
    showCardRecord('record1', {});
    setRecordTopInfo('record2', `Melinda-tietue`);
    showCardRecord('record2', {});
    setRecordTopInfo('record3', 'Yhdistetty tietue');
    showCardRecord('record3', {});

    infoCol1.innerHTML = '';
    infoCol2.innerHTML = '';
    setMatchFilterLogs();

    return;
  }

  enableElement(clearButton);
  updateSequenceView();

  if (logType === 'MERGE_LOG') {
    idbGetLogs(event.target.value).then(data => {

      checkLogProtection(data);

      if (data.logItemType !== 'MERGE_LOG') {
        alertLogTypeChange(data.logItemType);
        return;
      }

      addLogInfo(data);
      clearMatchCompare();

      col2.style.display = 'block';
      col3.style.display = 'block';
      col4.style.display = 'none';

      setRecordTopInfo('record1', `Sisääntuleva tietue${data.preference.recordName === 'incomingRecord' ? ' (Suositaan)' : ''}`, false);
      showCardRecord('record1', data.incomingRecord);
      setRecordTopInfo('record2', `Melinda-tietue${data.preference.recordName === 'databaseRecord' ? ' (Suositaan)' : ''}`, false);
      showCardRecord('record2', data.databaseRecord);
      setRecordTopInfo('record3', 'Yhdistetty tietue');
      showCardRecord('record3', data.mergedRecord);
      showMergeHighlight(data);
    });

    return;
  }

  if (logType === 'MATCH_LOG') {
    idbGetLogs(event.target.value).then(data => {

      checkLogProtection(data);

      if (data.logItemType !== 'MATCH_LOG') {
        alertLogTypeChange(data.logItemType);
        return;
      }

      if (!data.matchResult) {
        showSnackbar({style: 'error', text: 'Valitettavasti vastaavan Melinda-tietueen lukeminen ei onnistunut, tarkista loki.'});
        console.log('No property "matchResult" found in loaded log data.');
        return;
      }

      addLogInfo(data);

      col2.style.display = 'none';
      col3.style.display = 'none';
      col4.style.display = 'block';

      data.matchResult.forEach((result, index) => {
        matchSelect.add(createElementOption(result.matchSequence, index));
      });

      if (data.matchResult && data.matchResult.length === 0) {
        matchSelect.add(createElementOption('notFound', 0));
      }

      matchSelect.value = 0;
      matchSelect.dispatchEvent(new Event('change'));
    });
    return;
  }

  function checkLogProtection(log) {
    log.protected === true
      ? (setProtectButton('protected'), showSnackbar({style: 'info', text: 'Tämä sekvenssi on turvattu.'}))
      : setProtectButton('not protected');

    enableElement(protectButton);

    // A log opened from a file (reader mode) can not be protected or removed: the icons only show the state
    if (document.getElementById('readMode').hidden === false) {
      disableElement(protectButton);
    }

    setLogActions(log);
  }

  function updateSequenceView() {
    sequenceInputField.style.display = 'none';
    sequenceSelect.style.display = 'block';

    disableElement(nextButton);
    disableElement(previousButton);

    if (sequenceSelect.selectedIndex !== 0) {
      enableElement(previousButton);
    }

    if (sequenceSelect.selectedIndex < sequenceSelect.length - 1) {
      enableElement(nextButton);
    }
  }

  function alertLogTypeChange(dataLogType) {
    if (dataLogType === undefined) {
      return;
    }

    const tempId = idInputField.value;
    const tempLogType = logTypeSelect.value;
    const tempSequence = sequenceSelect.value;
    clearLogView();
    showSnackbar({style: 'error', text: 'Valitettavasti lokin haku ei onnistunut, tarkista hakukentät ja hae uudelleen'});
    console.log('The selected log type does not match the logItemType in the data: no records loaded for viewing.');
    idInputField.value = tempId;
    logTypeSelect.value = tempLogType;
    sequenceInputField.value = tempSequence;
    enableElement(clearButton);
  }

  function addLogInfo(data) {
    const infoCol1 = document.querySelector(`#viewer #recordsInfo #panelContent #infoCol1`);
    const infoCol2 = document.querySelector(`#viewer #recordsInfo #panelContent #infoCol2`);

    const logInfo1 = [
      createInfo('ID', data.correlationId),
      createInfo('Sekvenssi', data.blobSequence),
      createInfo('Lokityyppi', data.logItemType),
      createInfo('Luontiaika', data.creationTime),
      createInfo('Muokkausaika', data.modificationTime),
      createInfo('Turvattu', data.protected === undefined ? '' : data.protected === true ? 'Kyllä' : 'Ei')
    ];

    const logInfo2 = [
      createInfo('Luetteloija', data.cataloger),
      createInfo('Nimeke', data.title),
      createInfoHtml('Tunnisteet', createTextList(data.standardIdentifiers)),
      createInfoHtml('Lähde-ID:t', createTextList(data.sourceIds)),
      createInfoHtml('Vastaavuusraportit', createTextList(data.matcherReports, formatMatchReport))
    ];

    infoCol1.innerHTML = createHtmlList(logInfo1);
    infoCol2.innerHTML = createHtmlList(logInfo2);
  }
};

// Info rows and lists for the log info panels.
// createInfo and createTextList escape their (log data) values;
// createInfoHtml and createHtmlList take HTML built by the functions here.

function createInfo(infoName, infoData) {
  return createInfoHtml(infoName, infoData ? escapeHtml(infoData) : '');
}

function createInfoHtml(infoName, infoHtml) {
  return `<b>${infoName}:</b> ${infoHtml ? infoHtml : '<i>Tieto puuttuu lokista</i>'}`;
}

function createTextList(values, itemFormatter = undefined) {
  if (values === undefined) {
    return '';
  }

  return createHtmlList(values.map(value => escapeHtml(itemFormatter ? itemFormatter(value) : value)));
}

function createHtmlList(liHtmlArray) {
  let listContent = '';

  liHtmlArray.forEach(liHtml => {
    listContent += createLiHtml(liHtml);
  });

  return `<ul>${listContent}</ul>`;
}

function createLiHtml(listItem) {
  return `<li>${listItem}</li>`;
}

window.loadMatch = (event) => {
  eventHandled(event);
  const sequenceSelect = document.querySelector(`#viewer #sequence`).value;
  const matchSelectWrap = document.querySelector('#viewer #record4 .record-card-actions');

  idbGetLogs(sequenceSelect).then(data => {
    matchSelectWrap.style.display = data.matchResult.length > 1 ? '' : 'none';
    setRecordTopInfo('record1', 'Sisääntuleva tietue', false);
    clearMergeHighlight();
    if (data.matchResult.length === 0) {
      clearMatchCompare();
      showCardRecord('record1', data.incomingRecord);
      setRecordTopInfo('record4', 'Vastaava Melinda-tietue', '<ul><li>Ei löytynyt</li></ul>');
      showCardRecord('record4', {});
      return;
    }
    const {record, note} = getMergeCandidateInfo(data.matchResult[event.target.value]);
    setRecordTopInfo('record4', 'Vastaava Melinda-tietue', note);
    // Match compare mode: the records side by side, fields aligned and differences marked
    showMatchCompare(data.incomingRecord, record);
  });
};

function getMergeCandidateInfo(data) {
  const record = data?.candidate?.record;
  const id = data?.candidate?.id;
  const probability = data?.probability;
  const action = data?.action !== false ? data.action : 'Ei yhdistetä';
  const preferenceRecord = data?.preference?.value;
  const preference = data?.preference !== false ? data.preference.name : data?.message;
  const matcherReports = data?.matcherReports;

  const note = createHtmlList([
    createInfo('Melinda-ID', id),
    createInfo('Käypäisyys', `${probability * 100}%`),
    createInfo('Yhdistämistapa', action),
    createInfo('Yhdistäessä pohjana', preferenceRecord === undefined ? 'Ei yhdistetä' : preferenceRecord === 'A' ? 'Sisääntuleva' : 'Melinda-tietue'),
    createInfo('Peruste', preference),
    matcherReports.length > 0
      ? createInfoHtml('Vastaavuusraportit', createTextList(matcherReports, formatMatchReport))
      : createInfo('Vastaavuusraportit', 'Ei raportteja')
  ]);

  return {
    record,
    note
  };
}

function formatMatchReport(matchReportObject) {

  const {
    candidateCount,
    conversionFailureCount,
    matchAmount,
    matcherError,
    matcherErrored,
    matcherName,
    matcherSequence,
    matchStatus,
    matchIds
  } = matchReportObject;

  const matchReport = `
    ${matcherName} (${matcherSequence}): ${matchAmount >= 0 && candidateCount >= 0 ? `${matchAmount}/${candidateCount} osumaa` : ''}
    ${matchIds?.length > 0 ? `- ID:t ${matchIds} ` : ''}
    ${matchStatus?.status === false ? `- Keskeytynyt: "${matchStatus?.stopReason}"` : ''}
    ${conversionFailureCount > 0 ? `- Muunnosvirhelkm: ${conversionFailureCount}` : ''}
    ${matcherErrored === true ? `- Virhe: "${matcherError}"` : ''}
  `;

  return matchReport;
}

// Title and record info (note) of a record card. false removes the note. A note (HTML built here) keeps the
// open or closed state the user chose for the card's previous note, so browsing the sequences does not reopen it;
// the first note of a card is shown open.
function setRecordTopInfo(record, title, note = false) {
  const card = document.querySelector(`#viewer #${record}`);
  const noteElement = card?.querySelector('.record-card-note');
  const open = noteElement?.hasChildNodes() ? !noteElement.hidden : true;

  setRecordCard(card, {title});
  setRecordCardNote(card, note, {open});
}

// A missing record shows the "Ei tietuetta" text of the card
function showCardRecord(record, marcRecord) {
  setRecordCard(document.querySelector(`#viewer #${record}`), {record: marcRecord ?? {}});
}

export function setDataToIndexedDB(logs, sequence, id) {
  const select = document.querySelector(`#viewer #sequence`);
  console.log(JSON.stringify(logs));
  const keys = Object.keys(logs);

  if (keys.length === 0) {
    const protectButton = document.querySelector(`#viewer #protect`);
    select.add(createElementOption('0', 0));
    idbSetLogs('0', {incomingRecord: {}, databaseRecord: {}, mergedRecord: {}});
    select.value = 0;
    setMatchFilterLogs();
    disableElement(protectButton);
    showSnackbar({style: 'alert', text: `Ei hakutuloksia ID:lle ${escapeHtml(id)}`});
    console.log('This correlation id was not found in API/database');
    stopProcess();
    return select.dispatchEvent(new Event('change'));
  }

  const refactorLogs = Object.fromEntries(keys.map(key => [logs[key].blobSequence, logs[key]]));
  const refactoredKeys = Object.keys(refactorLogs);

  enableElement(select);
  refactoredKeys.forEach(key => {
    idbSetLogs(key, refactorLogs[key]);
    select.add(createElementOption(key, key));
  });

  if (sequence !== 0 && refactoredKeys.includes(sequence)) {
    select.value = sequence;
  }

  const sequenceInputField = document.getElementById('sequenceInput');

  if (sequenceInputField.value !== '' && !refactoredKeys.includes(sequenceInputField.value)) {
    showSnackbar({style: 'alert', text: `Ei hakutuloksia sekvenssille '${escapeHtml(sequenceInputField.value)}', näytetään sekvenssi ${escapeHtml(select.value)}`});
    console.log('The correlation id exists, but the sequence that was inputted for search does not exist.');
    highlightElement(select);
  }

  sequenceInputField.value = '';
  setMatchFilterLogs(refactorLogs);

  select.dispatchEvent(new Event('change'));

  stopProcess();
}
