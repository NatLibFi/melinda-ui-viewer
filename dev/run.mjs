// Local development only: runs the viewer against stub data.   npm run dev:stub
// Starts a stub Melinda API that serves tests/fixtures/matchLog.json (a match log and a merge log
// made from it) and the viewer on HTTP_PORT (default 8080) with a local user tester / tester.
// Commons: DEV_COMMONS (default: the local checkout ../ui-update/melinda-ui-commons/src).
// Font Awesome: FONT_AWESOME_KIT, or FONT_AWESOME_LOCATION (default: melinda-ui-design's licensed copy).
import http from 'node:http';
import {readFileSync} from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const repo = path.resolve(here, '..');
const log = JSON.parse(readFileSync(path.join(repo, 'tests/fixtures/matchLog.json'), 'utf8'));
const logs = [log, {...log, blobSequence: 94, _id: 'dev-2'}];

// Merge log made from the same fixture: the Melinda record is the match candidate, the merged record is the
// candidate plus the incoming fields whose tag it does not have
const databaseRecord = log.matchResult[0].candidate.record;
const databaseTags = new Set(databaseRecord.fields.map(f => f.tag));
const mergedRecord = {
  ...databaseRecord,
  fields: [...databaseRecord.fields, ...log.incomingRecord.fields.filter(f => !databaseTags.has(f.tag))]
    .sort((a, b) => a.tag.localeCompare(b.tag))
};
const mergeLogs = [{
  ...log, _id: 'dev-merge', logItemType: 'MERGE_LOG', blobSequence: 93,
  databaseRecord, mergedRecord, preference: {name: 'dev', value: 'stub', recordName: 'databaseRecord'},
  matchResult: undefined, matcherReports: undefined
}];

const list = [{correlationId: log.correlationId, logItemTypes: ['MATCH_LOG', 'MERGE_LOG'], creationTime: log.creationTime, catalogers: [log.cataloger]}];

const stub = http.createServer((req, res) => {
  const [pathname, query = ''] = req.url.split('?');
  const isMerge = new URLSearchParams(query).get('logItemType') === 'MERGE_LOG';
  const body = pathname === '/logs' ? (isMerge ? mergeLogs : logs) : pathname === '/logs/list' ? list : pathname === '/logs/catalogers' ? [log.cataloger] : {status: 'ok'};
  res.writeHead(200, {'content-type': 'application/json'});
  res.end(JSON.stringify(body));
});
await new Promise(resolve => stub.listen(0, '127.0.0.1', resolve));

const commons = process.env.DEV_COMMONS || '../../ui-update/melinda-ui-commons/src';
Object.assign(process.env, {
  NODE_ENV: 'development',
  HTTP_PORT: process.env.HTTP_PORT || '8080',
  JWT_SECRET: 'dev-stub-secret',
  LOCAL_USERS: JSON.stringify([{id: 'tester', password: 'tester', displayName: 'Test User', authorization: ['KVP']}]),
  MELINDA_API_URL: `http://127.0.0.1:${stub.address().port}`,
  MELINDA_API_USERNAME: 'x',
  MELINDA_API_PASSWORD: 'x',
  SHARED_PARTIALS_LOCATION: `${commons}/views/partials`,
  SHARED_PUBLIC_LOCATION: commons,
  SHARED_VIEWS_LOCATION: `${commons}/views`,
  FONT_AWESOME_LOCATION: process.env.FONT_AWESOME_KIT ? '' : process.env.FONT_AWESOME_LOCATION || path.resolve(repo, '../melinda-ui-design/src/vendor/fontawesome')
});

console.log(`DEV STUB: http://localhost:${process.env.HTTP_PORT}/?id=${log.correlationId}&logType=MATCH_LOG&sequence=93  (tester / tester)`);
await import('../src/index.js');
