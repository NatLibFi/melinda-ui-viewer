import {test} from 'node:test';
import assert from 'node:assert/strict';
import {countMatchLogs, countMergeLogs, filterSequences, hasMultipleMatches, matchLogGroups, matchLogInfo, mergeLogInfo, mergeLogPreferred} from '../src/scripts/matchFilter.mjs';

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

test('preference value true (no winner was found) is a merge based on the Melinda record', () => {
  const noWinner = {action: 'merge', preference: {name: 'both records passed all tests, but no winner was found', value: true}};
  assert.deepEqual([...matchLogGroups(log(noWinner))], ['melinda']);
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

// Merge logs: Suositaan, the preferred record of the merge

const mergeLog = recordName => ({logItemType: 'MERGE_LOG', preference: recordName === undefined ? undefined : {recordName}});

test('merge log: incomingRecord is the incoming record, databaseRecord the Melinda record', () => {
  assert.equal(mergeLogPreferred(mergeLog('incomingRecord')), 'incoming');
  assert.equal(mergeLogPreferred(mergeLog('databaseRecord')), 'melinda');
  assert.equal(mergeLogPreferred(mergeLog('')), '');
  assert.equal(mergeLogPreferred(mergeLog()), '');
});

test('merge logs are counted and filtered by the preferred record', () => {
  const info = {
    1: mergeLogInfo(mergeLog('databaseRecord')),
    2: mergeLogInfo(mergeLog('incomingRecord')),
    3: mergeLogInfo(mergeLog('databaseRecord')),
    4: mergeLogInfo(mergeLog())
  };
  const sequences = ['1', '2', '3', '4'];

  assert.deepEqual(countMergeLogs(sequences, info), {incoming: 1, melinda: 2});
  assert.deepEqual(filterSequences(sequences, info, {preferred: 'melinda'}), ['1', '3']);
  assert.deepEqual(filterSequences(sequences, info, {preferred: 'incoming'}), ['2']);
  assert.deepEqual(filterSequences(sequences, info, {}), sequences);
  // The match counts are counted for merge logs too (all zero)
  assert.equal(countMatchLogs(sequences, info).melinda, 0);
});
