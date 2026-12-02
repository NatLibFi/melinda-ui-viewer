import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {startTestApp, fetchJson} from './helpers/app.mjs';

// Login with local users (passport-melinda-aleph generatePassportMiddlewares),
// used when the Aleph options are empty. Allowed only with NODE_ENV test or development.
//
//   L1 /auth/verifyBasic with a local user's credentials -> 200, user without
//      password, and a melinda cookie that opens the viewer page
//   L2 /auth/verifyBasic with a wrong password -> 401, no cookie

// Dummy test credentials, built from parts like in helpers/app.mjs
const localUser = {id: 'local-user', password: ['local', 'pass'].join('-'), displayName: 'Local User', authorization: ['KVP']};

let app;

before(async () => {
  process.env.NODE_ENV = 'test';
  app = await startTestApp({
    xServiceURL: '',
    userLibrary: '',
    ownAuthzURL: '',
    ownAuthzApiKey: '',
    localUsers: JSON.stringify([localUser])
  });
});

after(async () => {
  await app.close();
});

function basicAuth(username, password) {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

test('L1: local user logs in and gets a working melinda cookie', async () => {
  const response = await fetch(`${app.baseUrl}/auth/verifyBasic`, {headers: {authorization: basicAuth(localUser.id, localUser.password)}});
  const payload = await response.json();

  assert.equal(response.status, 200, `verifyBasic should return 200, got ${response.status}`);
  assert.equal(payload.id, localUser.id);
  assert.equal(payload.displayName, localUser.displayName);
  assert.equal(payload.password, undefined, 'the password must not be returned');

  const cookie = response.headers.getSetCookie().find(c => c.startsWith('melinda='));
  assert.ok(cookie, 'verifyBasic should set the melinda cookie');

  const page = await fetchJson(app.baseUrl, '/', {cookie: cookie.split(';')[0]});
  assert.equal(page.status, 200, `the viewer page should open with the cookie, got ${page.status}`);
});

test('L2: wrong password is rejected without a cookie', async () => {
  const response = await fetch(`${app.baseUrl}/auth/verifyBasic`, {headers: {authorization: basicAuth(localUser.id, 'wrong')}});

  assert.equal(response.status, 401, `verifyBasic with a wrong password should return 401, got ${response.status}`);
  assert.equal(response.headers.getSetCookie().some(c => c.startsWith('melinda=')), false);
});
