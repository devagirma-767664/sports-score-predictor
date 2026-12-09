import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptPhoneNumber,
  encryptPhoneNumber,
  getPhoneLast4,
  hashPhoneNumber,
  normalizePhoneNumber,
} from './phone-identity.js';

const testSecret = 'a-test-only-phone-hash-secret-that-is-long-enough';
const testEncryptionKey = Buffer.alloc(32, 7);

test('normalizes equivalent Ethiopian phone formats to one identity', () => {
  const local = normalizePhoneNumber('0911 234 567');
  const international = normalizePhoneNumber('+251 911 234 567');

  assert.equal(local, '+251911234567');
  assert.equal(local, international);
  assert.equal(hashPhoneNumber(local, testSecret), hashPhoneNumber(international, testSecret));
});

test('encrypts a phone for winner contact while retaining a deterministic hash', () => {
  const phone = normalizePhoneNumber('+251911234567');
  const encrypted = encryptPhoneNumber(phone, testEncryptionKey);

  assert.notEqual(encrypted.ciphertext.toString('utf8'), phone);
  assert.equal(decryptPhoneNumber(encrypted, testEncryptionKey), phone);
  assert.equal(getPhoneLast4(phone), '4567');
});

test('rejects invalid phone numbers', () => {
  assert.throws(() => normalizePhoneNumber('1234'), /INVALID_PHONE_NUMBER/);
});

