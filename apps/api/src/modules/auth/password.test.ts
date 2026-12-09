import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyPassword } from './password.js';

test('hashes staff passwords with a random salt and verifies only the original password', async () => {
  const firstHash = await hashPassword('a-long-admin-password');
  const secondHash = await hashPassword('a-long-admin-password');

  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('a-long-admin-password', firstHash), true);
  assert.equal(await verifyPassword('wrong-password', firstHash), false);
  assert.equal(firstHash.includes('a-long-admin-password'), false);
});

test('rejects malformed or unsupported password hashes without throwing', async () => {
  assert.equal(await verifyPassword('password', 'not-a-supported-hash'), false);
  assert.equal(await verifyPassword('password', 'scrypt$1$8$1$salt$key'), false);
});
