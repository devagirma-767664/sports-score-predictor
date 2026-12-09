import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({
  path: fileURLToPath(new URL('../../../../.env', import.meta.url)),
});

const optionalNonEmptyString = z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().min(1).optional(),
);
const optionalUrl = z.preprocess(
  (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().url().optional(),
);
const optionalBoolean = z.preprocess(
  (value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value !== 'string') return undefined;
    if (value.trim().toLowerCase() === 'true') return true;
    if (value.trim().toLowerCase() === 'false') return false;
    return undefined;
  },
  z.boolean().optional(),
);

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().url().transform((value) => new URL(value).origin).default('http://127.0.0.1:5174'),
  DATABASE_URL: optionalUrl,
  REDIS_URL: optionalUrl,
  RATE_LIMIT_KEY_SECRET: z.preprocess(
    (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().min(32).optional(),
  ),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(3).default(0),
  STAFF_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(300).max(3_600).default(900),
  STAFF_REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().min(86_400).max(2_592_000).default(604_800),
  PHONE_HASH_SECRET: z.preprocess(
    (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().min(32).optional(),
  ),
  PHONE_ENCRYPTION_KEY: optionalNonEmptyString,
  SPONSOR_EVENT_SECRET: z.preprocess(
    (value) => typeof value === 'string' && value.trim() === '' ? undefined : value,
    z.string().min(32).optional(),
  ),
  ASSET_STORAGE_BACKEND: z.enum(['filesystem', 's3']).default('filesystem'),
  ASSET_STORAGE_DIRECTORY: optionalNonEmptyString,
  PUBLIC_ASSET_BASE_URL: optionalUrl,
  S3_BUCKET: optionalNonEmptyString,
  AWS_ACCESS_KEY_ID: optionalNonEmptyString,
  AWS_SECRET_ACCESS_KEY: optionalNonEmptyString,
  AWS_REGION: optionalNonEmptyString,
  AWS_ENDPOINT_URL_S3: optionalUrl,
  AWS_S3_FORCE_PATH_STYLE: optionalBoolean.default(true),
  BANNER_FONT_FILE: optionalNonEmptyString,
  FOOTBALL_DATA_API_KEY: optionalNonEmptyString,
  FOOTBALL_DATA_BASE_URL: z.string().url().default('https://api.football-data.org/v4'),
  FIXTURE_SYNC_INTERVAL_SECONDS: z.coerce.number().int().min(300).default(21_600),
  MATCH_AUTOMATION_POLL_INTERVAL_SECONDS: z.coerce.number().int().min(5).default(15),
  MATCH_LIVE_REFRESH_SECONDS: z.coerce.number().int().min(15).default(45),
  MATCH_SCHEDULED_REFRESH_SECONDS: z.coerce.number().int().min(60).default(900),
});

// Render and similar hosts assign PORT; keep API_PORT for local development.
export const env = environmentSchema.parse({
  ...process.env,
  API_PORT: process.env.PORT ?? process.env.API_PORT,
});

if (env.NODE_ENV === 'production') {
  const required = [
    ['DATABASE_URL', env.DATABASE_URL],
    ['REDIS_URL', env.REDIS_URL],
    ['RATE_LIMIT_KEY_SECRET', env.RATE_LIMIT_KEY_SECRET],
    ['PHONE_HASH_SECRET', env.PHONE_HASH_SECRET],
    ['PHONE_ENCRYPTION_KEY', env.PHONE_ENCRYPTION_KEY],
    ['SPONSOR_EVENT_SECRET', env.SPONSOR_EVENT_SECRET],
    ['PUBLIC_ASSET_BASE_URL', env.PUBLIC_ASSET_BASE_URL],
  ] as const;
  const assetStorageRequirements = env.ASSET_STORAGE_BACKEND === 's3'
    ? [
      ['S3_BUCKET', env.S3_BUCKET],
      ['AWS_ACCESS_KEY_ID', env.AWS_ACCESS_KEY_ID],
      ['AWS_SECRET_ACCESS_KEY', env.AWS_SECRET_ACCESS_KEY],
      ['AWS_REGION', env.AWS_REGION],
      ['AWS_ENDPOINT_URL_S3', env.AWS_ENDPOINT_URL_S3],
    ] as const
    : [['ASSET_STORAGE_DIRECTORY', env.ASSET_STORAGE_DIRECTORY]] as const;
  const missing = [...required, ...assetStorageRequirements]
    .filter(([, value]) => !value)
    .map(([key]) => key);
  if (missing.length > 0) {
    throw new Error(`Production configuration is missing: ${missing.join(', ')}.`);
  }
  if (new URL(env.CORS_ORIGIN).protocol !== 'https:' || new URL(env.PUBLIC_ASSET_BASE_URL!).protocol !== 'https:') {
    throw new Error('Production CORS_ORIGIN and PUBLIC_ASSET_BASE_URL must use HTTPS.');
  }
  if (Buffer.from(env.PHONE_ENCRYPTION_KEY!, 'base64').length !== 32) {
    throw new Error('PHONE_ENCRYPTION_KEY must be a base64-encoded 32-byte key in production.');
  }
}

export function requireDatabaseUrl(): string {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required for this operation.');
  }

  return env.DATABASE_URL;
}

export function requirePhoneHashSecret(): string {
  if (!env.PHONE_HASH_SECRET) {
    throw new Error('PHONE_HASH_SECRET is required for guest predictions.');
  }
  return env.PHONE_HASH_SECRET;
}

export function requirePhoneEncryptionKey(): string {
  if (!env.PHONE_ENCRYPTION_KEY) {
    throw new Error('PHONE_ENCRYPTION_KEY is required for guest predictions.');
  }
  return env.PHONE_ENCRYPTION_KEY;
}

export function requireSponsorEventSecret(): string {
  if (!env.SPONSOR_EVENT_SECRET) {
    throw new Error('SPONSOR_EVENT_SECRET is required for public sponsor placements.');
  }
  return env.SPONSOR_EVENT_SECRET;
}

export function requireAssetStorageDirectory(): string {
  if (!env.ASSET_STORAGE_DIRECTORY) {
    throw new Error('ASSET_STORAGE_DIRECTORY is required for media workers.');
  }
  return env.ASSET_STORAGE_DIRECTORY;
}

export function requirePublicAssetBaseUrl(): string {
  if (!env.PUBLIC_ASSET_BASE_URL) {
    throw new Error('PUBLIC_ASSET_BASE_URL is required for media workers.');
  }
  return env.PUBLIC_ASSET_BASE_URL;
}

export function requireBannerFontFile(): string {
  if (!env.BANNER_FONT_FILE) {
    throw new Error('BANNER_FONT_FILE is required for the banner worker.');
  }
  return env.BANNER_FONT_FILE;
}

export function requireFootballDataApiKey(): string {
  if (!env.FOOTBALL_DATA_API_KEY) {
    throw new Error('FOOTBALL_DATA_API_KEY is required for fixture and result automation.');
  }
  return env.FOOTBALL_DATA_API_KEY;
}

