import * as z from 'zod';
import { emailSchema } from './common.js';

export const createInvitationSchema = z.object({
  email: emailSchema,
});

export const invitationResponseSchema = z.object({
  id: z.uuid(),
  projectId: z.uuid(),
  email: z.email(),
  expiresAt: z.iso.datetime(),
  invitedBy: z.uuid().nullable(),
  acceptedAt: z.iso.datetime().nullable(),
  revokedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

// The raw token is returned exactly once, in the create response. At rest
// only its sha256 hash is stored, and list responses never include it.
export const createdInvitationResponseSchema = invitationResponseSchema.extend({
  token: z.string().min(64).max(255),
});

export const invitationPreviewSchema = z.object({
  email: z.email(),
  expiresAt: z.iso.datetime(),
  projectId: z.uuid(),
  projectTitle: z.string(),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
export type InvitationResponse = z.infer<typeof invitationResponseSchema>;
export type CreatedInvitationResponse = z.infer<typeof createdInvitationResponseSchema>;
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;
