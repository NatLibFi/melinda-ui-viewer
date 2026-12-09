//****************************************************************************//
//                                                                            //
// Record diff for the match log view: the incoming record compared to the    //
// matching Melinda record. Pure functions, no DOM (tests/recordDiff.test.mjs)//
//                                                                            //
//****************************************************************************//
//
// compareRecords(incomingRecord, melindaRecord) returns {rows, summary}.
//
// rows: one row per field pair, in tag order (as @natlibfi/marc-record
// sortFields: LDR first, then the numeric tags, SID, LOW, CAT and the other
// letter tags last). Within a tag, in Melinda's field order: a field found
// only in the incoming record goes after the field its previous incoming field
// is paired with, so it stays next to its neighbours:
//
//    {
//      tag,
//      incoming: field | null,
//      melinda: field | null,
//      status: 'same' | 'changed' | 'incoming' | 'melinda',
//      noise: 'identifier' | 'internal' | null,
//      parts: {incoming, melinda}   // only when status is 'changed'
//    }
//
// The leader is compared as a field with the tag LDR. Positions that are
// computed or set when the record is saved are not compared: leader 00-04
// (record length) and 12-16 (base address of data), and 008/00-06 (date
// entered on file and type of date). A field that differs only there is the same.
//
// How fields are paired, tag by tag:
//    1. identical fields
//    2. the most similar remaining fields: a control field pairs with the
//       control field of the same tag; a data field pairs only when at least
//       40 % of the words of the shorter field are in the other one (not the
//       words of $9, local data) and they share a word of a data subfield
//       ($a, $b...) or the same $0. A name field (100, 110, 600, 610, 700,
//       710) pairs by the name in $a: its parts split at the commas match
//       in any order (Virtanen, Matti = Matti, Virtanen, but not Virtanen,
//       Liisa; see sameName). A personal name (100, 600, 700) pairs by the
//       name alone, so two
//       different identifiers in 035 stay as two separate fields, but a short
//       100 'Seeck, Max.' pairs with 100 'Seeck, Max, $d 1985- $e kirjoittaja.'
//       Some fields pair only when they mean the same kind of thing (canPair):
//       264 ind2 is the function (publication, copyright...), so 264 #4 never
//       pairs with 264 #1; 6XX ind2 is the thesaurus, and with ind2 7 the
//       thesaurus is in $2, so 650 #7 $2 yso/fin never pairs with $2 yso/swe
//    3. the rest exist only in one record
//
// parts of a changed field tell which parts differ:
//    - control field (LDR, 008): {positions: Set of the character indexes that differ}
//    - data field: {indicators: [ind1 differs, ind2 differs], subfields: [{subfield, mark, words}]}
//      mark 'none': the same subfield is in the other record
//      mark 'whole': the subfield is only in this record
//      mark 'words': the other record has the same code with another value;
//                    words is [{text, differs}]: words, whitespace and punctuation marks.
//                    markRuns(words) joins them into the runs to mark
//
// noise: fields that always differ (001, 003, 005) or exist only in Melinda
// (CAT, LOW, SID, 884). They are not counted in the summary.
//
// summary: {changed, incoming, melinda, same}, counts of the non-noise rows.

export const IDENTIFIER_TAGS = ['001', '003', '005'];
export const MELINDA_INTERNAL_TAGS = ['CAT', 'LOW', 'SID', '884'];

const MIN_SHARED_WORDS = 0.4;

// Character positions that are computed or set on saving, or not worth highlighting
// https://www.loc.gov/marc/bibliographic/bdleader.html, https://www.loc.gov/marc/bibliographic/bd008.html
const IGNORED_POSITIONS = {
  LDR: new Set([0, 1, 2, 3, 4, 12, 13, 14, 15, 16]),
  '008': new Set([0, 1, 2, 3, 4, 5, 6])
};
const NO_POSITIONS = new Set();

// Name fields: they pair by the name in $a (sameName), personal names by the name alone
const NAME_TAGS = ['100', '110', '600', '610', '700', '710'];
const PERSONAL_NAME_TAGS = ['100', '600', '700'];


