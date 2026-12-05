import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../../src/db/index.js';
import { invitations } from '../../src/db/schema.js';
import {
  acceptInvitation,
  addLinkVersion,
  call,
  cleanupRegisteredSessions,
  closeDatabase,
  createClient,
  createDeliverable,
  createInvitation,
  createProject,
  createSession,
  submitDeliverable,
  type Session,
} from './helpers.js';

interface Fixture {
  admin: Session;
  client: Session;
  projectId: string;
}

let fixture: Fixture;

async function makeSubmitted(title: string): Promise<{ id: string; versionId: string }> {
  const id = await createDeliverable(fixture.admin, fixture.projectId, title);
  const versionId = await addLinkVersion(fixture.admin, id, 'https://example.com/spec');
  await submitDeliverable(fixture.admin, id);
  return { id, versionId };
}

beforeAll(async () => {
  const admin = await createSession('fixadmin');
  const client = await createSession('fixclient');
  const clientId = await createClient(admin, client.email);
  const projectId = await createProject(admin, clientId, 'Fixes project');
  const { token } = await createInvitation(admin, projectId, client.email);
  expect((await acceptInvitation(client, token)).httpStatus).toBe(200);
  fixture = { admin, client, projectId };
});

afterAll(async () => {
  await cleanupRegisteredSessions();
  await closeDatabase();
});

describe('deliverable lifecycle fixes', () => {
  it('refuses to submit a deliverable that has no versions', async () => {
    const id = await createDeliverable(fixture.admin, fixture.projectId, 'Empty deliverable');
    const res = await call(
      `/api/deliverables/${id}/submit`,
      { method: 'POST' },
      fixture.admin.cookie,
    );
    expect(res.httpStatus).toBe(400);
  });

  it('refuses to patch or delete an approved deliverable', async () => {
    const { id } = await makeSubmitted('Lock guard deliverable');
    const approve = await call(
      `/api/portal/deliverables/${id}/approve`,
      { method: 'POST', body: JSON.stringify({ note: 'looks good' }) },
      fixture.client.cookie,
    );
    expect(approve.httpStatus).toBe(200);

    const patch = await call(
      `/api/deliverables/${id}`,
      { method: 'PATCH', body: JSON.stringify({ title: 'sneaky rename' }) },
      fixture.admin.cookie,
    );
    expect(patch.httpStatus).toBe(403);

    const del = await call(`/api/deliverables/${id}`, { method: 'DELETE' }, fixture.admin.cookie);
    expect(del.httpStatus).toBe(403);
  });

  it('never lets a concurrent approve and delete both win', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id } = await makeSubmitted(`Race deliverable ${i}`);
      const [approve, del] = await Promise.all([
        call(
          `/api/portal/deliverables/${id}/approve`,
          { method: 'POST', body: JSON.stringify({ note: 'race approve' }) },
          fixture.client.cookie,
        ),
        call(`/api/deliverables/${id}`, { method: 'DELETE' }, fixture.admin.cookie),
      ]);
      expect(
        approve.httpStatus === 200 && del.httpStatus === 200,
        `iteration ${i}: approve=${approve.httpStatus} delete=${del.httpStatus}`,
      ).toBe(false);
    }
  });

  it('refuses client feedback after the decision', async () => {
    const { id, versionId } = await makeSubmitted('Feedback gate deliverable');
    await call(
      `/api/portal/deliverables/${id}/approve`,
      { method: 'POST', body: JSON.stringify({ note: 'done' }) },
      fixture.client.cookie,
    );
    const res = await call(
      `/api/deliverables/${id}/feedback`,
      { method: 'POST', body: JSON.stringify({ versionId, body: 'too late' }) },
      fixture.client.cookie,
    );
    expect(res.httpStatus).toBe(403);
  });
});

