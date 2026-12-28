import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeAddressWord,
  decodeBoolWord,
  decodeUintWord,
  encodeUintArgCall,
  formatDuration,
  formatEthAmount,
  formatPercentD16,
  formatTimestampIso,
  functionSelector,
  keccak256Utf8,
} from '../src/lib/abi.ts';
import { diffDgParams, readUrlState, writeUrlState } from '../src/lib/url-state.ts';

test('keccak256 and selectors match Ethereum Keccak-256', () => {
  assert.equal(keccak256Utf8(''), '0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470');
  const call = encodeUintArgCall('0xCE0425301C85c5Ea2A0873A2dEe44d78E02D2316', 'getProposalDetails(uint256)', 17n);
  assert.equal(call.data.length, 2 + 8 + 64);
  assert.ok(call.data.endsWith('11'));
  assert.equal(functionSelector('getProposalDetails(uint256)').length, 10);
});

test('ABI word decoders extract uint, bool, and address', () => {
  const payload =
    '0x' +
    (1n).toString(16).padStart(64, '0') +
    '0'.repeat(24) +
    'c1db28b3301331277e307fdcff8de28242a4486e';
  assert.equal(decodeUintWord(payload, 0), 1n);
  assert.equal(decodeBoolWord(payload, 0), true);
  assert.equal(decodeAddressWord(payload, 1), '0xc1db28b3301331277e307fdcff8de28242a4486e');
});

test('Lido Dual Governance PercentD16 and unit formatters match contract scale', () => {
  assert.equal(formatPercentD16('10000000000000000'), '1%');
  assert.equal(formatPercentD16('100000000000000000'), '10%');
  assert.equal(formatPercentD16('0'), '0%');
  assert.equal(formatDuration('18000'), '5 hours');
  assert.equal(formatDuration('432000'), '5 days');
  assert.equal(formatEthAmount('1500000000000000000'), '1.5');
  assert.equal(formatTimestampIso('1781913600'), '2026-06-20 00:00 UTC');
});

test('diffDgParams and URL state round-trip cleanly', () => {
  assert.deepEqual(
    diffDgParams({ a: '1', b: '2' }, { a: '1', b: '3' }),
    [{ key: 'b', prev: '2', next: '3' }],
  );
  const st = { tab: 'lips' as const, status: 'Implemented', tag: 'DualGov', q: '28', lang: 'vi' as const };
  assert.deepEqual(readUrlState(writeUrlState(st)), st);
  assert.equal(writeUrlState({ tab: 'dg', status: 'all', tag: 'all', q: '', lang: 'en' }), '');
});