export function compareRecords(incomingRecord, melindaRecord) {
  const incomingFields = recordToFields(incomingRecord);
  const melindaFields = recordToFields(melindaRecord);
  const tags = [...new Set([...incomingFields, ...melindaFields].map(f => f.tag))];

  const rows = tags.flatMap(tag => pairFields(
    incomingFields.filter(f => f.tag === tag),
    melindaFields.filter(f => f.tag === tag)
  ));

  const sortedRows = rows
    .map(row => ({...row, noise: getNoise(row.tag), parts: row.status === 'changed' ? diffField(row.incoming.field, row.melinda.field) : undefined}))
    .map(addPosition(rows))
    .sort((x, y) => compareTags(x.tag, y.tag) || x.position - y.position)
    .map(({incoming, melinda, position, ...row}) => ({...row, incoming: incoming?.field ?? null, melinda: melinda?.field ?? null}));

  return {rows: sortedRows, summary: summarize(sortedRows)};
}


//****************************************************************************//

// The fields with their texts in the composed Unicode form (NFC): Melinda has 'Noël' as 'e' and a
// combining diaeresis, an incoming record often as 'ë'. They look the same and are not a difference.
function recordToFields(record = {}) {
  const leader = record.leader ? [{tag: 'LDR', value: record.leader}] : [];
  return [...leader, ...(record.fields ?? [])].map((field, index) => ({tag: field.tag, field: composed(field), index}));
}

function composed(field) {
  if (field.subfields) {
    return {...field, subfields: field.subfields.map(sf => ({...sf, value: typeof sf.value === 'string' ? sf.value.normalize('NFC') : sf.value}))};
  }
  return typeof field.value === 'string' ? {...field, value: field.value.normalize('NFC')} : field;
}

function pairFields(incoming, melinda) {
  const rows = [];
  const paired = new Set();

  incoming.forEach(a => {
    const b = melinda.find(candidate => !paired.has(candidate) && fieldKey(candidate.field) === fieldKey(a.field));
    if (b) {
      paired.add(a).add(b);
      rows.push({tag: a.tag, incoming: a, melinda: b, status: 'same'});
    }
  });

  incoming
    .filter(a => !paired.has(a))
    .flatMap(a => melinda.filter(b => !paired.has(b)).map(b => ({a, b, score: similarity(a.field, b.field)})))
    .filter(({score}) => score > 0)
    .sort((x, y) => y.score - x.score)
    .forEach(({a, b}) => {
      if (!paired.has(a) && !paired.has(b)) {
        paired.add(a).add(b);
        rows.push({tag: a.tag, incoming: a, melinda: b, status: 'changed'});
      }
    });

  incoming.filter(a => !paired.has(a)).forEach(a => rows.push({tag: a.tag, incoming: a, melinda: null, status: 'incoming'}));
  melinda.filter(b => !paired.has(b)).forEach(b => rows.push({tag: b.tag, incoming: null, melinda: b, status: 'melinda'}));

  return rows;
}

// Position of a row: the index of its Melinda field. A field only in the incoming
// record gets the position of the Melinda field paired with the closest previous
// incoming field, plus a fraction that keeps the incoming order
function addPosition(rows) {
  const melindaIndexOfIncoming = new Map(rows.filter(row => row.incoming && row.melinda).map(row => [row.incoming.index, row.melinda.index]));

  return row => {
    if (row.melinda) {
      return {...row, position: row.melinda.index};
    }

    let previous = row.incoming.index - 1;
    while (previous >= 0 && !melindaIndexOfIncoming.has(previous)) {
      previous--;
    }
    const base = previous >= 0 ? melindaIndexOfIncoming.get(previous) : -1;

    return {...row, position: base + ((row.incoming.index + 1) / 100000)};
  };
}

// The tag order of @natlibfi/marc-record (marcFieldSort.js sortByTag)
const SPECIAL_TAG_ORDER = {LDR: '000', STA: '001.1', SID: '999.1', LOW: '999.2', CAT: '999.3', HLI: '999.4'};

