import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrapAdminInputSchema } from './admin-bootstrap.js';

test('normalizes bootstrap input and supplies safe defaults', () => {
  const parsed = bootstrapAdminInputSchema.parse({
    email: '  ADMIN@ALLSPORT.EXAMPLE  ',
    password: 'a-long-bootstrap-password',
  });

  assert.equal(parsed.email, 'ADMIN@ALLSPORT.EXAMPLE');
  assert.equal(parsed.displayName, 'All Sport Administrator');
  assert.equal(parsed.role, 'admin');
});

test('rejects weak or unexpected bootstrap input', () => {
  assert.equal(bootstrapAdminInputSchema.safeParse({
    email: 'admin@allsport.example',
    password: 'too-short',
  }).success, false);
  assert.equal(bootstrapAdminInputSchema.safeParse({
    email: 'admin@allsport.example',
    password: 'a-long-bootstrap-password',
    passwordConfirmation: 'should-not-be-accepted',
  }).success, false);
});
