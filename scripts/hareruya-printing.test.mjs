import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHareruyaPrinting } from './hareruya-printing.mjs';

const sets = new Map([['the list', 'plst'], ['commander legends: battle for baldurs gate', 'clb']]);

test('parses ordinary set and collector number', () => {
  assert.deepEqual(parseHareruyaPrinting('【EN】(138)《Example Card》[Modern Horizons 2]', new Map([['modern horizons 2','mh2']])), {
    set_code: 'mh2', set_name: 'Modern Horizons 2', collector_number: '138',
    hareruya_identifier: '138', metadata_status: 'exact'
  });
});

test('keeps The List original-set collector identifier without inventing a set code', () => {
  const parsed = parseHareruyaPrinting('【EN】(CLB-004)《Archivist of Oghma》[The List]', sets);
  assert.equal(parsed.set_code, 'plst');
  assert.equal(parsed.collector_number, 'CLB-004');
  assert.equal(parsed.metadata_status, 'exact');
});

test('does not mistake Hareruya special identifier CLB-BF for a Scryfall set code', () => {
  const parsed = parseHareruyaPrinting('【EN】【Foil】Alternate Frame《Archivist of Oghma》[CLB-BF]', sets);
  assert.equal(parsed.set_code, '');
  assert.equal(parsed.collector_number, '');
  assert.equal(parsed.hareruya_identifier, 'CLB-BF');
  assert.equal(parsed.metadata_status, 'needs_mapping');
});

test('accepts only an explicitly verified product alias', () => {
  const parsed = parseHareruyaPrinting('【EN】【Foil】Alternate Frame《Archivist of Oghma》[CLB-BF]', sets, {
    verified: true, set_code: 'clb', collector_number: '4s'
  });
  assert.equal(parsed.set_code, 'clb');
  assert.equal(parsed.collector_number, '4s');
  assert.equal(parsed.metadata_status, 'exact');
});

test('ignores unverified aliases', () => {
  const parsed = parseHareruyaPrinting('【EN】【Foil】Alternate Frame《Archivist of Oghma》[CLB-BF]', sets, {
    set_code: 'clb', collector_number: '4s'
  });
  assert.equal(parsed.metadata_status, 'needs_mapping');
});
