import {after, before, describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {makeAuthCookie, startTestApp} from './helpers/app.mjs';

// Default layout (views/layouts/default.hbs): Melinda style and Font Awesome loading
//
//   L1 <html> has data-style="melinda" (login page)
//   L2 FONT_AWESOME_KIT loads the kit script and not the local copy
//   L3 FONT_AWESOME_LOCATION without a kit links /fontawesome/css/all.css and serves the folder
//   L4 neither: no Font Awesome and /fontawesome is not served
//   L5 the commons menu script is loaded
//   L6 the viewer page has the Header (user menu with logout) and the Site footer, not the old navbar and footer
//   L7 the search band: a real form, a label for every field, named stepper buttons, the ids the scripts use

async function getLogin(baseUrl) {
  const response = await fetch(`${baseUrl}/login`);
  assert.equal(response.status, 200);
  return response.text();
}

describe('layout with FONT_AWESOME_KIT', () => {
  let app;
  before(async () => {
    app = await startTestApp({fontAwesomeKit: 'testkit123', fontAwesomeLocation: '/does/not/matter'});
  });
  after(() => app.close());

  test('L1, L2, L5: Melinda style, kit script and menu script', async () => {
    const html = await getLogin(app.baseUrl);
    assert.match(html, /<html lang="fi" data-style="melinda">/);
    assert.match(html, /<script src="https:\/\/kit\.fontawesome\.com\/testkit123\.js" crossorigin="anonymous"><\/script>/);
    assert.doesNotMatch(html, /\/fontawesome\/css\/all\.css/);
    assert.match(html, /<script type="module" src="\/scripts\/sharedComponents\.mjs"><\/script>/);
  });
});

describe('layout with FONT_AWESOME_LOCATION', () => {
  let app;
  let dir;
  before(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'viewer-fa-'));
    mkdirSync(path.join(dir, 'css'));
    writeFileSync(path.join(dir, 'css/all.css'), '.fa-light{}');
    app = await startTestApp({fontAwesomeLocation: dir});
  });
  after(async () => {
    await app.close();
    rmSync(dir, {recursive: true, force: true});
  });

  test('L3: links and serves the local copy', async () => {
    const html = await getLogin(app.baseUrl);
    assert.match(html, /<link rel="stylesheet" href="\/fontawesome\/css\/all\.css">/);
    assert.doesNotMatch(html, /kit\.fontawesome\.com/);

    const css = await fetch(`${app.baseUrl}/fontawesome/css/all.css`);
    assert.equal(css.status, 200);
    assert.equal(await css.text(), '.fa-light{}');
  });
});

describe('layout without Font Awesome settings', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  test('L4: no Font Awesome, /fontawesome not served', async () => {
    const html = await getLogin(app.baseUrl);
    assert.match(html, /data-style="melinda"/);
    assert.doesNotMatch(html, /kit\.fontawesome\.com|\/fontawesome\/css/);

    const css = await fetch(`${app.baseUrl}/fontawesome/css/all.css`);
    assert.equal(css.status, 404);
  });
});

describe('viewer page header and footer', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  test('L6: Header and Site footer instead of the old navbar and footer', async () => {
    const response = await fetch(`${app.baseUrl}/`, {headers: {cookie: makeAuthCookie()}, redirect: 'manual'});
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.match(html, /<header class="site-header header-full-width">/);
    assert.match(html, /<span class="menu-link-text">Test User<\/span>/);
    assert.match(html, /<a class="menu-link" href="\/auth\/logout">/);
    assert.match(html, /<footer class="site-footer footer-full-width">/);
    assert.match(html, /mailto:melinda-posti@helsinki\.fi/);
    assert.match(html, /class="natlib-identifier inverse"/);
    assert.doesNotMatch(html, /id="navbar"|class="navbar|class="footer/);
  });
});

describe('viewer page search band', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  test('L7: search form with labels, named stepper buttons and the script ids', async () => {
    const response = await fetch(`${app.baseUrl}/`, {headers: {cookie: makeAuthCookie()}, redirect: 'manual'});
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.match(html, /<section class="layout-section layout-full-width search-band">/);
    assert.match(html, /<h1 class="visually-hidden">Lokien katselu<\/h1>/);
    assert.match(html, /<form class="search-form" onsubmit="return doSearchPress\(event\)">/);
    for (const id of ['logType', 'id', 'sequenceInput']) {
      assert.match(html, new RegExp(`<label for="${id}">`));
    }
    assert.match(html, /<select id="sequence" aria-label="Sekvenssi"/);
    assert.match(html, /id="previousSequence" type="button" aria-label="Edellinen sekvenssi"/);
    assert.match(html, /id="nextSequence" type="button" aria-label="Seuraava sekvenssi"/);
    assert.match(html, /<button type="submit" class="icon-on-left">/);
    for (const id of ['clearLogs', 'viewCorrelationIdsButton', 'readMode', 'readModeInfo', 'exit', 'viewerTools', 'viewerActions']) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.match(html, /<div class="header-alert">\s*<div id="readMode" class="status-banner status-info" hidden>/);
    assert.doesNotMatch(html, /highlight-border/);
  });
});

describe('viewer page actions row', () => {
  let app;
  before(async () => {
    app = await startTestApp();
  });
  after(() => app.close());

  test('L8: log actions are a compact commons toolbar: instant actions and actions with a dropdown', async () => {
    const response = await fetch(`${app.baseUrl}/`, {headers: {cookie: makeAuthCookie()}, redirect: 'manual'});
    assert.equal(response.status, 200);
    const html = await response.text();

    assert.match(html, /<div id="viewerActions" class="toolbar toolbar-compact log-toolbar">/);
    assert.match(html, /<div class="toolbar-actions" role="group" aria-label="Lokin toiminnot">/);
    const actions = [
      ['protect', 'fa-lock-open', 'Turvaa sekvenssi', false],
      ['share', 'fa-share-nodes', 'Jaa linkki', false],
      ['exportAction', 'fa-download', 'Lataa tiedosto', true],
      ['importAction', 'fa-upload', 'Avaa tiedosto', true],
      ['logInfoAction', 'fa-circle-info', 'Lokin lisätiedot', true],
      ['commentsAction', 'fa-comments', 'Kommentit', false],
      ['deleteAction', 'fa-trash-can', 'Poista loki', true]
    ];
    for (const [id, icon, text, hasDropdown] of actions) {
      const button = html.match(new RegExp(`<button id="${id}" type="button" class="toolbar-action"[\\s\\S]*?</button>`));
      assert.ok(button, `toolbar action ${id}`);
      assert.match(button[0], new RegExp(`<i class="fa-regular ${icon}" aria-hidden="true"></i></span>\\s*<span class="toolbar-action-text">${text}</span>`));
      assert.equal(/icon-expand/.test(button[0]), hasDropdown, `${id} chevron`);
      const dropdownId = id.replace('Action', 'Dropdown');
      assert.equal(new RegExp(`<div id="${dropdownId}" class="toolbar-dropdown"`).test(html), hasDropdown, `${id} dropdown`);
    }
    for (const id of ['export', 'fileUpload', 'confirmUploadButton', 'recordsInfo', 'infoCol1', 'infoCol2', 'deleteInfo', 'delete']) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.match(html, /<button id="commentsAction" type="button" class="toolbar-action" data-not-implemented disabled>/);
    assert.match(html, /<h2 class="dropdown-header-text">Lokin lisätiedot<\/h2>/);
    assert.doesNotMatch(html, /<dialog id="dialogFor(Upload|Remove)"/);
  });
});
