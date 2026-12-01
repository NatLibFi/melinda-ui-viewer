import {after, before, describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {startTestApp} from './helpers/app.mjs';

// Default layout (views/layouts/default.hbs): Melinda style and Font Awesome loading
//
//   L1 <html> has data-style="melinda" (login page)
//   L2 FONT_AWESOME_KIT loads the kit script and not the local copy
//   L3 FONT_AWESOME_LOCATION without a kit links /fontawesome/css/all.css and serves the folder
//   L4 neither: no Font Awesome and /fontawesome is not served
//   L5 the commons menu script is loaded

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
