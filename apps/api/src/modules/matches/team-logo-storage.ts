import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export const teamLogoMimeTypes = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type TeamLogoMimeType = typeof teamLogoMimeTypes[number];

const extensions: Record<TeamLogoMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

export interface TeamLogoStoragePort {
  store(input: { mimeType: TeamLogoMimeType; body: Buffer }): Promise<{ publicUrl: string }>;
}

export class FilesystemTeamLogoStorage implements TeamLogoStoragePort {
  private readonly root: string;
  private readonly baseUrl: string;

  constructor(root: string, publicBaseUrl: string) {
    this.root = resolve(root);
    this.baseUrl = publicBaseUrl.replace(/\/$/u, '');
  }

  async store(input: { mimeType: TeamLogoMimeType; body: Buffer }): Promise<{ publicUrl: string }> {
    const storageKey = `team-uploads/${randomUUID()}.${extensions[input.mimeType]}`;
    const path = this.resolveKey(storageKey);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, input.body, { flag: 'wx' });
    return { publicUrl: `${this.baseUrl}/${storageKey.split('/').map(encodeURIComponent).join('/')}` };
  }

  private resolveKey(storageKey: string): string {
    if (!storageKey || isAbsolute(storageKey) || storageKey.includes('..')) throw new Error('Invalid team logo key.');
    const path = resolve(this.root, ...storageKey.split('/'));
    const pathRelativeToRoot = relative(this.root, path);
    if (pathRelativeToRoot.startsWith(`..${sep}`) || pathRelativeToRoot === '..') {
      throw new Error('The team logo key leaves the configured root.');
    }
    return path;
  }
}
