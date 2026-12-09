import { staffAuthService } from '../auth/auth.module.js';
import { PostgresOperationsRepository } from './operations.repository.js';
import { createAdminOperationsRouter } from './operations.routes.js';
import { OperationsService } from './operations.service.js';

const service = new OperationsService(new PostgresOperationsRepository());
export const adminOperationsRouter = createAdminOperationsRouter(service, staffAuthService);