function compareTags(a, b) {
  const order = tag => SPECIAL_TAG_ORDER[tag] ?? (isNaN(Number(tag)) ? '999.9' : tag);
  const [orderA, orderB] = [order(a), order(b)];
  return orderA < orderB ? -1 : orderA > orderB ? 1 : 0;
}

// The name of $a in parts split at the commas, each part as its words:
// 'Virtanen, Matti Juhani.' is [['virtanen'], ['matti', 'juhani']]
function nameParts(field) {
  const name = field.subfields.find(sf => sf.code === 'a')?.value ?? '';
  return name.split(',')
    .map(part => part.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean))
    .filter(words => words.length > 0);
}

function hasName(field) {
  return nameParts(field).length > 0;
}

// Every part of the shorter name matches a part of the other one, in any order. A part
// matches when the words of one all match words of the other, or the parts are the same
// letters without spaces (JP = J. P.). A word matches the same word, an initial of it
// (E = Ernest) or, from 5 letters, a word one letter off (Volanen = Volane).
// Virtanen, Matti = Matti, Virtanen = Virtanen, Matti Juhani; Conrad = Conrad, Didier;
// Virtanen, Liisa != Virtanen, Matti
function sameName(a, b) {
  const [shorter, longer] = [nameParts(a), nameParts(b)].sort((x, y) => x.length - y.length);
  const used = new Set();

  return shorter.every(part => {
    const index = longer.findIndex((other, i) => !used.has(i) && samePart(part, other));
    used.add(index);
    return index !== -1;
  });

  function samePart(part, other) {
    return part.join('') === other.join('') || contains(part, other) || contains(other, part);
  }

  function contains(words, other) {
    return words.every(word => other.some(otherWord => sameWord(word, otherWord)));
  }

  function sameWord(word, other) {
    if (word === other) {
      return true;
    }
    if (word.length === 1 || other.length === 1) {
      return word[0] === other[0];
    }
    return Math.min(word.length, other.length) >= 5 && oneEditApart(word, other);
  }
}

// True when one letter added, removed or changed makes the words the same
function oneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) {
    return false;
  }
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  let i = 0;
  while (i < shorter.length && shorter[i] === longer[i]) {
    i++;
  }
  return shorter.length === longer.length
    ? shorter.slice(i + 1) === longer.slice(i + 1)
    : shorter.slice(i) === longer.slice(i + 1);
}

// Both fields have $0 of the same id system (Asteri, ISNI...) and none of them is the same:
// they are about different persons or corporate bodies. Ids of different systems (an ISNI
// and an Asteri id) can be the same person, so they are not compared; http and https are
// the same.
function differentIds(a, b) {
  const bIds = authorityIds(b);
  return [...authorityIds(a)].some(([system, ids]) => bIds.has(system) && !ids.some(id => bIds.get(system).includes(id)));
}

// The $0 ids of a field by their system: '(FI-ASTERI-N)000175731' is system '(FI-ASTERI-N)',
// id '000175731'; 'http://www.yso.fi/onto/yso/p863' is system 'www.yso.fi/onto/yso/', id 'p863'
function authorityIds(field) {
  const ids = new Map();
  field.subfields.filter(sf => sf.code === '0').forEach(sf => {
    const value = sf.value.trim().replace(/^https?:\/\//u, '');
    const [, system, id] = value.match(/^(.*[/:)])?([^/:)]+)$/u) ?? [];
    if (id) {
      ids.set(system ?? '', [...ids.get(system ?? '') ?? [], id]);
    }
  });
  return ids;
}

// Two data fields of the same tag that may pair at all:
// - name fields (100, 110, 600, 610, 700, 710): not both with $0 of the same id system with
//   no id in common (differentIds)
// - 264: the same ind2, the function (https://www.loc.gov/marc/bibliographic/bd264.html)
// - 6XX: the same ind2, the thesaurus, and with ind2 7 the same $2, the source of the
//   term (https://www.loc.gov/marc/bibliographic/bd6xx.html)
function canPair(a, b) {
  const ind2 = field => field.ind2 ?? ' ';

  if (NAME_TAGS.includes(a.tag) && differentIds(a, b)) {
    return false;
  }

  if (a.tag === '264') {
    return ind2(a) === ind2(b);
  }

  if (a.tag.startsWith('6')) {
    return ind2(a) === ind2(b) && (ind2(a) !== '7' || source(a) === source(b));
  }

  return true;

  function source(field) {
    return field.subfields.filter(sf => sf.code === '2').map(sf => sf.value.trim().toLowerCase()).join('|');
  }
}

