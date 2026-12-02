import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countMatchLogs, filterSequences, hasMultipleMatches, matchLogGroups, matchLogInfo} from '../src/scripts/matchFilter.mjs';

// The match log groups of the "Suodata sekvenssejä" filter: no match, and the record the merge would be based on

const result = value => ({action: value ? 'merge' : false, preference: value ? {name: 'x', value} : false});
const log = (...results) => ({logItemType: 'MATCH_LOG', matchResult: results});

test('no match results: no matching Melinda record', () => {
  assert.deepEqual([...matchLogGroups(log())], ['noMatch']);
});

test('preference A is the incoming record, B the Melinda record, none is no merge', () => {
  assert.deepEqual([...matchLogGroups(log(result('A')))], ['incoming']);
  assert.deepEqual([...matchLogGroups(log(result('B')))], ['melinda']);
  assert.deepEqual([...matchLogGroups(log(result(undefined)))], ['noMerge']);
});

test('a log with several results is in every group of its results', () => {
  assert.deepEqual([...matchLogGroups(log(result('A'), result(undefined)))].sort(), ['incoming', 'noMerge']);
});

test('a log without matchResult is in no group', () => {
  assert.equal(matchLogGroups({logItemType: 'MATCH_LOG'}).size, 0);
});

test('counts and filtering keep the sequence order; no filter shows all', () => {
  const info = {
    1: matchLogInfo(log(result('A'))),
    2: matchLogInfo(log()),
    3: matchLogInfo(log(result('B'))),
    4: matchLogInfo(log(result('A'), result(undefined)))
  };
  const sequences = ['1', '2', '3', '4'];

  assert.deepEqual(countMatchLogs(sequences, info), {noMatch: 1, incoming: 2, noMerge: 1, melinda: 1, multiple: 1});
  assert.deepEqual(filterSequences(sequences, info, {group: 'incoming'}), ['1', '4']);
  assert.deepEqual(filterSequences(sequences, info, {}), sequences);
});

test('several matches: several match results or a matcher report with more than one match', () => {
  assert.equal(hasMultipleMatches(log(result('A'))), false);
  assert.equal(hasMultipleMatches(log()), false);
  assert.equal(hasMultipleMatches(log(result('A'), result('B'))), true);
  assert.equal(hasMultipleMatches({...log(result('A')), matcherReports: [{matchAmount: 2, candidateCount: 2}]}), true);
});

test('the filters combine: a group and several matches', () => {
  const info = {
    1: matchLogInfo(log(result('A'))),
    2: matchLogInfo(log(result('A'), result(undefined))),
    3: matchLogInfo(log(result('B'), result('B')))
  };
  const sequences = ['1', '2', '3'];

  assert.deepEqual(filterSequences(sequences, info, {multiple: true}), ['2', '3']);
  assert.deepEqual(filterSequences(sequences, info, {group: 'incoming', multiple: true}), ['2']);
  assert.deepEqual(countMatchLogs(sequences, info), {noMatch: 0, incoming: 2, noMerge: 1, melinda: 1, multiple: 2});
});
