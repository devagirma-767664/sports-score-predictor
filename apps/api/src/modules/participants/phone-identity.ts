import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';

const algorithm = 'aes-256-gcm';
const ivLength = 12;

export interface EncryptedPhoneNumber {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
}

export function normalizePhoneNumber(input: string, defaultCountry: CountryCode = 'ET'): string {
  const phoneNumber = parsePhoneNumberFromString(input.trim(), defaultCountry);

  if (!phoneNumber?.isValid()) {
    throw new Error('INVALID_PHONE_NUMBER');
  }

  return phoneNumber.number;
}

export function hashPhoneNumber(normalizedPhoneNumber: string, secret: string): string {
  if (secret.length < 32) {
    throw new Error('PHONE_HASH_SECRET must contain at least 32 characters.');
  }

  return createHmac('sha256', secret).update(normalizedPhoneNumber).digest('hex');
}

export function decodePhoneEncryptionKey(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, 'base64');

  if (key.length !== 32) {
    throw new Error('PHONE_ENCRYPTION_KEY must be a base64-encoded 32-byte key.');
  }

  return key;
}

export function encryptPhoneNumber(normalizedPhoneNumber: string, key: Buffer): EncryptedPhoneNumber {
  if (key.length !== 32) {
    throw new Error('Phone encryption requires a 32-byte key.');
  }

  const iv = randomBytes(ivLength);
  const cipher = createCipheriv(algorithm, key, iv);
  const ciphertext = Buffer.concat([cipher.update(normalizedPhoneNumber, 'utf8'), cipher.final()]);

  return {
    ciphertext,
    iv,
    authTag: cipher.getAuthTag(),
  };
}

export function decryptPhoneNumber(encrypted: EncryptedPhoneNumber, key: Buffer): string {
  const decipher = createDecipheriv(algorithm, key, encrypted.iv);
  decipher.setAuthTag(encrypted.authTag);

  return Buffer.concat([decipher.update(encrypted.ciphertext), decipher.final()]).toString('utf8');
}

export function getPhoneLast4(normalizedPhoneNumber: string): string {
  return normalizedPhoneNumber.slice(-4);
}