function getNoise(tag) {
  if (IDENTIFIER_TAGS.includes(tag)) {
    return 'identifier';
  }
  if (MELINDA_INTERNAL_TAGS.includes(tag)) {
    return 'internal';
  }
  return null;
}

function fieldKey(field) {
  if (!field.subfields) {
    const ignored = IGNORED_POSITIONS[field.tag] ?? NO_POSITIONS;
    return `${field.tag} ${[...field.value ?? ''].filter((_, index) => !ignored.has(index)).join('')}`;
  }
  return `${field.tag}${field.ind1}${field.ind2}${field.subfields.map(sf => `$${sf.code}${sf.value}`).join('')}`;
}

function similarity(a, b) {
  if (!a.subfields || !b.subfields) {
    return a.subfields || b.subfields ? 0 : 1;
  }

  if (!canPair(a, b)) {
    return 0;
  }

  const bSubfields = new Set(b.subfields.map(sf => sf.code + sf.value));
  const sameSubfields = a.subfields.filter(sf => bSubfields.has(sf.code + sf.value)).length * 10;

  // A name field with $a on both sides pairs by the name (sameName). A personal name pairs by
  // the name alone; a corporate name may also pair by the other words, as other fields do
  // (110 $a WSOY $e kustantaja and 110 $a Werner Söderström osakeyhtiö $e kustantaja)
  if (NAME_TAGS.includes(a.tag) && hasName(a) && hasName(b)) {
    if (sameName(a, b)) {
      return sameSubfields + 1;
    }
    if (PERSONAL_NAME_TAGS.includes(a.tag)) {
      return 0;
    }
  }

  const shared = sharedWords(code => code !== '9');

  if (shared < MIN_SHARED_WORDS || !sameTerm()) {
    return 0;
  }

  return sameSubfields + shared;

  // The share of the words of the shorter field that are in the other one, in the subfields whose code passes the test
  function sharedWords(codeTest) {
    const aWords = words(a, codeTest);
    const bWords = new Set(words(b, codeTest));
    return aWords.filter(word => bWords.has(word)).length / Math.max(Math.min(aWords.length, bWords.size), 1);
  }

  // The words of the subfields whose code passes the test
  function words(field, codeTest) {
    return field.subfields
      .filter(sf => codeTest(sf.code))
      .flatMap(sf => sf.value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  }

  // The fields share a word of a data subfield ($a, $b...), or have the same $0 (authority id).
  // $2, $7 and the like are the same in many fields: 653 $a ilmastonsuojelu $7 Ennakkotieto
  // does not pair with 653 $a ennakointi $7 Ennakkotieto
  function sameTerm() {
    const isData = code => !(/^\d$/u).test(code);
    const bData = new Set(words(b, isData));
    const ids = field => field.subfields.filter(sf => sf.code === '0').map(sf => sf.value.trim());
    const bIds = new Set(ids(b));
    return words(a, isData).some(word => bData.has(word)) || ids(a).some(id => bIds.has(id));
  }
}


// The words of a changed subfield as runs: the words that differ next to each other, or with only
// whitespace between them, are one mark ('sports resert'); whitespace at the ends of a mark is not
// marked ('Helsinki :' marks ':', not ' :')
export function markRuns(words) {
  const isSpace = text => (/^\s+$/u).test(text);
  const differs = words.map(({text, differs: wordDiffers}, index) => wordDiffers && !isSpace(text) || isSpace(text) && between(index));
  const runs = [];

  words.forEach(({text}, index) => {
    const last = runs.at(-1);
    if (last?.differs === differs[index]) {
      last.text += text;
      return;
    }
    runs.push({text, differs: differs[index]});
  });

  return runs;

  // Whitespace between two words that differ
  function between(index) {
    const previous = words.slice(0, index).findLast(word => !isSpace(word.text));
    const next = words.slice(index + 1).find(word => !isSpace(word.text));
    return Boolean(previous?.differs && next?.differs);
  }
}

//****************************************************************************//

function diffField(a, b) {
  if (!a.subfields || !b.subfields) {
    const ignored = IGNORED_POSITIONS[a.tag] ?? NO_POSITIONS;
    return {incoming: diffValue(a.value, b.value, ignored), melinda: diffValue(b.value, a.value, ignored)};
  }

  const indicators = [a.ind1 !== b.ind1, a.ind2 !== b.ind2];
  const {incoming, melinda} = diffSubfields(a.subfields, b.subfields);

  return {
    incoming: {indicators, subfields: incoming},
    melinda: {indicators, subfields: melinda}
  };
}

function diffValue(value = '', other = '', ignored = new Set()) {
  const positions = new Set();
  for (let i = 0; i < Math.max(value.length, other.length); i++) {
    if (value[i] !== other[i] && !ignored.has(i)) {
      positions.add(i);
    }
  }
  return {positions};
}

function diffSubfields(a, b) {
  const result = {incoming: [], melinda: []};
  let onlyA = [];
  let onlyB = [];

  lcs(a, b, sf => sf.code + sf.value).forEach(({op, item}) => {
    if (op === 'a') {
      onlyA.push(item);
      return;
    }
    if (op === 'b') {
      onlyB.push(item);
      return;
    }
    flush();
    result.incoming.push({subfield: item, mark: 'none'});
    result.melinda.push({subfield: item, mark: 'none'});
  });
  flush();

  return result;

  // Between two common subfields: a subfield with the same code on both sides
  // is a changed value (words marked), the rest exist only on one side
  function flush() {
    const usedB = new Set();
    const wordsOfB = new Map();

    onlyA.forEach(subfield => {
      const other = onlyB.find(candidate => !usedB.has(candidate) && candidate.code === subfield.code);
      if (!other) {
        result.incoming.push({subfield, mark: 'whole'});
        return;
      }
      usedB.add(other);
      const ops = lcs(tokens(subfield.value), tokens(other.value), token => token);
      result.incoming.push({subfield, mark: 'words', words: toWords(ops, 'a')});
      wordsOfB.set(other, toWords(ops, 'b'));
    });

    onlyB.forEach(subfield => {
      result.melinda.push(usedB.has(subfield) ? {subfield, mark: 'words', words: wordsOfB.get(subfield)} : {subfield, mark: 'whole'});
    });

    onlyA = [];
    onlyB = [];
  }

  function toWords(ops, side) {
    return ops.filter(({op}) => op === 'same' || op === side).map(({op, item}) => ({text: item, differs: op !== 'same'}));
  }
}

// Words, runs of whitespace and each punctuation mark on its own, so 'Anna.' and 'Anna,'
// differ only in the '.' and ','
function tokens(text) {
  return text.match(/[\p{L}\p{N}\p{M}]+|\s+|[^\p{L}\p{N}\p{M}\s]/gu) ?? [];
}

// Longest common subsequence: [{op: 'same' | 'a' | 'b', item}]
function lcs(a, b, key) {
  const table = Array.from({length: a.length + 1}, () => new Array(b.length + 1).fill(0));

  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = key(a[i]) === key(b[j]) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;

  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && key(a[i]) === key(b[j])) {
      ops.push({op: 'same', item: a[i]});
      i++;
      j++;
    } else if (j < b.length && (i >= a.length || table[i][j + 1] >= table[i + 1][j])) {
      ops.push({op: 'b', item: b[j]});
      j++;
    } else {
      ops.push({op: 'a', item: a[i]});
      i++;
    }
  }

  return ops;
}

function summarize(rows) {
  const count = status => rows.filter(row => row.status === status && !row.noise).length;
  return {changed: count('changed'), incoming: count('incoming'), melinda: count('melinda'), same: count('same')};
}
