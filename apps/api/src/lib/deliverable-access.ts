import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { deliverables } from '../db/schema.js';
import { requireProjectAccess } from './access.js';
import { deliverableColumns } from './deliverable-columns.js';

export async function getDeliverableAccess(deliverableId: string, userId: string) {
  const [deliverable] = await db
    .select({ ...deliverableColumns })
    .from(deliverables)
    .where(eq(deliverables.id, deliverableId))
    .limit(1);

  if (!deliverable) {
    return null;
  }

  const access = await requireProjectAccess(db, deliverable.projectId, userId);
  if (!access) {
    return null;
  }

  if (!access.isOwner) {
    return { deliverable, forbidden: true as const };
  }

  return { deliverable, forbidden: false as const };
}
