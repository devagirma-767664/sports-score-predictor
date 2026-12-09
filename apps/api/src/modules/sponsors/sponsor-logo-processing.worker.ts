import { sponsorLogoUploadPolicy } from './admin-sponsor-input.js';
import { SponsorLogoProcessingError } from './sponsor-logo-image-processor.js';
import type { SponsorLogoProcessingRepository } from './sponsor-logo-processing.repository.js';
import type {
  SponsorLogoImageProcessorPort,
  SponsorLogoStoragePort,
  SponsorLogoWorkerResult,
} from './sponsor-logo-processing.types.js';

const processedLogoCacheControl = 'public, max-age=31536000, immutable';

export class SponsorLogoProcessingWorker {
  constructor(
    private readonly repository: SponsorLogoProcessingRepository,
    private readonly storage: SponsorLogoStoragePort,
    private readonly imageProcessor: SponsorLogoImageProcessorPort,
  ) {}

  async runOnce(): Promise<SponsorLogoWorkerResult> {
    const job = await this.repository.claimNext();
    if (!job) return { kind: 'idle' };

    try {
      let source: Buffer;
      try {
        source = await this.storage.readSource(
          job.originalUrl,
          sponsorLogoUploadPolicy.maximumBytes + 1,
        );
      } catch {
        throw new SponsorLogoProcessingError('The stored logo source could not be read.');
      }
      if (source.length > sponsorLogoUploadPolicy.maximumBytes) {
        throw new SponsorLogoProcessingError('The logo exceeds the 5 MiB source limit.');
      }
      if (source.length !== job.expectedSizeBytes) {
        throw new SponsorLogoProcessingError('The stored logo size does not match the registered upload.');
      }

      const processed = await this.imageProcessor.createMaster(source, job.declaredMimeType);
      const storageKey = createSponsorLogoMasterKey(job.sponsorId, job.logoId);
      let stored: { publicUrl: string };
      try {
        stored = await this.storage.writeMaster({
          storageKey,
          body: processed.body,
          contentType: 'image/webp',
          cacheControl: processedLogoCacheControl,
        });
      } catch {
        throw new SponsorLogoProcessingError('The normalized logo could not be stored.');
      }

      const markedReady = await this.repository.markReady(job.logoId, {
        storageKey,
        publicUrl: stored.publicUrl,
        widthPx: processed.widthPx,
        heightPx: processed.heightPx,
      });
      if (!markedReady) throw new Error('The claimed sponsor logo changed before completion.');
      return { kind: 'ready', logoId: job.logoId };
    } catch (error) {
      const errorMessage = error instanceof SponsorLogoProcessingError
        ? error.safeMessage
        : 'Logo processing failed because the claimed job changed. Retry the upload.';
      const markedFailed = await this.repository.markFailed(job.logoId, errorMessage.slice(0, 500));
      if (!markedFailed) throw error;
      return { kind: 'failed', logoId: job.logoId, errorMessage };
    }
  }
}

export function createSponsorLogoMasterKey(sponsorId: string, logoId: string): string {
  return `sponsors/${sponsorId}/logos/${logoId}/master-v1.webp`;
}
