import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyLipTags, detectLipStatusDiff, parseLipFile } from '../src/lib/lip-parser.ts';

test('parseLipFile reads LIP frontmatter, summary, and tags', () => {
  const md = `---
lip: 28
title: Dual Governance
status: Implemented
author: Sam Kozin
discussions-to: https://research.lido.fi/t/lip-28-dual-governance/10032
created: 2025-05-22
---

## Simple Summary

Dynamic timelock letting stETH holders block contentious LDO governance and rage quit.
`;
  const rec = parseLipFile('lip-28.md', md);
  assert.ok(rec);
  assert.equal(rec.number, 28);
  assert.equal(rec.status, 'Implemented');
  assert.ok(rec.tags.includes('DualGov'));
  assert.ok(rec.tags.includes('stETH'));
  assert.ok(rec.tags.includes('LDO'));
  assert.equal(rec.discussionsTo, 'https://research.lido.fi/t/lip-28-dual-governance/10032');
});

test('detectLipStatusDiff extracts real status changes', () => {
  const diff = `--- a/LIPS/lip-43.md\n+++ b/LIPS/lip-43.md\n-status: Draft\n+status: Proposed`;
  assert.deepEqual(detectLipStatusDiff(diff), { fromStatus: 'Draft', toStatus: 'Proposed' });
  assert.equal(detectLipStatusDiff(`-status: Draft\n+status: Draft`), null);
});

test('classifyLipTags detects CSM, Oracle, and Withdrawals', () => {
  const tags = classifyLipTags('CSM bond curve and accounting oracle withdrawal queue');
  assert.ok(tags.includes('CSM'));
  assert.ok(tags.includes('Oracle'));
  assert.ok(tags.includes('Withdrawals'));
});
