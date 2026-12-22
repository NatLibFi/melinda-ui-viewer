import {parseBoolean, readEnvironmentVariable} from '@natlibfi/melinda-commons';

export const httpPort = readEnvironmentVariable('HTTP_PORT', {defaultValue: 8080, format: v => Number(v)});
export const enableProxy = readEnvironmentVariable('ENABLE_PROXY', {defaultValue: false, format: parseBoolean});

// Aleph login. When any of these is empty, LOCAL_USERS is used instead
// (allowed only with NODE_ENV development or test, see passport-melinda-aleph)
export const xServiceURL = readEnvironmentVariable('ALEPH_X_SVC_URL', {defaultValue: ''});
export const userLibrary = readEnvironmentVariable('ALEPH_USER_LIBRARY', {defaultValue: ''});
export const ownAuthzURL = readEnvironmentVariable('OWN_AUTHZ_URL', {defaultValue: ''});
export const ownAuthzApiKey = readEnvironmentVariable('OWN_AUTHZ_API_KEY', {defaultValue: ''});
// Local users for development and tests: a file:// path to a JSON file or a
// JSON array string of {id, password, displayName?, authorization?, emails?}
export const localUsers = readEnvironmentVariable('LOCAL_USERS', {defaultValue: ''});
export const jwtOptions = {
  secretOrPrivateKey: readEnvironmentVariable('JWT_SECRET'),
  issuer: readEnvironmentVariable('JWT_ISSUER', {defaultValue: 'melinda-test.kansalliskirjasto.fi'}),
  audience: readEnvironmentVariable('JWT_AUDIENCE', {defaultValue: 'melinda-test.kansalliskirjasto.fi'}),
  algorithms: readEnvironmentVariable('JWT_ALGORITHMS', {defaultValue: ['HS512'], format: (v) => JSON.parse(v)})
};

export const melindaApiOptions = {
  melindaApiPassword: readEnvironmentVariable('MELINDA_API_PASSWORD', {defaultValue: ''}),
  melindaApiUrl: readEnvironmentVariable('MELINDA_API_URL', {defaultValue: false}),
  melindaApiUsername: readEnvironmentVariable('MELINDA_API_USERNAME', {defaultValue: ''})
};

// Font Awesome (commons components use Font Awesome Pro icons, mostly Light).
// FONT_AWESOME_KIT: Pro kit id, loads https://kit.fontawesome.com/<kit id>.js.
// FONT_AWESOME_LOCATION: without a kit, a local Font Awesome Pro web folder (with css/all.css and webfonts/),
// served at /fontawesome. The Pro files are licensed: never commit them to this public repository.
export const fontAwesomeKit = readEnvironmentVariable('FONT_AWESOME_KIT', {defaultValue: ''});
export const fontAwesomeLocation = readEnvironmentVariable('FONT_AWESOME_LOCATION', {defaultValue: ''});

export const sharedPartialsLocation = readEnvironmentVariable('SHARED_PARTIALS_LOCATION', {defaultValue: '../node_modules/@natlibfi/melinda-ui-commons/src/views/partials'});
export const sharedPublicLocation = readEnvironmentVariable('SHARED_PUBLIC_LOCATION', {defaultValue: '../node_modules/@natlibfi/melinda-ui-commons/src'});
export const sharedViewsLocation = readEnvironmentVariable('SHARED_VIEWS_LOCATION', {defaultValue: '../node_modules/@natlibfi/melinda-ui-commons/src/views'});
