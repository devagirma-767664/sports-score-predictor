import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { SponsorLogoProcessingJob } from './sponsor-logo-processing.types.js';

export interface StoredSponsorLogoSource {
  storageKey: string;
  publicUrl: string;
}

export interface SponsorLogoSourceStoragePort {
  storeSource(input: {
    sponsorId: string;
    mimeType: SponsorLogoProcessingJob['declaredMimeType'];
    body: Buffer;
  }): Promise<StoredSponsorLogoSource>;
  removeSource(storageKey: string): Promise<void>;
  storeCampaignCreative(input: {
    campaignId: string;
    body: Buffer;
  }): Promise<StoredSponsorLogoSource>;
  storePromotionCreative(input: {
    sponsorId: string;
    body: Buffer;
  }): Promise<StoredSponsorLogoSource>;
}

const extensions: Record<SponsorLogoProcessingJob['declaredMimeType'], string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export class FilesystemSponsorLogoSourceStorage implements SponsorLogoSourceStoragePort {
  private readonly root: string;
  private readonly baseUrl: string;

  constructor(root: string, publicBaseUrl: string) {
    this.root = resolve(root);
    this.baseUrl = publicBaseUrl.replace(/\/$/u, '');
  }

  async storeSource(input: {
    sponsorId: string;
    mimeType: SponsorLogoProcessingJob['declaredMimeType'];
    body: Buffer;
  }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-uploads/${input.sponsorId}/${randomUUID()}.${extensions[input.mimeType]}`;
    const path = this.resolveKey(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body, { flag: 'wx' });
    return {
      storageKey,
      publicUrl: `${this.baseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}`,
    };
  }

  async removeSource(storageKey: string): Promise<void> {
    await unlink(this.resolveKey(storageKey)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  async storeCampaignCreative(input: {
    campaignId: string;
    body: Buffer;
  }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-creatives/${input.campaignId}/${randomUUID()}.webp`;
    const path = this.resolveKey(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body, { flag: 'wx' });
    return {
      storageKey,
      publicUrl: `${this.baseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}`,
    };
  }

  async storePromotionCreative(input: {
    sponsorId: string;
    body: Buffer;
  }): Promise<StoredSponsorLogoSource> {
    const storageKey = `sponsor-profile-creatives/${input.sponsorId}/${randomUUID()}.webp`;
    const path = this.resolveKey(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body, { flag: 'wx' });
    return {
      storageKey,
      publicUrl: `${this.baseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}`,
    };
  }

  private resolveKey(storageKey: string): string {
    if (!storageKey || isAbsolute(storageKey) || storageKey.includes('..')) {
      throw new Error('The storage key is invalid.');
    }
    const path = resolve(this.root, ...storageKey.split('/'));
    const pathRelativeToRoot = relative(this.root, path);
    if (pathRelativeToRoot.startsWith(`..${sep}`) || pathRelativeToRoot === '..') {
      throw new Error('The storage key leaves the configured root.');
    }
    return path;
  }
}