describe('remaining audit fixes', () => {
  it('hides link-vs-file existence from outsiders on version download', async () => {
    const outsider = await createSession('fixoutsider');
    const { id } = await makeSubmitted('Download oracle deliverable');
    const versions = await call(
      `/api/projects/${fixture.projectId}/deliverables`,
      {},
      fixture.admin.cookie,
    );
    const list = versions.body.data as Array<{ id: string }>;
    expect(list.some((d) => d.id === id)).toBe(true);

    const detail = await call(`/api/deliverables/${id}`, {}, fixture.admin.cookie);
    const versionId = (detail.body.data as { versions: Array<{ id: string }> }).versions[0]?.id;
    expect(versionId).toBeTruthy();

    const res = await call(`/api/versions/${versionId}/download`, {}, outsider.cookie);
    expect(res.httpStatus).toBe(404);
  });

  it('returns 409 (not 500) when concurrent client email updates collide', async () => {
    for (let i = 0; i < 3; i += 1) {
      const a = await createClient(fixture.admin, `racea${i}@example.com`);
      const b = await createClient(fixture.admin, `raceb${i}@example.com`);
      const target = `winner${i}@example.com`;
      const [ra, rb] = await Promise.all([
        call(
          `/api/clients/${a}`,
          { method: 'PATCH', body: JSON.stringify({ email: target }) },
          fixture.admin.cookie,
        ),
        call(
          `/api/clients/${b}`,
          { method: 'PATCH', body: JSON.stringify({ email: target }) },
          fixture.admin.cookie,
        ),
      ]);
      const statuses = [ra.httpStatus, rb.httpStatus].sort();
      expect(statuses, `iteration ${i}: ${ra.httpStatus}/${rb.httpStatus}`).toEqual([200, 409]);
    }
  });

  it('logs exactly the applied project status change', async () => {
    const res = await call(
      `/api/projects/${fixture.projectId}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'in_progress' }) },
      fixture.admin.cookie,
    );
    expect(res.httpStatus).toBe(200);

    const feed = await call(
      `/api/portal/projects/${fixture.projectId}/activity?limit=50`,
      {},
      fixture.admin.cookie,
    );
    expect(feed.httpStatus).toBe(200);
    const items = (feed.body.data as { items: Array<{ action: string }> }).items;
    const changes = items.filter((item) => item.action === 'project_status_changed');
    expect(changes.length).toBeGreaterThanOrEqual(1);
  });
});

describe('portal activity privacy', () => {
  it('hides draft creation/upload and shows the decision note', async () => {
    const id = await createDeliverable(fixture.admin, fixture.projectId, 'Activity privacy');
    await addLinkVersion(fixture.admin, id, 'https://example.com/activity-spec');
    await submitDeliverable(fixture.admin, id);

    const reject = await call(
      `/api/portal/deliverables/${id}/reject`,
      { method: 'POST', body: JSON.stringify({ note: 'hero needs contrast' }) },
      fixture.client.cookie,
    );
    expect(reject.httpStatus).toBe(200);

    const feed = await call(
      `/api/portal/projects/${fixture.projectId}/activity?limit=50`,
      {},
      fixture.client.cookie,
    );
    expect(feed.httpStatus).toBe(200);
    const items = (feed.body.data as { items: Array<{ action: string; metadata: unknown }> }).items;
    const actions = items.map((item) => item.action);
    expect(actions).not.toContain('deliverable_created');
    expect(actions).not.toContain('version_uploaded');

    const decision = items.find((item) => item.action === 'deliverable_rejected');
    expect(decision).toBeTruthy();
    expect((decision?.metadata as { note?: string } | null)?.note).toBe('hero needs contrast');
  });
});

describe('invitation token storage', () => {
  it('stores only the hash and never lists the raw token', async () => {
    const invitee = await createSession('fixinvitee');
    const clientId = await createClient(fixture.admin, invitee.email);
    const projectId = await createProject(fixture.admin, clientId, 'Token storage project');
    const invitation = await createInvitation(fixture.admin, projectId, invitee.email);

    const rows = await db.select().from(invitations).where(eq(invitations.id, invitation.id));
    expect(rows).toHaveLength(1);
    const expectedHash = createHash('sha256').update(invitation.token).digest('hex');
    expect(rows[0]?.token).toBe(expectedHash);
    expect(rows[0]?.token).not.toBe(invitation.token);

    const list = await call(`/api/projects/${projectId}/invitations`, {}, fixture.admin.cookie);
    expect(list.httpStatus).toBe(200);
    const listItems = list.body.data as Array<Record<string, unknown>>;
    for (const item of listItems) {
      expect(item.token ?? null).toBeNull();
    }
    expect(JSON.stringify(list.raw)).not.toContain(invitation.token);

    const preview = await call(`/api/invitations/${invitation.token}`);
    expect(preview.httpStatus).toBe(200);
  });
});

describe('review fixes round 2', () => {
  it('keys the preview limiter on the trusted IP, not client-supplied XFF entries', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 15; i += 1) {
      const res = await call(`/api/invitations/${'e'.repeat(64)}`, {
        headers: { 'x-forwarded-for': `spoofed-${i}, 203.0.113.9` },
      });
      statuses.push(res.httpStatus);
    }
    expect(statuses).toContain(429);
  });

  it('returns the JSON upload error for files over the global body limit', async () => {
    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(13 * 1024 * 1024)], { type: 'text/plain' }),
      'huge.txt',
    );
    const res = await call(
      `/api/deliverables/${'0'.repeat(8)}-0000-4000-8000-000000000000/versions/file`,
      { method: 'POST', body: form },
      fixture.admin.cookie,
    );
    expect(res.httpStatus).toBe(400);
    expect(res.body.status).toBe('error');
  });

  it('returns a JSON envelope for oversized JSON bodies', async () => {
    const res = await call(
      '/api/clients',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'x'.repeat(33 * 1024 * 1024) }),
      },
      fixture.admin.cookie,
    );
    expect(res.httpStatus).toBe(413);
    expect(res.body.status).toBe('error');
  });
});

// Must stay last in this file: the preview limiter is process-wide
// in-memory state, so earlier preview calls in this file count toward it.
describe('invitation preview rate limiting', () => {
  it('rate-limits unauthenticated invitation previews', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 15; i += 1) {
      const res = await call(`/api/invitations/${'f'.repeat(64)}`);
      statuses.push(res.httpStatus);
    }
    expect(statuses).toContain(429);
  });
});
