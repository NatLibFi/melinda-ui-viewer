// Local development only: runs the viewer against stub data.   npm run dev:stub
// Starts a stub Melinda API that serves tests/fixtures/matchLog.json (a match log and a merge log
// made from it) and the viewer on HTTP_PORT (default 8080) with a local user tester / tester.
// Commons: DEV_COMMONS (default: the local checkout ../ui-update/melinda-ui-commons/src).
// Font Awesome: FONT_AWESOME_KIT, or FONT_AWESOME_LOCATION (default: melinda-ui-design's licensed copy).
import http from 'node:http';
import {existsSync, readFileSync} from 'node:fs';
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
// expanded=1 (the log list modal): one item per log type; the second id is over 7 days old
const oldCreationTime = new Date(Date.parse(log.creationTime) - 10 * 24 * 60 * 60 * 1000).toISOString();
const expandedList = [
  ...['MATCH_LOG', 'MERGE_LOG'].map(logItemType => ({correlationId: log.correlationId, logItemType, cataloger: log.cataloger, creationTime: log.creationTime, logCount: 1})),
  {correlationId: '00000000-0000-4000-8000-000000000002', logItemType: 'MATCH_LOG', cataloger: log.cataloger, creationTime: oldCreationTime, logCount: 1},
  // more ids for a realistic list (unless a real list file is found below); every id opens the same stub logs
  ...Array.from({length: 22}, (_, i) => {
    const hex = (i + 3).toString(16).padStart(12, '0');
    const creationTime = new Date(Date.now() - (i * 37 + 2) * 60 * 60 * 1000).toISOString();
    const cataloger = ['IMP_EXAMPLE', 'IMP_HELMET', 'LOAD_ALEPH', 'KVP_TESTER'][i % 4];
    const types = i % 3 === 0 ? ['MATCH_LOG'] : ['MATCH_LOG', 'MERGE_LOG'];
    return types.map(logItemType => ({correlationId: `${['3c421860', '03769071', 'a1b2c3d4', '7f00e2aa'][i % 4]}-0000-4000-8000-${hex}`, logItemType, cataloger, creationTime, logCount: logItemType === 'MATCH_LOG' ? (i % 5) + 1 : 1}));
  }).flat()
];

// A real correlation id list (expanded=1 response) outside the repo, if there is one: DEV_LOG_LIST, default
// ../List-example.json. The repo is public, so real data stays outside it. The stub ids above are kept first.
const realListFile = path.resolve(repo, process.env.DEV_LOG_LIST || '../List-example.json');
if (existsSync(realListFile)) {
  const realList = JSON.parse(readFileSync(realListFile, 'utf8'));
  expandedList.splice(3, Infinity, ...realList); // keep the 3 fixture logs, drop the made-up ids
  console.log(`DEV STUB: correlation id list from ${realListFile} (${realList.length} logs)`);
}
const catalogers = [...new Set(expandedList.map(i => i.cataloger))];

// A real log file exported with Lataa tiedosto (scope all) outside the repo, served for its correlation id.
// DEV_LOGS_FILE, default ../309c16fa-f323-4c2c-8d8b-2bad94c577bb_ALL.json
// The file format names the merge log fields melindaRecord and preferred (fileHandling.mjs toFileLog): they are
// turned back into the API's databaseRecord and preference.
const realLogsFile = path.resolve(repo, process.env.DEV_LOGS_FILE || '../309c16fa-f323-4c2c-8d8b-2bad94c577bb_ALL.json');
const realLogs = existsSync(realLogsFile) ? JSON.parse(readFileSync(realLogsFile, 'utf8')) : undefined;
if (realLogs) {
  realLogs.logs = realLogs.logs.map(({melindaRecord, preferred, ...log}) => (log.logItemType === 'MERGE_LOG'
    ? {...log, databaseRecord: log.databaseRecord ?? melindaRecord, preference: log.preference ?? {recordName: preferred === 'melindaRecord' ? 'databaseRecord' : preferred ?? ''}}
    : log));
}
if (realLogs) {
  console.log(`DEV STUB: logs of ${realLogs.correlationId} from ${realLogsFile} (${realLogs.logs.length} logs)`);
  expandedList.splice(0, 0, ...['MATCH_LOG', 'MERGE_LOG'].map(logItemType => {
    const typed = realLogs.logs.filter(l => l.logItemType === logItemType);
    return {correlationId: realLogs.correlationId, logItemType, cataloger: typed[0]?.cataloger, creationTime: typed[0]?.creationTime, logCount: typed.length};
  }));
}

const stub = http.createServer((req, res) => {
  const [pathname, query = ''] = req.url.split('?');
  // Turvaa sekvenssi: PUT /logs/<id>?blobSequence=N toggles the protection of that sequence (all without it)
  // in both the match and the merge logs, so Lataa tiedosto > Turvatut sekvenssit can be tried
  if (req.method === 'PUT' && /^\/logs\/[^/]+$/u.test(pathname)) {
    const blobSequence = new URLSearchParams(query).get('blobSequence');
    [...logs, ...mergeLogs]
      .filter(l => !blobSequence || String(l.blobSequence) === blobSequence)
      .forEach(l => {
        l.protected = !l.protected;
      });
  }
  const isMerge = new URLSearchParams(query).get('logItemType') === 'MERGE_LOG';
  const correlationId = new URLSearchParams(query).get('correlationId');
  if (realLogs && pathname === '/logs' && correlationId === realLogs.correlationId) {
    res.writeHead(200, {'content-type': 'application/json'});
    res.end(JSON.stringify(realLogs.logs.filter(l => l.logItemType === (isMerge ? 'MERGE_LOG' : 'MATCH_LOG'))));
    return;
  }
  const body = pathname === '/logs' ? (isMerge ? mergeLogs : logs) : pathname === '/logs/list' ? (new URLSearchParams(query).get('expanded') === '1' ? expandedList : list) : pathname === '/logs/catalogers' ? catalogers : {status: 'ok'};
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

if (realLogs) {
  console.log(`DEV STUB: http://localhost:${process.env.HTTP_PORT}/?id=${realLogs.correlationId}&logType=MATCH_LOG  (real logs)`);
}
console.log(`DEV STUB: http://localhost:${process.env.HTTP_PORT}/?id=${log.correlationId}&logType=MATCH_LOG&sequence=93  (tester / tester)`);
await import('../src/index.js');
