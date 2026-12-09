export interface OneShotWorker<T> {
  runOnce(): Promise<T & { kind: string }>;
}

export async function runWorkerLoop<T>(
  name: string,
  worker: OneShotWorker<T>,
  pollIntervalMs = 1_000,
): Promise<void> {
  let stopping = false;
  const stop = () => { stopping = true; };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  console.info(`${name} started.`);
  while (!stopping) {
    try {
      const result = await worker.runOnce();
      if (result.kind !== 'idle') console.info(`${name}: ${result.kind}`);
    } catch (error) {
      console.error(`${name} iteration failed.`, error);
    }
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  console.info(`${name} stopped.`);
}
