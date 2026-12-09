import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { BannerStoragePort } from './banner-worker.types.js';
import type { SponsorLogoStoragePort } from '../sponsors/sponsor-logo-processing.types.js';

export class FilesystemBannerStorage implements BannerStoragePort, SponsorLogoStoragePort {
  private readonly root: string;
  private readonly baseUrl: string;

  constructor(root: string, publicBaseUrl: string) {
    this.root = resolve(root);
    this.baseUrl = publicBaseUrl.replace(/\/$/u, '');
  }

  async readAsset(assetUrl: string, maximumBytes: number): Promise<Buffer> {
    const prefix = `${this.baseUrl}/`;
    if (!assetUrl.startsWith(prefix)) {
      throw new Error('Only assets from the configured storage origin can be read.');
    }
    const storageKey = decodeURIComponent(assetUrl.slice(prefix.length));
    const path = this.resolveKey(storageKey);
    const metadata = await stat(path);
    if (!metadata.isFile() || metadata.size > maximumBytes) {
      throw new Error('The stored asset is missing or exceeds the size limit.');
    }
    return readFile(path);
  }

  readSource(sourceLocation: string, maximumBytes: number): Promise<Buffer> {
    return this.readAsset(sourceLocation, maximumBytes);
  }

  async writeBanner(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/png';
    cacheControl: string;
  }): Promise<{ publicUrl: string }> {
    return this.write(input.storageKey, input.body);
  }

  writeMaster(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/webp';
    cacheControl: string;
  }): Promise<{ publicUrl: string }> {
    return this.write(input.storageKey, input.body);
  }

  private async write(storageKey: string, body: Buffer): Promise<{ publicUrl: string }> {
    const path = this.resolveKey(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body, { flag: 'wx' }).catch(async (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') throw error;
      await writeFile(path, body);
    });
    return { publicUrl: `${this.baseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}` };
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
