//-----------------------------------------------------------------------------------------
// Functions for file dialog: file upload and file download for merge records
//-----------------------------------------------------------------------------------------


/* Local imports */
import {getMatchLog, getMergeLog} from '/scripts/callRest.mjs';
import {idbClearLogs, idbGetLogs} from '/scripts/indexedDB.mjs';
import {setDataToIndexedDB} from '/scripts/searchLog.mjs';

/* Shared imports */
import {disableElement, enableElement, highlightElement} from '/shared/scripts/elements.js';
import {showSnackbar} from '/shared/scripts/snackbar.js';
import {refreshToolbar} from '/shared/scripts/toolbar.js';
import {eventHandled} from '/shared/scripts/uiUtils.js';

/* Local globals defined in Viewer app */
/* global
    clearLogView
*/


// Lataa tiedosto: the chosen scope (radio exportScope) decides which logs go into the file
//  sequence      the shown log, as a single log file (opens in reader mode with Avaa tiedosto)
//  sequenceBoth  the shown sequence from both the match and the merge log
//  protected     the protected sequences of both logs; a protected merge log brings its match log along
//  all           every match and merge log of the id
// The last three fetch both log types from the API and save a file {correlationId, scope, exportTime, logs}.
window.downloadFile = function (event) {
  eventHandled(event);

  const correlationId = document.querySelector('#viewer #id').value;
  const sequence = document.querySelector('#viewer #sequence').value;
  const logType = document.querySelector('#viewer #logType').value;
  const scope = document.querySelector('#exportDropdown input[name="exportScope"]:checked')?.value || 'sequence';
  console.log(`Downloading file: ${scope}`);

  const download = scope === 'sequence'
    ? downloadShownLog(correlationId, sequence, logType)
    : downloadLogs(correlationId, sequence, scope);

  download
    .then(() => {
      refreshToolbar();
      showSnackbar({style: 'success', text: 'Tiedosto ladattiin onnistuneesti laitteellesi!'});
    })
    .catch(error => {
      console.log('Problem getting or setting log data while creating the file: ', error);
      showSnackbar({style: error.userText ? 'alert' : 'error', text: error.userText || 'Tiedostoa ei valitettavasti pystytty lataamaan'});
    });
};

async function downloadShownLog(correlationId, sequence, logType) {
  const data = await idbGetLogs(sequence);

  if (data.logItemType !== 'MERGE_LOG' && data.logItemType !== 'MATCH_LOG') {
    throw new Error('Wrong log item type (should be MERGE_LOG or MATCH_LOG)');
  }

  if (correlationId !== data.correlationId || sequence !== data.blobSequence.toString() || logType !== data.logItemType) {
    throw new Error('Id, sequence or log type do not match in UI and data');
  }

  saveJson(toFileLog(data), `${correlationId}_${sequence}_${logType}.json`);
}

async function downloadLogs(correlationId, sequence, scope) {
  const [matchLogs, mergeLogs] = await Promise.all([getMatchLog(correlationId), getMergeLog(correlationId)]);

  if (matchLogs === undefined && mergeLogs === undefined) {
    throw new Error('Fetching the match and merge logs failed');
  }

  const matches = Object.values(matchLogs || {});
  const merges = Object.values(mergeLogs || {});
  const sameSequence = seq => log => String(log.blobSequence) === String(seq);
  const protectedMergeSequences = merges.filter(log => log.protected === true).map(log => String(log.blobSequence));

  const selected = {
    sequenceBoth: () => [...matches.filter(sameSequence(sequence)), ...merges.filter(sameSequence(sequence))],
    protected: () => [
      ...matches.filter(log => log.protected === true || protectedMergeSequences.includes(String(log.blobSequence))),
      ...merges.filter(log => log.protected === true)
    ],
    all: () => [...matches, ...merges]
  }[scope]();

  if (selected.length === 0) {
    const error = new Error(`No logs to download (${scope})`);
    error.userText = scope === 'protected' ? 'ID:llä ei ole turvattuja sekvenssejä' : 'Ladattavia lokeja ei löytynyt';
    throw error;
  }

  // Match logs first, then merge logs, both by sequence
  const logs = selected
    .sort((a, b) => a.logItemType.localeCompare(b.logItemType) || Number(a.blobSequence) - Number(b.blobSequence))
    .map(toFileLog);

  const suffix = {sequenceBoth: `${sequence}_MATCH_MERGE`, protected: 'PROTECTED', all: 'ALL'}[scope];
  saveJson({correlationId, scope, exportTime: new Date().toISOString(), logs}, `${correlationId}_${suffix}.json`);
}

