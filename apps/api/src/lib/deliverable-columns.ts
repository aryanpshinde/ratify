import { and, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { deliverables, deliverableVersions } from '../db/schema.js';

export const deliverableColumns = {
  id: deliverables.id,
  projectId: deliverables.projectId,
  createdBy: deliverables.createdBy,
  title: deliverables.title,
  description: deliverables.description,
  status: deliverables.status,
  createdAt: deliverables.createdAt,
  updatedAt: deliverables.updatedAt,
};

export const versionColumns = {
  id: deliverableVersions.id,
  deliverableId: deliverableVersions.deliverableId,
  versionNumber: deliverableVersions.versionNumber,
  externalUrl: deliverableVersions.externalUrl,
  fileName: deliverableVersions.fileName,
  fileSize: deliverableVersions.fileSize,
  mimeType: deliverableVersions.mimeType,
  uploadedBy: deliverableVersions.uploadedBy,
  createdAt: deliverableVersions.createdAt,
};

interface DeliverableListRow {
  id: string;
}

interface DeliverableListVersion {
  deliverableId: string;
}

export function assembleDeliverableList<
  Row extends DeliverableListRow,
  Version extends DeliverableListVersion,
>(
  rows: Row[],
  latestVersions: Version[],
  counts: Map<string, number>,
): (Row & { versionCount: number; latestVersion: Version | null })[] {
  const latestByDeliverable = new Map<string, Version>();
  for (const version of latestVersions) {
    if (!latestByDeliverable.has(version.deliverableId)) {
      latestByDeliverable.set(version.deliverableId, version);
    }
  }

  return rows.map((row) => ({
    ...row,
    versionCount: counts.get(row.id) ?? 0,
    latestVersion: latestByDeliverable.get(row.id) ?? null,
  }));
}

// Fetches only each deliverable's list-relevant rows: one aggregate pass
// for counts/maxima, then the latest version row per deliverable. The full
// version history stays on the detail endpoint.
export async function loadVersionCountsAndLatest(deliverableIds: string[]) {
  if (deliverableIds.length === 0) {
    return { latestVersions: [] as never[], counts: new Map<string, number>() };
  }

  const stats = await db
    .select({
      deliverableId: deliverableVersions.deliverableId,
      count: sql<number>`count(*)::int`,
      maxVersion: sql<number>`max(${deliverableVersions.versionNumber})`,
    })
    .from(deliverableVersions)
    .where(inArray(deliverableVersions.deliverableId, deliverableIds))
    .groupBy(deliverableVersions.deliverableId);

  const counts = new Map(stats.map((s) => [s.deliverableId, s.count]));
  const maxByDeliverable = new Map(stats.map((s) => [s.deliverableId, s.maxVersion]));
  const maxValues = [...new Set(stats.map((s) => s.maxVersion))];

  const candidates = await db
    .select({ ...versionColumns })
    .from(deliverableVersions)
    .where(
      and(
        inArray(deliverableVersions.deliverableId, deliverableIds),
        inArray(deliverableVersions.versionNumber, maxValues),
      ),
    );

  const latestVersions = candidates.filter(
    (v) => maxByDeliverable.get(v.deliverableId) === v.versionNumber,
  );

  return { latestVersions, counts };
}
