import {describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareRecords} from '../src/scripts/recordDiff.mjs';

// Match compare mode of the match log view: the diff of the incoming record
// and the matching Melinda record (src/scripts/recordDiff.mjs).
// Fixture: a match log whose merge was refused because field 245 failed (IDs anonymized).

const log = JSON.parse(readFileSync(new URL('./fixtures/matchLog.json', import.meta.url), 'utf8'));
const {rows, summary} = compareRecords(log.incomingRecord, log.matchResult[0].candidate.record);

const rowsOf = tag => rows.filter(row => row.tag === tag);
const marked = (parts, side = 'incoming') => parts[side].subfields
  .filter(({mark}) => mark !== 'none')
  .map(({subfield, mark, words}) => mark === 'words' ? `${subfield.code}:${words.filter(w => w.differs).map(w => w.text).join('|')}` : `${subfield.code}=${subfield.value}`);

function field(tag, ind1, ind2, subfields) {
  return {tag, ind1, ind2, subfields: subfields.map(([code, value]) => ({code, value}))};
}

describe('compareRecords with a match log', () => {
  test('summary counts the rows that are not identifiers or Melinda internal fields', () => {
    assert.deepEqual(summary, {changed: 6, incoming: 4, melinda: 3, same: 18});
  });

  test('every field of both records is in exactly one row, in Melinda order', () => {
    const incoming = rows.filter(row => row.incoming).length;
    const melinda = rows.filter(row => row.melinda).map(row => row.melinda);
    const melindaRecord = log.matchResult[0].candidate.record;

    assert.equal(incoming, log.incomingRecord.fields.length + 1);
    assert.deepEqual(melinda.slice(1), melindaRecord.fields);
  });

  test('the leader marks the character positions that differ; an 008 that differs only in 00-06 is the same', () => {
    assert.equal(rowsOf('LDR')[0].status, 'changed');
    assert.equal(rowsOf('008')[0].status, 'same');
  });

  test('a changed subfield marks only the words that differ', () => {
    const [f245] = rowsOf('245');
    assert.equal(f245.status, 'changed');
    assert.deepEqual(marked(f245.parts), ['a:Sports|Resort']);
    assert.deepEqual(marked(f245.parts, 'melinda'), ['a:sports|resert']);
  });

  test('a subfield found in one record only is marked whole', () => {
    const [f300] = rowsOf('300');
    assert.deepEqual(marked(f300.parts), []);
    assert.deepEqual(marked(f300.parts, 'melinda'), ['e=+leg strap']);
  });

  test('only the indicator that differs is marked', () => {
    const [changed] = rowsOf('024').filter(row => row.status === 'changed');
    assert.deepEqual(changed.parts.incoming.indicators, [true, false]);
    assert.equal(changed.incoming.ind1, '1');
    assert.equal(changed.melinda.ind1, '3');
  });

  test('two different identifiers in 035 are not paired', () => {
    assert.deepEqual(rowsOf('035').map(row => row.status).sort(), ['incoming', 'melinda']);
  });

  test('identifiers and Melinda internal fields are noise', () => {
    assert.deepEqual([...new Set(rows.filter(row => row.noise).map(row => `${row.tag}:${row.noise}`))].sort(),
      ['001:identifier', '003:identifier', '005:identifier', '884:internal', 'CAT:internal', 'SID:internal']);
  });
});