// One log in the file format (the same as before: melindaRecord and preferred for merge logs)
function toFileLog(data) {
  const fileLog = {
    correlationId: data.correlationId,
    blobSequence: String(data.blobSequence),
    logItemType: data.logItemType,
    creationTime: data.creationTime,
    modificationTime: data.modificationTime,
    cataloger: data.cataloger,
    sourceIds: data.sourceIds,
    title: data.title,
    standardIdentifiers: data.standardIdentifiers,
    protected: data.protected,
    incomingRecord: data.incomingRecord
  };

  if (data.logItemType === 'MERGE_LOG') {
    const recordName = data.preference?.recordName;
    fileLog.preferred = recordName === 'databaseRecord' ? 'melindaRecord' : recordName;
    fileLog.melindaRecord = data.databaseRecord;
    fileLog.mergedRecord = data.mergedRecord;
  }

  if (data.logItemType === 'MATCH_LOG') {
    fileLog.matchResult = data.matchResult === undefined ? 'No match results' : data.matchResult;
    fileLog.matcherReports = data.matcherReports === undefined ? 'No matcher reports' : data.matcherReports;
  }

  return fileLog;
}

// A Blob, not a data URL: a data URL breaks at # in the content and is limited in size
function saveJson(content, fileName) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(content)], {type: 'application/json'}));
  const linkElement = document.createElement('a');
  linkElement.download = fileName;
  linkElement.href = url;
  linkElement.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

window.openFileBrowse = function (event) {
  eventHandled(event);
  const fileInput = document.getElementById('fileUpload');
  fileInput.click();
};

window.clearSelectedFile = function (event) {
  eventHandled(event);
  const fileInput = document.getElementById('fileUpload');
  fileInput.value = '';
  fileInput.dispatchEvent(new Event('change'));
  // Poista valinta is hidden now: the focus goes back to Selaa
  document.getElementById('fileSelect').focus();
  return false;
};

// Avaa tiedosto: a file has one log (Näytettävä sekvenssi) or {correlationId, scope, logs: [...]} (the other
// Lataa tiedosto choices). The logs are kept here by log type; in reader mode Lokityyppi and Sekvenssi move
// between the logs of the file, everything else stays read only.
let readerLogs = undefined;

window.confirmUpload = function (event) {
  eventHandled(event);
  const file = document.getElementById('fileUpload').files[0];

  clearLogView();

  if (!file) {
    return;
  }

  console.log(`Trying to read file ${file.name}...`);
  const reader = new FileReader();
  reader.readAsText(file, 'UTF-8');

  reader.onload = function (event) {
    const logs = parseFileLogs(event.target.result);

    if (logs) {
      console.log(`${logs.length} log(s) parsed from file`);
      openReaderLogs(logs);
    }

    clearSelectedFile();
  };

  reader.onerror = function (error) {
    console.log('Error reading file ', error);
    showSnackbar({style: 'error', text: 'Valitettavasti tiedoston avaus ei onnistunut!'});
  };
};

// The logs of the file in the viewer's format, or undefined (with a snackbar) when there are none
function parseFileLogs(text) {
  const fail = message => {
    console.log(message);
    showSnackbar({style: 'error', text: 'Tietueita ei voitu avata lukunäkymään, tarkista tiedosto'});
  };

  let data;

  try {
    data = JSON.parse(text);
  } catch (error) {
    return fail(`Error while parsing file content to JSON: ${error}`);
  }

  const items = Array.isArray(data?.logs) ? data.logs : [data];
  const logs = items.map(item => toViewerLog(item, data?.correlationId)).filter(Boolean);

  if (logs.length === 0) {
    return fail('No logs with records in the file');
  }

  if (logs.length < items.length) {
    console.log(`${items.length - logs.length} log(s) without records or log type skipped`);
    showSnackbar({style: 'alert', text: `Tiedostosta ohitettiin ${items.length - logs.length} lokia, joissa ei ollut tietueita`});
  }

  return logs;
}

// One log from the file in the format the viewer shows (merge logs: melindaRecord -> databaseRecord)
function toViewerLog(item, correlationId) {
  const hasRecords = ['melindaRecord', 'databaseRecord', 'mergedRecord', 'incomingRecord'].some(key => item?.[key] !== undefined);

  if (!hasRecords || !['MATCH_LOG', 'MERGE_LOG'].includes(item.logItemType)) {
    return undefined;
  }

  const log = {...item};
  log.correlationId = item.correlationId || correlationId;
  log.blobSequence = String(item.blobSequence ?? '0');
  log.creationTime = item.creationTime || 'Ei saatavilla';

  if (item.logItemType === 'MERGE_LOG') {
    log.databaseRecord = item.melindaRecord || item.databaseRecord;
    log.preference = item.preference || {recordName: (item.preferred === 'melindaRecord' ? 'databaseRecord' : item.preferred) || ''};
    delete log.melindaRecord;
    delete log.preferred;
  }

  return log;
}

