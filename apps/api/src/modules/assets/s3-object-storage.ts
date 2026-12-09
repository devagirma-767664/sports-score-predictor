import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import type { BannerStoragePort } from '../banners/banner-worker.types.js';
import type { TeamLogoMimeType, TeamLogoStoragePort } from '../matches/team-logo-storage.js';
import type { SponsorLogoStoragePort } from '../sponsors/sponsor-logo-processing.types.js';
import type {
  SponsorLogoSourceStoragePort,
  StoredSponsorLogoSource,
} from '../sponsors/sponsor-logo-source-storage.js';

const sourceExtensions: Record<'image/png' | 'image/jpeg' | 'image/webp', string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export interface S3ObjectStorageOptions {
  bucket: string;
  region: string;
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  publicBaseUrl: string;
}

export interface StoredObject {
  body: Buffer;
  contentType?: string;
  cacheControl?: string;
}

/**
 * Private S3-compatible media store. Public clients continue to use the API's
 * `/assets` URL; the bucket is never made readable from the internet.
 */
export class S3ObjectStorage implements
  BannerStoragePort,
  SponsorLogoStoragePort,
  SponsorLogoSourceStoragePort,
  TeamLogoStoragePort {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor(options: S3ObjectStorageOptions) {
    this.bucket = options.bucket;
    this.publicBaseUrl = options.publicBaseUrl.replace(/\/$/u, '');
    this.client = new S3Client({
      region: options.region,
      endpoint: options.endpoint,
      forcePathStyle: options.forcePathStyle,
      credentials: {
        accessKeyId: options.accessKeyId,
        secretAccessKey: options.secretAccessKey,
      },
    });
  }

  async readAsset(assetUrl: string, maximumBytes: number): Promise<Buffer> {
    return (await this.readObject(this.keyFromPublicUrl(assetUrl), maximumBytes)).body;
  }

  readSource(sourceLocation: string, maximumBytes: number): Promise<Buffer> {
    return this.readAsset(sourceLocation, maximumBytes);
  }

  async readObject(storageKey: string, maximumBytes: number): Promise<StoredObject> {
    const key = validateStorageKey(storageKey);
    const response = await this.client.send(new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
    }));
    if (!response.Body) throw new Error('The stored object has no body.');
    if (response.ContentLength !== undefined && response.ContentLength > maximumBytes) {
      throw new Error('The stored asset exceeds the size limit.');
    }

    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of response.Body as AsyncIterable<Uint8Array | string>) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += buffer.length;
      if (length > maximumBytes) throw new Error('The stored asset exceeds the size limit.');
      chunks.push(buffer);
    }
    return {
      body: Buffer.concat(chunks),
      contentType: response.ContentType,
      cacheControl: response.CacheControl,
    };
  }

  async writeBanner(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/png';
    cacheControl: string;
  }): Promise<{ publicUrl: string }> {
    return this.write(input);
  }

  async writeMaster(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/webp';
    cacheControl: string;
  }): Promise<{ publicUrl: string }> {
    return this.write(input);
  }

  async storeSource(input: {
    sponsorId: string;
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
    body: Buffer;
  }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-uploads/${input.sponsorId}/${randomUUID()}.${sourceExtensions[input.mimeType]}`;
    return {
      storageKey,
      publicUrl: (await this.write({
        storageKey,
        body: input.body,
        contentType: input.mimeType,
        cacheControl: 'private, max-age=0',
      })).publicUrl,
    };
  }

  async removeSource(storageKey: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({
      Bucket: this.bucket,
      Key: validateStorageKey(storageKey),
    }));
  }

  async storeCampaignCreative(input: { campaignId: string; body: Buffer }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-creatives/${input.campaignId}/${randomUUID()}.webp`;
    return this.storeWebp(storageKey, input.body);
  }

  async storePromotionCreative(input: { sponsorId: string; body: Buffer }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-profile-creatives/${input.sponsorId}/${randomUUID()}.webp`;
    return this.storeWebp(storageKey, input.body);
  }

  async store(input: { mimeType: TeamLogoMimeType; body: Buffer }): Promise<{ publicUrl: string }> {
    const storageKey = `team-uploads/${randomUUID()}.${sourceExtensions[input.mimeType]}`;
    return this.write({
      storageKey,
      body: input.body,
      contentType: input.mimeType,
      cacheControl: 'public, max-age=31536000, immutable',
    });
  }

  private async storeWebp(storageKey: string, body: Buffer): Promise<StoredSponsorLogoSource> {
    return {
      storageKey,
      publicUrl: (await this.write({
        storageKey,
        body,
        contentType: 'image/webp',
        cacheControl: 'public, max-age=31536000, immutable',
      })).publicUrl,
    };
  }

  private async write(input: {
    storageKey: string;
    body: Buffer;
    contentType: string;
    cacheControl: string;
  }): Promise<{ publicUrl: string }> {
    const storageKey = validateStorageKey(input.storageKey);
    await this.client.send(new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      Body: input.body,
      ContentType: input.contentType,
      CacheControl: input.cacheControl,
    }));
    return { publicUrl: this.publicUrlFor(storageKey) };
  }

  private keyFromPublicUrl(assetUrl: string): string {
    const prefix = `${this.publicBaseUrl}/`;
    if (!assetUrl.startsWith(prefix)) throw new Error('Only assets from the configured storage origin can be read.');
    return validateStorageKey(assetUrl.slice(prefix.length).split('/').map(decodeURIComponent).join('/'));
  }

  private publicUrlFor(storageKey: string): string {
    return `${this.publicBaseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}`;
  }
}

function validateStorageKey(storageKey: string): string {
  if (!storageKey || storageKey.startsWith('/') || storageKey.includes('..') || storageKey.includes('\\')) {
    throw new Error('The storage key is invalid.');
  }
  return storageKey;
}
