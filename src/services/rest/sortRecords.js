import {MarcRecord} from '@natlibfi/marc-record';

//****************************************************************************//
//                                                                            //
// Sort the fields of every MARC record in a log (incomingRecord, the match   //
// candidates, databaseRecord, mergedRecord...) before the log goes to the    //
// browser. A record is any object with a leader and a fields array.          //
// MarcRecord.sortFields() orders by tag; fields with the same tag keep their //
// order (except LOW and SID, which are sorted by subfield a and b).          //
//                                                                            //
//****************************************************************************//

export function sortLogRecords(value) {
  if (Array.isArray(value)) {
    return value.map(sortLogRecords);
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  if (typeof value.leader === 'string' && Array.isArray(value.fields)) {
    return sortRecordFields(value);
  }

  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, sortLogRecords(inner)]));
}

function sortRecordFields(record) {
  // noFailValidation: an invalid record is still shown, not refused
  const {fields} = new MarcRecord(record, {noFailValidation: true}).sortFields();
  return {...record, fields};
}