describe('compareRecords edge cases', () => {
  test('words of the control subfields $0-$9 do not pair fields', () => {
    const incoming = {fields: [field('653', ' ', ' ', [['a', 'ilmastonsuojelu'], ['7', 'Ennakkotieto']]), field('650', ' ', '7', [['a', 'kotiinpaluu'], ['2', 'kauno/fin'], ['0', 'http://www.yso.fi/onto/kauno/p2170']])]};
    const melinda = {fields: [field('653', ' ', ' ', [['a', 'ennakointi'], ['7', 'Ennakkotieto']]), field('650', ' ', '7', [['a', 'isät'], ['2', 'kauno/fin'], ['0', 'http://www.yso.fi/onto/kauno/p378']])]};
    assert.deepEqual(compareRecords(incoming, melinda).rows.map(row => `${row.tag}:${row.status}`), ['650:incoming', '650:melinda', '653:incoming', '653:melinda']);
  });

  test('6XX pairs only with the same second indicator (the thesaurus)', () => {
    const incoming = {fields: [field('650', ' ', '4', [['a', 'kissat']])]};
    const melinda = {fields: [field('650', ' ', '7', [['a', 'kissat'], ['2', 'yso/fin']])]};
    assert.deepEqual(compareRecords(incoming, melinda).rows.map(row => row.status), ['incoming', 'melinda']);
  });

  test('6XX with the second indicator 7 pairs only with the same $2 (the source)', () => {
    const incoming = {fields: [field('650', ' ', '7', [['a', 'kissat'], ['2', 'yso/fin'], ['0', 'http://www.yso.fi/onto/yso/p863']])]};
    const sameSource = {fields: [field('650', ' ', '7', [['a', 'kissat'], ['2', 'yso/fin']])]};
    const otherSource = {fields: [field('650', ' ', '7', [['a', 'kissat'], ['2', 'kauno/fin']])]};
    assert.deepEqual(compareRecords(incoming, sameSource).rows.map(row => row.status), ['changed']);
    assert.deepEqual(compareRecords(incoming, otherSource).rows.map(row => row.status), ['incoming', 'melinda']);
  });

  test('264 pairs only with the same second indicator (the function)', () => {
    const incoming = {fields: [field('264', ' ', '1', [['a', 'Helsinki :'], ['b', 'Werner Söderström Osakeyhtiö,'], ['c', '[2026]']]), field('264', ' ', '4', [['c', '©2026']])]};
    const melinda = {fields: [field('264', ' ', '1', [['b', 'WSOY,'], ['c', '2026.']])]};
    const result = compareRecords(incoming, melinda);
    assert.deepEqual(result.rows.map(row => `${row.tag}${row.incoming?.ind2 ?? '-'}${row.melinda?.ind2 ?? '-'}:${row.status}`), ['26411:changed', '2644-:incoming']);
  });

  test('rows are in tag order: a field only in the incoming record does not go before a lower tag', () => {
    const incoming = {fields: [field('245', '1', '0', [['a', 'Title']]), field('250', ' ', ' ', [['a', 'Painos']]), field('264', ' ', '1', [['a', 'Helsinki']]), field('264', ' ', '4', [['c', '©2026']])]};
    const melinda = {fields: [field('245', '1', '0', [['a', 'Title']]), field('263', ' ', ' ', [['a', '2026']]), field('264', ' ', '4', [['c', '©2026']])]};
    const result = compareRecords(incoming, melinda);
    assert.deepEqual(result.rows.map(row => `${row.tag}:${row.status}`), ['245:same', '250:incoming', '263:melinda', '264:incoming', '264:same']);
  });

  test('leader positions 00-04 and 12-16 are computed, not compared', () => {
    const lengthsOnly = compareRecords({leader: '00000nam a22000005i 4500', fields: []}, {leader: '06307nam a2201489 i 4500', fields: []});
    assert.equal(lengthsOnly.rows[0].status, 'changed');
    assert.deepEqual([...lengthsOnly.rows[0].parts.incoming.positions], [17]);

    const same = compareRecords({leader: '00000nam a2200000 i 4500', fields: []}, {leader: '06307nam a2201489 i 4500', fields: []});
    assert.equal(same.rows[0].status, 'same');
  });

  test('008 positions 00-06 (date entered on file, type of date) are not compared', () => {
    const f008 = value => ({fields: [{tag: '008', value}]});
    const dateOnly = compareRecords(f008('000000s2022    fi'), f008('220304t2022    fi'));
    assert.equal(dateOnly.rows[0].status, 'same');

    const changed = compareRecords(f008('000000s2022    fi'), f008('220304t2023    fi'));
    assert.deepEqual([...changed.rows[0].parts.incoming.positions], [10]);
  });

  test('a short field pairs with a longer one that holds its words', () => {
    const incoming = {fields: [field('100', '1', ' ', [['a', 'Seeck, Max.']]), field('240', '1', '0', [['a', 'Loukko /'], ['l', 'Suomi']])]};
    const melinda = {fields: [field('100', '1', ' ', [['a', 'Seeck, Max,'], ['d', '1985-'], ['e', 'kirjoittaja.'], ['0', '(FI-ASTERI-N)000175731']])]};
    const result = compareRecords(incoming, melinda);
    assert.deepEqual(result.rows.map(row => `${row.tag}:${row.status}`), ['100:changed', '240:incoming']);
  });

  test('identical records are all same', () => {
    const record = {leader: '00000nam a2200000 i 4500', fields: [{tag: '008', value: 'abc'}, field('245', '1', '0', [['a', 'Title']])]};
    const result = compareRecords(record, structuredClone(record));
    assert.deepEqual(result.rows.map(row => row.status), ['same', 'same', 'same']);
    assert.deepEqual(result.summary, {changed: 0, incoming: 0, melinda: 0, same: 3});
  });

  test('a missing record compares as an empty one', () => {
    const record = {fields: [field('245', '1', '0', [['a', 'Title']])]};
    assert.deepEqual(compareRecords(record, undefined).rows.map(row => row.status), ['incoming']);
    assert.deepEqual(compareRecords({}, record).rows.map(row => row.status), ['melinda']);
  });

  test('a repeated field pairs with its most similar counterpart', () => {
    const incoming = {fields: [field('650', ' ', '7', [['a', 'kissat'], ['2', 'yso/fin']]), field('650', ' ', '7', [['a', 'koirat'], ['2', 'yso/fin']])]};
    const melinda = {fields: [field('650', ' ', '7', [['a', 'koirat'], ['2', 'yso/fin']]), field('650', ' ', '7', [['a', 'kissat.'], ['2', 'yso/fin']])]};
    const result = compareRecords(incoming, melinda);
    assert.deepEqual(result.rows.map(row => `${row.status}:${row.incoming?.subfields[0].value}>${row.melinda?.subfields[0].value}`),
      ['same:koirat>koirat', 'changed:kissat>kissat.']);
  });
});
