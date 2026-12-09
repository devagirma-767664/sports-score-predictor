import type { ErrorRequestHandler } from 'express';
import { ApiError } from './api-error.js';

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const status = error instanceof ApiError ? error.status : 500;

  if (status >= 500) {
    console.error(error);
  }

  response.status(status).json({
    error: {
      code: error instanceof ApiError ? error.code : 'INTERNAL_ERROR',
      message: status >= 500 ? 'An unexpected error occurred.' : error.message,
    },
  });
};

