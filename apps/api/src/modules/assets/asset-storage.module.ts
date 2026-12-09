import { env, requireAssetStorageDirectory, requirePublicAssetBaseUrl } from '../../config/env.js';
import { FilesystemBannerStorage } from '../banners/filesystem-banner-storage.js';
import type { BannerStoragePort } from '../banners/banner-worker.types.js';
import { FilesystemTeamLogoStorage } from '../matches/team-logo-storage.js';
import type { TeamLogoStoragePort } from '../matches/team-logo-storage.js';
import type { SponsorLogoStoragePort } from '../sponsors/sponsor-logo-processing.types.js';
import {
  FilesystemSponsorLogoSourceStorage,
  type SponsorLogoSourceStoragePort,
} from '../sponsors/sponsor-logo-source-storage.js';
import { S3ObjectStorage } from './s3-object-storage.js';

const s3Storage = env.ASSET_STORAGE_BACKEND === 's3'
  ? new S3ObjectStorage({
    bucket: env.S3_BUCKET!,
    region: env.AWS_REGION!,
    endpoint: env.AWS_ENDPOINT_URL_S3!,
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
    forcePathStyle: env.AWS_S3_FORCE_PATH_STYLE,
    publicBaseUrl: requirePublicAssetBaseUrl(),
  })
  : null;

export function createBannerStorage(): BannerStoragePort {
  return s3Storage ?? new FilesystemBannerStorage(
    requireAssetStorageDirectory(),
    requirePublicAssetBaseUrl(),
  );
}

export function createSponsorLogoStorage(): SponsorLogoStoragePort {
  return s3Storage ?? new FilesystemBannerStorage(
    requireAssetStorageDirectory(),
    requirePublicAssetBaseUrl(),
  );
}

export function createSponsorLogoSourceStorage(): SponsorLogoSourceStoragePort {
  return s3Storage ?? new FilesystemSponsorLogoSourceStorage(
    requireAssetStorageDirectory(),
    requirePublicAssetBaseUrl(),
  );
}

export function createTeamLogoStorage(): TeamLogoStoragePort {
  return s3Storage ?? new FilesystemTeamLogoStorage(
    requireAssetStorageDirectory(),
    requirePublicAssetBaseUrl(),
  );
}

export { s3Storage };
