import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const ALGORITHM = 'scrypt';
const COST = 16_384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const KEY_LENGTH = 64;
const MAX_MEMORY = 32 * 1024 * 1024;
const UNKNOWN_USER_SALT = Buffer.from('kickoff-auth-timing-salt', 'utf8');

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      { N: COST, r: BLOCK_SIZE, p: PARALLELIZATION, maxmem: MAX_MEMORY },
      (error, derivedKey) => {
        if (error) reject(error);
        else resolve(derivedKey);
      },
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await deriveKey(password, salt);

  return [
    ALGORITHM,
    COST,
    BLOCK_SIZE,
    PARALLELIZATION,
    salt.toString('base64url'),
    derivedKey.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(password: string, encodedHash: string): Promise<boolean> {
  const [algorithm, cost, blockSize, parallelization, encodedSalt, encodedKey, ...extra] = encodedHash.split('$');

  if (
    algorithm !== ALGORITHM
    || Number(cost) !== COST
    || Number(blockSize) !== BLOCK_SIZE
    || Number(parallelization) !== PARALLELIZATION
    || !encodedSalt
    || !encodedKey
    || extra.length > 0
  ) {
    return false;
  }

  try {
    const expectedKey = Buffer.from(encodedKey, 'base64url');
    const actualKey = await deriveKey(password, Buffer.from(encodedSalt, 'base64url'));
    return expectedKey.length === actualKey.length && timingSafeEqual(expectedKey, actualKey);
  } catch {
    return false;
  }
}

export async function equalizeUnknownUserPasswordCheck(password: string): Promise<void> {
  await deriveKey(password, UNKNOWN_USER_SALT);
}