function openReaderLogs(logs) {
  readerLogs = {
    MATCH_LOG: logs.filter(log => log.logItemType === 'MATCH_LOG'),
    MERGE_LOG: logs.filter(log => log.logItemType === 'MERGE_LOG')
  };

  // Merge first, as in the search, if the file has it
  const logType = readerLogs.MERGE_LOG.length > 0 ? 'MERGE_LOG' : 'MATCH_LOG';
  showReaderMode(logs[0]);
  showReaderLogType(logType, readerLogs[logType][0].blobSequence);
}

// Shows the logs of one type from the file: Sekvenssi lists them, the same sequence is kept if there is one
async function showReaderLogType(logType, sequence) {
  const logTypeSelect = document.getElementById('logType');
  const sequenceSelect = document.getElementById('sequence');
  const logs = readerLogs[logType];

  logTypeSelect.value = logType;
  // Only the log types of the file can be chosen
  [...logTypeSelect.options].forEach(option => {
    option.disabled = option.value !== 'EMPTY_LOG' && !(readerLogs[option.value]?.length > 0);
  });
  logTypeSelect.disabled = Object.values(readerLogs).filter(list => list.length > 0).length < 2;

  const sequences = logs.map(log => log.blobSequence);
  const shown = sequences.includes(sequence) ? sequence : sequences[0];

  await idbClearLogs();
  sequenceSelect.replaceChildren();
  document.getElementById('sequenceInput').value = '';
  setDataToIndexedDB(logs, shown, logs[0].correlationId);
}

document.getElementById('logType')?.addEventListener('change', event => {
  if (readerLogs === undefined || document.getElementById('readMode').hidden) {
    return;
  }

  showReaderLogType(event.target.value, document.getElementById('sequence').value);
});

// The form controls of the search form (#viewerTools) and the log actions (the toolbar actions of #viewerActions).
// Only controls: disabled on an icon or a div is a stray property that tools like Cypress read as disabled.
function getToolbarElements() {
  return [
    ...document.querySelectorAll('#viewerTools :is(button, input, select, textarea)'),
    ...document.querySelectorAll('#viewerActions .toolbar-action:not([data-not-implemented])')
  ];
}

window.exitReaderMode = function (event) {
  console.log('Exiting Viewer reader mode');
  eventHandled(event);

  const allElements = getToolbarElements();

  allElements.forEach(element => {
    enableElement(element);
  });

  const clearButton = document.getElementById('clearLogs');
  clearButton.onclick = event => clearLogView(event);

  document.getElementById('readMode').hidden = true;

  readerLogs = undefined;
  [...document.getElementById('logType').options].forEach(option => {
    option.disabled = false;
  });

  clearLogView();
};

function showReaderMode(log) {
  console.log('Viewer is now in reader mode: records are read only');

  // The ID of the loaded file, read only like the rest of the form (Lokityyppi and Sekvenssi move in the file)
  document.getElementById('id').value = log.correlationId || '';

  const allElements = getToolbarElements();
  allElements.forEach(element => {
    disableElement(element);
  });

  // Lokityyppi and Sekvenssi (and its arrows) are enabled by showReaderLogType and the sequence view
  // Avaa tiedosto opens another file; Lokin lisätiedot is enabled when the log is loaded
  const uploadButton = document.getElementById('importAction');
  enableElement(uploadButton);

  // Tyhjennä stays enabled and leaves reader mode too
  const clearButton = document.getElementById('clearLogs');
  enableElement(clearButton);
  clearButton.onclick = event => exitReaderMode(event);

  // The status banner at the bottom of the header tells the viewer is in reader mode
  document.getElementById('readMode').hidden = false;
}

export function checkFile(file) {
  console.log('Checking uploaded file...');
  const confirmUploadButton = document.getElementById('confirmUploadButton');
  const fileNameDiv = document.getElementById('selectedFileName');

  if (!file) {
    console.log('No file to check!');
    disableElement(confirmUploadButton);
    return;
  }

  if (file.size === 0) {
    console.log('File is empty!');
    disableElement(confirmUploadButton);
    highlightElement(fileNameDiv, 'var(--style-color-error-20)');
    showSnackbar({style: 'alert', text: 'Tyhjää tiedostoa ei voi avata, tarkista tiedoston sisältö!'});
    return;
  }

  const acceptedType = ['application/json', 'text/plain'].includes(file.type) || (/\.(json|txt)$/iu).test(file.name);

  if (!acceptedType) {
    console.log(`File type '${file.type}' is not accepted for upload!`);
    confirmUploadButton.title = 'Valitse ensin .json- tai .txt-päätteinen tiedosto';
    disableElement(confirmUploadButton);
    highlightElement(fileNameDiv, 'var(--style-color-error-20)');
    showSnackbar({style: 'alert', text: 'Vain .json- tai .txt-tiedostot hyväksytään, tarkista tiedoston tyyppi!'});
    return;
  }

  confirmUploadButton.removeAttribute('title');
  enableElement(confirmUploadButton);
  highlightElement(fileNameDiv, 'var(--style-color-success-20)');
}
