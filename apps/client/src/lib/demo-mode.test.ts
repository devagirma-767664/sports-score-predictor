import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldUseDemoMode } from './demo-mode.js';

test('a preview query alone cannot switch operational pages to mock data', () => {
  assert.equal(shouldUseDemoMode({ development: true, configured: false, search: '?preview=1' }), false);
});

test('demo data requires development, explicit configuration and the preview query', () => {
  assert.equal(shouldUseDemoMode({ development: true, configured: true, search: '?preview=1' }), true);
  assert.equal(shouldUseDemoMode({ development: false, configured: true, search: '?preview=1' }), false);
  assert.equal(shouldUseDemoMode({ development: true, configured: true, search: '' }), false);
});

test('an explicitly configured portfolio build can show sample data in production', () => {
  assert.equal(shouldUseDemoMode({ development: false, configured: false, portfolioPreview: true, search: '?preview=1' }), true);
  assert.equal(shouldUseDemoMode({ development: false, configured: false, portfolioPreview: true, search: '' }), false);
});
