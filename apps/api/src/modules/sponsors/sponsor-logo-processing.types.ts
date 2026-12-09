export interface SponsorLogoProcessingJob {
  logoId: string;
  sponsorId: string;
  originalUrl: string;
  declaredMimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  expectedSizeBytes: number;
  processingAttempt: number;
}

export interface ProcessedSponsorLogoMaster {
  storageKey: string;
  publicUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface SponsorLogoStoragePort {
  readSource(sourceLocation: string, maximumBytes: number): Promise<Buffer>;
  writeMaster(input: {
    storageKey: string;
    body: Buffer;
    contentType: 'image/webp';
    cacheControl: string;
  }): Promise<{ publicUrl: string }>;
}

export interface SponsorLogoImageProcessorPort {
  createMaster(
    source: Buffer,
    declaredMimeType: SponsorLogoProcessingJob['declaredMimeType'],
  ): Promise<{ body: Buffer; widthPx: number; heightPx: number }>;
}

export type SponsorLogoWorkerResult =
  | { kind: 'idle' }
  | { kind: 'ready'; logoId: string }
  | { kind: 'failed'; logoId: string; errorMessage: string };
