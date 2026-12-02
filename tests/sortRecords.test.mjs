import {describe, test} from 'node:test';
import assert from 'node:assert/strict';
import {sortLogRecords} from '../src/services/rest/sortRecords.js';

// Logs go to the browser with the fields of every record sorted (src/services/rest/sortRecords.js)

const field = (tag, value) => ({tag, ind1: ' ', ind2: ' ', subfields: [{code: 'a', value}]});
const tagsOf = record => record.fields.map(f => `${f.tag}${f.subfields?.[0].value ?? ''}`);

describe('sortLogRecords', () => {
  const log = {
    correlationId: 'x',
    incomingRecord: {leader: '00000nam', _validationOptions: {subfieldValues: false}, fields: [field('245', 'T'), field('084', '2'), {tag: '008', value: 'abc'}, field('084', '1'), field('LOW', 'b'), field('LOW', 'a')]},
    matchResult: [{probability: 1, candidate: {id: '1', record: {leader: '', fields: [field('500', ''), field('100', 'N')]}}}]
  };
  const sorted = sortLogRecords({0: log})[0];

  test('fields are sorted by tag, same tags keep their order, LOW by subfield a', () => {
    assert.deepEqual(tagsOf(sorted.incomingRecord), ['008', '0842', '0841', '245T', 'LOWa', 'LOWb']);
  });

  test('records deeper in the log are sorted, even with empty subfield values', () => {
    assert.deepEqual(tagsOf(sorted.matchResult[0].candidate.record), ['100N', '500']);
  });

  test('the rest of the log stays as it was and the original is not changed', () => {
    assert.equal(sorted.correlationId, 'x');
    assert.equal(sorted.matchResult[0].probability, 1);
    assert.deepEqual(sorted.incomingRecord._validationOptions, {subfieldValues: false});
    assert.equal(log.incomingRecord.fields[0].tag, '245');
  });
});
