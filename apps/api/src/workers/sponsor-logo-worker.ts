import { createSponsorLogoStorage } from '../modules/assets/asset-storage.module.js';
import { SharpSponsorLogoImageProcessor } from '../modules/sponsors/sponsor-logo-image-processor.js';
import { PostgresSponsorLogoProcessingRepository } from '../modules/sponsors/sponsor-logo-processing.repository.js';
import { SponsorLogoProcessingWorker } from '../modules/sponsors/sponsor-logo-processing.worker.js';
import { runWorkerLoop } from './worker-loop.js';

const worker = new SponsorLogoProcessingWorker(
  new PostgresSponsorLogoProcessingRepository(),
  createSponsorLogoStorage(),
  new SharpSponsorLogoImageProcessor(),
);

void runWorkerLoop('sponsor-logo-worker', worker);
