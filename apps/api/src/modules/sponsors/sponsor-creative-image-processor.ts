import type { SponsorLevel } from '@kickoff/shared';
import sharp from 'sharp';

export interface ProcessedSponsorCreative {
  body: Buffer;
  mimeType: 'image/webp';
  widthPx: number;
  heightPx: number;
}

export class SponsorCreativeValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SponsorCreativeValidationError';
  }
}

export async function processSponsorCreative(source: Buffer, level: SponsorLevel): Promise<ProcessedSponsorCreative> {
  try {
    const input = sharp(source, { failOn: 'error', limitInputPixels: 40_000_000 }).rotate();
    const metadata = await input.metadata();
    if (!metadata.width || !metadata.height || (metadata.pages ?? 1) > 1) {
      throw new SponsorCreativeValidationError('Upload one static banner with readable dimensions.');
    }

    validateSponsorCreativeDimensions(level, metadata.width, metadata.height);
    const output = await input
      .resize({
        width: level === 'silver' ? 600 : 1800,
        height: level === 'silver' ? 1800 : 600,
        fit: 'fill',
        withoutEnlargement: true,
      })
      .webp({ quality: 88, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    return {
      body: output.data,
      mimeType: 'image/webp',
      widthPx: output.info.width,
      heightPx: output.info.height,
    };
  } catch (error) {
    if (error instanceof SponsorCreativeValidationError) throw error;
    throw new SponsorCreativeValidationError('The banner could not be decoded safely.');
  }
}

export function validateSponsorCreativeDimensions(level: SponsorLevel, width: number, height: number): void {
  const ratio = width / height;
  if (level === 'silver') {
    if (width < 400 || height < 1200 || ratio > 0.34 || ratio < 0.326) {
      throw new SponsorCreativeValidationError(
        'Silver artwork must use the exact 1:3 vertical shape, at least 400 × 1200 px.',
      );
    }
    return;
  }

  if (width < 1200 || height < 400 || ratio < 2.98 || ratio > 3.02) {
    throw new SponsorCreativeValidationError(
      `${level === 'title' ? 'Title' : 'Gold'} artwork must use the exact 3:1 horizontal shape, at least 1200 × 400 px.`,
    );
  }
}
