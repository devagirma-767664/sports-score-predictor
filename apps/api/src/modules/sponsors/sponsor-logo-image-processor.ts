import sharp from 'sharp';
import type {
  SponsorLogoImageProcessorPort,
  SponsorLogoProcessingJob,
} from './sponsor-logo-processing.types.js';

const maximumInputPixels = 40_000_000;
const masterMaximumDimension = 1024;

export class SponsorLogoProcessingError extends Error {
  constructor(public readonly safeMessage: string) {
    super(safeMessage);
    this.name = 'SponsorLogoProcessingError';
  }
}

export function detectSponsorLogoMimeType(source: Buffer): SponsorLogoProcessingJob['declaredMimeType'] | null {
  if (
    source.length >= 8
    && source.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) return 'image/png';
  if (source.length >= 3 && source[0] === 0xff && source[1] === 0xd8 && source[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    source.length >= 12
    && source.subarray(0, 4).toString('ascii') === 'RIFF'
    && source.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
}

export class SharpSponsorLogoImageProcessor implements SponsorLogoImageProcessorPort {
  async createMaster(
    source: Buffer,
    declaredMimeType: SponsorLogoProcessingJob['declaredMimeType'],
  ): Promise<{ body: Buffer; widthPx: number; heightPx: number }> {
    if (detectSponsorLogoMimeType(source) !== declaredMimeType) {
      throw new SponsorLogoProcessingError('The logo content does not match its declared image format.');
    }

    try {
      const input = sharp(source, {
        animated: false,
        failOn: 'warning',
        limitInputPixels: maximumInputPixels,
      });
      const metadata = await input.metadata();
      if (!metadata.width || !metadata.height) {
        throw new SponsorLogoProcessingError('The logo dimensions could not be read.');
      }
      if ((metadata.pages ?? 1) > 1) {
        throw new SponsorLogoProcessingError('Animated logos are not supported. Upload a static image.');
      }

      const result = await input
        .rotate()
        .resize({
          width: masterMaximumDimension,
          height: masterMaximumDimension,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 90, alphaQuality: 100, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      if (result.info.width > masterMaximumDimension || result.info.height > masterMaximumDimension) {
        throw new SponsorLogoProcessingError('The normalized logo exceeds the master size limit.');
      }
      return {
        body: result.data,
        widthPx: result.info.width,
        heightPx: result.info.height,
      };
    } catch (error) {
      if (error instanceof SponsorLogoProcessingError) throw error;
      throw new SponsorLogoProcessingError('The logo could not be decoded safely.');
    }
  }
}
