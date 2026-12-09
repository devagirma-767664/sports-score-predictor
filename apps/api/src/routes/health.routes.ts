import { Router } from 'express';
import { getPool } from '../db/pool.js';

export const healthRouter = Router();

healthRouter.get('/', async (_request, response) => {
  try {
    await getPool().query('SELECT 1');
    response.status(200).json({
      data: {
        status: 'ok',
        service: 'kickoff-api',
        database: 'connected',
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    response.status(503).json({
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'The API is running, but its database is unavailable.',
      },
    });
  }
});

