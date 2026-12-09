import assert from 'node:assert/strict';
import test from 'node:test';
import { selectPrizeForWinnerLookup } from './winner-flow.js';

test('reuses an awarded prize so an existing database winner survives a reload', () => {
  const selected = selectPrizeForWinnerLookup([
    { id: 'active', status: 'active' as const },
    { id: 'awarded', status: 'awarded' as const },
  ]);
  assert.equal(selected?.id, 'awarded');
});

test('falls back to active, then draft prizes for a new winner selection', () => {
  assert.equal(selectPrizeForWinnerLookup([{ id: 'draft', status: 'draft' as const }, { id: 'active', status: 'active' as const }])?.id, 'active');
  assert.equal(selectPrizeForWinnerLookup([{ id: 'closed', status: 'closed' as const }]), null);
});
