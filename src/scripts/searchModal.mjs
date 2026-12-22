//-----------------------------------------------------------------------------
// Log list dialog ("Valitse listasta"): choose a log from the correlation id list
//-----------------------------------------------------------------------------
// views/partials/modalLogsList.hbs. The list (one item per log: correlationId, logItemType, cataloger,
// creationTime, logCount) is fetched every time the dialog opens; the filters, sort and page stay.
// The dialog shows one item per correlation id with its Match and Merge logs, 20 ids per page.

/* Local imports */
import {getCorrelationIdList} from '/scripts/callRest.mjs';

/* Shared imports */
import {startProcess, stopProcess} from '/shared/scripts/progressbar.js';

/* Local globals defined in Viewer app */
/* global
    doSearchPress
*/

const dayMs = 24 * 60 * 60 * 1000;
const pageSize = 20;
const logTypes = ['MATCH_LOG', 'MERGE_LOG'];
const typeNames = {MATCH_LOG: 'Match', MERGE_LOG: 'Merge'};
const ageNames = {today: 'Tänään', week: 'Viimeiset 7 vrk', old: 'Yli 7 vrk sitten'};

const state = {logs: [], page: 1, lastSearched: {id: '', logType: ''}};

const dialog = document.getElementById('logListDialog');
const filtersForm = dialog.querySelector('[data-log-list-filters]');
const sortSelect = dialog.querySelector('[data-log-list-sort]');


//-----------------------------------------------------------------------------
// Opening, closing and choosing

window.openCorrelationIdListModal = function (event = undefined) {
  event?.preventDefault();
  dialog.showModal();
  fetchList();
  return false;
};

// searchLog.mjs calls this when a search starts: the item gets the "Edellinen haku" tag
export function setLastSearched(id, logType) {
  state.lastSearched = {id, logType};
}

dialog.querySelector('[data-log-list-close]').addEventListener('click', () => dialog.close());
dialog.querySelector('[data-log-list-retry]').addEventListener('click', () => fetchList());
// a click on the backdrop closes the dialog
dialog.addEventListener('click', event => event.target === dialog && dialog.close());

filtersForm.addEventListener('input', () => {
  state.page = 1;
  render();
});

sortSelect.addEventListener('change', () => {
  state.page = 1;
  render();
});

function choose(correlationId, logItemType) {
  document.querySelector('#viewer #id').value = correlationId;
  document.querySelector('#viewer #logType').value = logItemType;
  document.querySelector('#viewer #sequenceInput').value = '';
  document.querySelector('#viewer #sequence').value = '';
  dialog.close();
  doSearchPress();
}


//-----------------------------------------------------------------------------
// Data

async function fetchList() {
  const count = dialog.querySelector('[data-log-list-count]');
  const error = dialog.querySelector('[data-log-list-error]');

  error.hidden = true;
  count.textContent = 'Haetaan lokeja…';
  startProcess();

  try {
    const list = await getCorrelationIdList('1', logTypes);

    if (!Array.isArray(list) || list.some(item => typeof item !== 'object' || item === null)) {
      throw new Error('Correlation id list should contain only objects');
    }

    state.logs = list.map(item => ({...item, time: Date.parse(item.creationTime)}));
    fillCatalogers();
    render();
  } catch (err) {
    console.log('Error while fetching correlation id list: ', err);
    state.logs = [];
    error.hidden = false;
    count.textContent = '';
    render();
  } finally {
    stopProcess();
  }
}

function fillCatalogers() {
  const select = filtersForm.elements.cataloger;
  const selected = select.value;
  const catalogers = [...new Set(state.logs.map(log => log.cataloger).filter(Boolean))].sort();

  select.replaceChildren(new Option('Kaikki', ''), ...catalogers.map(cataloger => new Option(cataloger, cataloger)));
  select.value = catalogers.includes(selected) ? selected : '';
}

function ageMatches(log, age) {
  const now = Date.now();

  if (age === 'today') {
    return new Date(log.time).toDateString() === new Date(now).toDateString();
  }

  if (age === 'week') {
    return log.time >= now - 7 * dayMs;
  }

  if (age === 'old') {
    return log.time < now - 7 * dayMs;
  }

  return true;
}

