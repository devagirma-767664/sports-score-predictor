import { bootstrapAdmin, bootstrapAdminInputSchema } from '../src/modules/auth/admin-bootstrap.js';
import { getPool } from '../src/db/pool.js';

async function readStandardInput(): Promise<string> {
  const canHideTtyInput = process.stdin.isTTY && typeof process.stdin.setRawMode === 'function';
  if (canHideTtyInput) process.stdin.setRawMode(true);

  return new Promise((resolve, reject) => {
    let input = '';
    process.stdin.setEncoding('utf8');

    const finish = () => {
      cleanup();
      resolve(input.trim());
    };
    const cleanup = () => {
      process.stdin.off('data', onData);
      process.stdin.off('end', finish);
      process.stdin.off('error', reject);
      if (canHideTtyInput) process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    const onData = (chunk: string) => {
      if (chunk.includes('\u0003')) {
        cleanup();
        reject(new Error('Administrator bootstrap cancelled.'));
        return;
      }
      input += chunk;
      const lineBreak = input.search(/[\r\n]/);
      if (lineBreak >= 0) {
        input = input.slice(0, lineBreak);
        finish();
      }
    };

    process.stdin.on('data', onData);
    process.stdin.on('end', finish);
    process.stdin.on('error', reject);
  });
}

async function run(): Promise<void> {
  if (process.stdin.isTTY) {
    process.stderr.write('Ready for admin bootstrap JSON on stdin (input is hidden).\n');
  }

  const raw = await readStandardInput();
  let candidate: unknown;
  try {
    candidate = JSON.parse(raw);
  } catch {
    throw new Error('Admin bootstrap input must be one JSON object on stdin.');
  }
  const input = bootstrapAdminInputSchema.parse(candidate);
  const result = await bootstrapAdmin(input);
  process.stdout.write(
    `Administrator account ${result.created ? 'created' : 'updated'} securely (${result.role}, ${result.status}).\n`,
  );
}

run()
  .catch((error: unknown) => {
    console.error('Administrator bootstrap failed.', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPool().end();
  });
