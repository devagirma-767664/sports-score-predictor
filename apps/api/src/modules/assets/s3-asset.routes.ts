import { Router } from 'express';
import type { Request, Response } from 'express';
import { s3Storage } from './asset-storage.module.js';

const maximumPublicAssetBytes = 12 * 1024 * 1024;

export const s3AssetRouter = Router();

s3AssetRouter.get('/{*assetPath}', async (request: Request, response: Response) => {
  if (!s3Storage) return response.status(404).end();
  const assetPath = request.params.assetPath;
  const storageKey = Array.isArray(assetPath) ? assetPath.join('/') : assetPath;
  try {
    const object = await s3Storage.readObject(storageKey, maximumPublicAssetBytes);
    response.setHeader('Content-Type', object.contentType ?? 'application/octet-stream');
    response.setHeader('Cache-Control', object.cacheControl ?? 'public, max-age=31536000, immutable');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return response.send(object.body);
  } catch {
    return response.status(404).end();
  }
});
