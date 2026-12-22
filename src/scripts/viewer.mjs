//-----------------------------------------------------------------------------------------
// Initialize Viewer app
//-----------------------------------------------------------------------------------------


/* Local imports */
import {checkFile} from '/scripts/fileHandling.mjs';
import {doIndexedDbCheck} from '/scripts/indexedDB.mjs';
import '/scripts/searchModal.mjs';
import {initMatchFilter} from '/scripts/matchFilter.mjs';

/* Shared imports */
import {disableElement} from '/shared/scripts/elements.js';
import {showSnackbar} from '/shared/scripts/snackbar.js';
import {addToolbarEventListeners} from '/shared/scripts/toolbar.js';
import {eventHandled, ignore} from '/shared/scripts/uiUtils.js';

/* Local globals defined in Viewer app */
/* global
    doSearchPress
*/

const logTypes = ['MATCH_LOG', 'MERGE_LOG'];

window.initialize = function () {
  console.log('Initializing');

  const select = document.querySelector(`#viewer #sequence`);
  select.innerHTML = '';
  disableElement(select);
  addToolbarEventListeners();
  initMatchFilter();
  parseUrlParameters();
  doIndexedDbCheck();
  addFileDialogEventListeners();

  function parseUrlParameters() {
    const queryString = window.location.search;
    const urlParams = new URLSearchParams(queryString);
    const id = urlParams.get('id') || '';
    const logType = urlParams.get('logType') || 'MERGE_LOG';
    const sequence = urlParams.get('sequence') || '';

    if (id !== '') {
      document.querySelector(`#viewer #id`).defaultValue = id;
    }

    document.querySelector(`#viewer #sequenceInput`).value = sequence;
    document.querySelector(`#viewer #logType`).value = logType;

    if (id !== '' && !logTypes.some((x) => logType === x)) {
      showSnackbar({style: 'alert', text: 'Linkin lokia ei voi hakea. Lokityyppi ei ole kelvollinen.'});
      return;
    }

    window.history.pushState('', 'viewer', '/');

    if (id !== '') {
      doSearchPress();
      showSnackbar({style: 'info', text: 'Haetaan linkin lokia...'});
    }
  }

  // event listeners for the file selection in the Avaa tiedosto dropdown
  function addFileDialogEventListeners() {
    const fileInput = document.getElementById('fileUpload');
    const fileNameDiv = document.getElementById('selectedFileName');
    const clearFileSelectButton = document.getElementById('clearFileSelect');

    fileInput.addEventListener('change', event => {
      eventHandled(event);

      const file = fileInput.files[0];
      checkFile(file);

      // A long name (<correlation id>_<sequence>_<log type>.json) stays on one line: the full name is in title
      fileNameDiv.textContent = file ? file.name : 'Ei valittua tiedostoa';
      fileNameDiv.title = file ? file.name : '';
      fileNameDiv.classList.toggle('file-selected', Boolean(file));
      clearFileSelectButton.hidden = !file;

    });

  }

};
