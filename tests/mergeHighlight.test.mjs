import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fieldKey, fieldsFromIncoming} from '../src/scripts/mergeHighlight.mjs';

// Fields in incoming and merged but not in the Melinda record are the ones the merge took from incoming

const f = (tag, a, ind1 = ' ', ind2 = ' ') => ({tag, ind1, ind2, subfields: [{code: 'a', value: a}]});

test('fields from incoming: in incoming and merged, not in Melinda', () => {
  const fromIncoming = f('020', '978-1');
  const shared = f('245', 'Title');
  const onlyIncoming = f('500', 'Not merged');
  const log = {
    incomingRecord: {fields: [fromIncoming, shared, onlyIncoming]},
    databaseRecord: {fields: [shared, f('650', 'Subject')]},
    mergedRecord: {fields: [fromIncoming, shared, f('650', 'Subject')]}
  };

  assert.deepEqual([...fieldsFromIncoming(log)], [fieldKey(fromIncoming)]);
});

test('a field that differs only in an indicator is a different field', () => {
  const log = {
    incomingRecord: {fields: [f('245', 'Title', '1', '0')]},
    databaseRecord: {fields: [f('245', 'Title', '0', '0')]},
    mergedRecord: {fields: [f('245', 'Title', '1', '0')]}
  };

  assert.equal(fieldsFromIncoming(log).size, 1);
});

test('control fields compare by value; missing records give no fields', () => {
  const log = {
    incomingRecord: {fields: [{tag: '007', value: 'cr'}]},
    databaseRecord: {fields: [{tag: '007', value: 'cr'}]},
    mergedRecord: {fields: [{tag: '007', value: 'cr'}]}
  };

  assert.equal(fieldsFromIncoming(log).size, 0);
  assert.equal(fieldsFromIncoming({}).size, 0);
});