// The logs that pass the filters, sorted, as one group per correlation id
function filteredGroups(filters) {
  const text = filters.text.trim().toLowerCase();
  const sort = sortSelect.value;
  const logs = state.logs
    .filter(log => !text || log.correlationId.toLowerCase().includes(text))
    .filter(log => !filters.cataloger || log.cataloger === filters.cataloger)
    .filter(log => !filters.type || log.logItemType === filters.type)
    .filter(log => ageMatches(log, filters.age));

  const groups = new Map();
  logs.forEach(log => groups.has(log.correlationId) ? groups.get(log.correlationId).push(log) : groups.set(log.correlationId, [log]));

  // the newest log of the id stands for the id (cataloger, time, sorting)
  return [...groups.values()]
    .map(groupLogs => ({logs: groupLogs, newest: groupLogs.reduce((a, b) => a.time >= b.time ? a : b)}))
    .sort((a, b) => {
      if (sort === 'id') {
        return a.newest.correlationId.localeCompare(b.newest.correlationId);
      }

      return sort === 'oldest' ? a.newest.time - b.newest.time : b.newest.time - a.newest.time;
    });
}


//-----------------------------------------------------------------------------
// Rendering

function render() {
  const filters = Object.fromEntries(new FormData(filtersForm));
  const groups = filteredGroups(filters);
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));

  state.page = Math.min(state.page, pageCount);

  const first = (state.page - 1) * pageSize;
  const pageGroups = groups.slice(first, first + pageSize);
  const failed = !dialog.querySelector('[data-log-list-error]').hidden;

  if (!failed) {
    dialog.querySelector('[data-log-list-count]').textContent = groups.length === 0
      ? 'Ei näytettäviä ID:itä'
      : `Näytetään ${first + 1}–${first + pageGroups.length} / ${groups.length} ID:tä`;
  }

  renderActiveFilters(filters);
  dialog.querySelector('[data-log-list-items]').replaceChildren(...pageGroups.map(renderItem));
  dialog.querySelector('[data-log-list-empty]').hidden = failed || groups.length > 0;
  renderPagination(pageCount);
}

function renderActiveFilters(filters) {
  const list = dialog.querySelector('[data-log-list-active]');
  const labels = {text: value => `ID: ${value}`, cataloger: value => value, type: value => typeNames[value], age: value => ageNames[value]};

  list.replaceChildren(...Object.entries(filters).filter(([, value]) => value.trim()).map(([name, value]) => {
    const button = el('button', {type: 'button', class: 'tag-wrapper filter'},
      el('span', {class: 'visually-hidden'}, 'Poista suodatin: '), labels[name](value), icon('fa-xmark', 'fa-regular', 'log-list-tag-remove'));

    button.addEventListener('click', () => {
      filtersForm.elements[name].value = '';
      state.page = 1;
      render();
      filtersForm.elements[name].focus();
    });

    return el('li', {}, button);
  }));

  list.hidden = list.children.length === 0;
}

// Two rows: the id with the Match and Merge links; cataloger, time, log counts and the status tags
function renderItem({logs, newest}) {
  const {correlationId} = newest;
  const lastLog = logs.find(log => log.correlationId === state.lastSearched.id && log.logItemType === state.lastSearched.logType);
  const old = newest.time < Date.now() - 7 * dayMs;

  const links = logTypes.map(logType => {
    const log = logs.find(l => l.logItemType === logType);
    const column = `log-list-type-${typeNames[logType].toLowerCase()}`;

    // no log of this type: plain text, links have no disabled state (commons link.css)
    if (!log) {
      return el('span', {class: `log-list-type-unavailable ${column}`, title: `Tällä ID:llä ei ole ${typeNames[logType]}-lokia`},
        typeNames[logType], el('span', {class: 'visually-hidden'}, ': ei lokia'));
    }

    const link = el('a', {class: `link ${column}`, href: `?id=${encodeURIComponent(correlationId)}&logType=${logType}`,
      'aria-label': `Avaa ${typeNames[logType]}-loki ${correlationId}`}, typeNames[logType]);

    link.addEventListener('click', event => {
      event.preventDefault();
      choose(correlationId, logType);
    });

    return link;
  });

  const counts = logTypes
    .map(logType => logs.find(log => log.logItemType === logType))
    .filter(Boolean)
    .map(log => el('span', {}, `${typeNames[log.logItemType]} `, el('strong', {}, String(log.logCount))));

  const tags = [
    old ? el('li', {class: 'search-result-tag', title: 'Loki on yli 7 vrk vanha, joten se saattaa olla turvattu'},
      icon('fa-lock', 'fa-regular', 'search-result-tag-icon'), 'Yli 7 vrk') : null,
    lastLog ? el('li', {class: 'search-result-tag log-list-tag-last'},
      icon('fa-check', 'fa-regular', 'search-result-tag-icon'), `Edellinen haku: ${typeNames[lastLog.logItemType]}`) : null
  ].filter(Boolean);

  return el('li', {},
    el('article', {class: `search-result-item log-list-item${lastLog ? ' log-list-item-last' : ''}`},
      el('div', {class: 'log-list-row'},
        el('h3', {class: 'search-result-heading log-list-id'}, correlationId),
        el('div', {class: 'log-list-links'}, ...links)),
      el('div', {class: 'log-list-row'},
        el('p', {class: 'search-result-summary log-list-summary'},
          el('span', {}, newest.cataloger ?? ''), el('span', {}, formatTime(newest.time)), ...counts),
        tags.length ? el('ul', {class: 'search-result-tags', 'aria-label': 'Tila'}, ...tags) : null)));
}

