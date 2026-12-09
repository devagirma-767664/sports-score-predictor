import { z } from 'zod';
import { scoreSchema } from './scoring.js';

export const guestPredictionInputSchema = z.object({
  participantName: z.string()
    .trim()
    .min(2)
    .max(80)
    .refine((value) => !/[\u0000-\u001F\u007F]/u.test(value), 'Name contains unsupported characters.'),
  phoneNumber: z.string().trim().min(7).max(32),
  homeScore: scoreSchema,
  awayScore: scoreSchema,
  acceptedRulesVersion: z.string().trim().min(1).max(40),
  acceptedPrivacyVersion: z.string().trim().min(1).max(40),
}).strict();

export type GuestPredictionInput = z.infer<typeof guestPredictionInputSchema>;

