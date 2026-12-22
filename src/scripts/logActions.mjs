//-----------------------------------------------------------------------------------------
// Functions for log and record actions: copy link to record, protect record and remove log
//-----------------------------------------------------------------------------------------


/* Local imports */
import {protectLog, removeLog} from '/scripts/callRest.mjs';
import {escapeHtml} from '/scripts/htmlUtils.mjs';

/* Shared imports */
import {disableElement, enableElement} from '/shared/scripts/elements.js';
import {startProcess, stopProcess} from '/shared/scripts/progressbar.js';
import {showSnackbar} from '/shared/scripts/snackbar.js';
import {refreshToolbar} from '/shared/scripts/toolbar.js';
import {eventHandled} from '/shared/scripts/uiUtils.js';

/* Local globals defined in Viewer app */
/* global
    clearLogView, doSearchPress
*/


window.copyLink = function (event) {
  eventHandled(event);

  const logType = document.querySelector(`#viewer #logType`).value || '';
  const id = document.querySelector(`#viewer #id`).value || '';
  const sequence = document.querySelector(`#viewer #sequence`).value || '';

  let link = window.location;

  if (id !== '' && sequence !== '') {
    link = `${window.location}?id=${id}&logType=${logType}&sequence=${sequence}`;
  }

  const button = createTestLinkButton(link);

  showSnackbar({style: 'success', text: `Linkki kopioitu!`, linkButton: button});
  navigator.clipboard.writeText(link);

  function createTestLinkButton(link) {
    const testLinkButton = document.createElement('button');
    testLinkButton.innerHTML = 'Testaa linkkiä';
    testLinkButton.title = link;
    testLinkButton.addEventListener('click', () => {
      window.open(link);
    });
    return testLinkButton;
  }
};

window.protect = function (event = undefined) {
  eventHandled(event);
  console.log('Protecting...');
  startProcess();

  const id = document.querySelector(`#viewer #id`).value || '';
  const sequence = document.querySelector(`#viewer #sequence`).value || 1;

  if (id === '') {
    showSnackbar({style: 'alert', text: 'ID:tä ei turvattu, koska ID-kenttä on tyhjä. Hae ID vielä uudelleen ennen turvaamista!'});
    console.log('Nothing to protect...');
    stopProcess();
    return;
  }

  protectLog(id, sequence)
    .then((response) => {
      if (!response.ok) {
        throw new Error('Response status ok:false');
      }
      doSearchPress();
      showSnackbar({style: 'success', text: `Sekvenssin ${escapeHtml(sequence)} turvausta on muutettu. Päivitetään ID <span class="correlation-id-font">${escapeHtml(id)}</span>`});
    })
    .catch(error => {
      showSnackbar({style: 'error', text: 'Valitettavasti tämän ID:n ja sekvenssin turvausta ei pystytty muuttamaan!'});
      console.log(`Error while trying to protect log with correlation id ${id} and sequence ${sequence} `, error);
    })
    .finally(() => stopProcess());
};

// Protect toggles: the icon (lock-open / lock) and the text tell what clicking does
export function setProtectButton(type) {
  const protectButton = document.querySelector(`#viewer #protect`);
  const icon = protectButton.querySelector('.toolbar-action-icon i');
  const text = protectButton.querySelector('.toolbar-action-text');

  if (type === 'protected') {
    icon.classList.replace('fa-lock-open', 'fa-lock');
    text.textContent = 'Poista turvaus';
    return;
  }

  if (type === 'not protected') {
    icon.classList.replace('fa-lock', 'fa-lock-open');
    text.textContent = 'Turvaa sekvenssi';
    return;
  }

  disableElement(protectButton);
}

// The toolbar actions that need a loaded log, and the Poista loki dropdown.
// log: the loaded log, or undefined when there is none. A log opened from a file
// (reader mode) can only be looked at: no download and no remove.
export function setLogActions(log = undefined) {
  const readMode = document.getElementById('readMode').hidden === false;
  const loaded = log !== undefined;

  setEnabled('exportAction', loaded && !readMode);
  setEnabled('export', loaded && !readMode);
  setEnabled('logInfoAction', loaded);
  setEnabled('deleteAction', loaded && !readMode);
  setRemoveState(loaded && !readMode ? log : undefined);

  if (!loaded) {
    refreshToolbar();
  }

  function setEnabled(id, enabled) {
    const element = document.getElementById(id);
    enabled ? enableElement(element) : disableElement(element);
  }
}

// Only a protected log older than 7 days can be removed: the dropdown tells why not
function setRemoveState(log) {
  const removeButton = document.getElementById('delete');
  const info = document.getElementById('deleteInfo');

  disableElement(removeButton);
  info.replaceChildren();

  if (log === undefined) {
    return;
  }

  const created = Date.parse(log.creationTime);
  const removableFrom = created + 7 * 24 * 60 * 60 * 1000;
  const formatDate = time => new Date(time).toLocaleDateString('fi-FI');

  if (log.protected !== true) {
    info.textContent = 'Vain turvatun, yli 7 vrk vanhan lokin voi poistaa. Tätä sekvenssiä ei ole turvattu.';
    return;
  }

  if (Number.isNaN(created) || removableFrom > Date.now()) {
    info.textContent = Number.isNaN(created)
      ? 'Vain yli 7 vrk vanhan lokin voi poistaa. Lokin luontiaika puuttuu.'
      : `Vain yli 7 vrk vanhan lokin voi poistaa. Tämä loki on luotu ${formatDate(created)}, joten sen voi poistaa ${formatDate(removableFrom)} alkaen.`;
    return;
  }

  const idSpan = document.createElement('span');
  idSpan.classList.add('correlation-id-font');
  idSpan.textContent = log.correlationId;
  info.replaceChildren('Seuraava ID poistetaan pysyvästi: ', idSpan);
  enableElement(removeButton);
}

window.confirmRemove = function (event = undefined) {
  eventHandled(event);
  console.log('Removing...');
  startProcess();

  const id = document.querySelector(`#viewer #id`).value || '';

  remove(id);
};

function remove(id) {
  const force = '1';

  removeLog(id, force)
    .then((response) => {
      if (!response.ok) {
        throw new Error('Response status ok:false');
      }
      clearLogView();
      showSnackbar({status: 'success', text: `Poistettiin ID <span class="correlation-id-font">${escapeHtml(id)}</span>`});
      console.log(`Log ${id} removed`);
    })
    .catch(error => {
      showSnackbar({status: 'error', text: 'Valitettavasti tätä ID:tä ei pystytty poistamaan!'});
      console.log(`Error while trying to remove log with correlation id ${id}: `, error);
    })
    .finally(() => stopProcess());
}