// commons pagination (pagination.css): previous / next, the first and last page and two pages on each side of the
// current one, an ellipsis for the gaps
function renderPagination(pageCount) {
  const nav = dialog.querySelector('[data-log-list-pagination]');

  nav.hidden = pageCount <= 1;

  if (pageCount <= 1) {
    nav.replaceChildren();
    return;
  }

  const {page} = state;
  const steps = el('div', {class: 'pagination-steps'},
    page > 1 ? pageLink(page - 1, 'pagination-step', icon('fa-chevron-left', 'fa-light', 'pagination-step-icon'),
      el('span', {class: 'pagination-step-text'}, 'Edellinen', el('span', {class: 'visually-hidden'}, ' sivu'))) : null,
    page > 1 && page < pageCount ? el('span', {class: 'pagination-step-separator', 'aria-hidden': 'true'}) : null,
    page < pageCount ? pageLink(page + 1, 'pagination-step',
      el('span', {class: 'pagination-step-text'}, 'Seuraava', el('span', {class: 'visually-hidden'}, ' sivu')),
      icon('fa-chevron-right', 'fa-light', 'pagination-step-icon')) : null);

  const numbers = [...new Set([1, pageCount, page - 2, page - 1, page, page + 1, page + 2])]
    .filter(number => number >= 1 && number <= pageCount)
    .sort((a, b) => a - b);
  const pages = el('ol', {class: 'pagination-pages'});

  numbers.forEach((number, index) => {
    if (index > 0 && number - numbers[index - 1] > 1) {
      pages.append(el('li', {class: 'pagination-ellipsis', 'aria-hidden': 'true'}, '…'));
    }

    const link = pageLink(number, 'pagination-page', el('span', {class: 'visually-hidden'}, 'Sivu '), String(number));

    if (number === page) {
      link.setAttribute('aria-current', 'page');
    }

    pages.append(el('li', {}, link));
  });

  nav.replaceChildren(steps, pages);

  function pageLink(number, className, ...content) {
    const link = el('a', {class: className, href: `#sivu-${number}`}, ...content);

    link.addEventListener('click', event => {
      event.preventDefault();
      state.page = number;
      render();
      dialog.querySelector('[data-log-list-count]').scrollIntoView({block: 'start'});
      nav.querySelector('[aria-current="page"]')?.focus();
    });

    return link;
  }
}


//-----------------------------------------------------------------------------
// Helpers

function formatTime(time) {
  if (Number.isNaN(time)) {
    return '';
  }

  const date = new Date(time);
  return `${date.toLocaleDateString('fi-FI')} klo ${date.toLocaleTimeString('fi-FI', {hour: '2-digit', minute: '2-digit'})}`;
}

function el(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  element.append(...children.filter(child => child !== null && child !== undefined));
  return element;
}

// A decorative Font Awesome icon; a new <i> every time, because the Font Awesome kit may replace it with an <svg>
function icon(name, weight, className) {
  return el('i', {class: `${weight} ${name} ${className}`, 'aria-hidden': 'true'});
}
