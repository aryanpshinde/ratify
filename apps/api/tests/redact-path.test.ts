import { describe, expect, it } from 'vitest';
import { redactSensitivePath } from '../src/lib/redact-path.js';

describe('redactSensitivePath', () => {
  it('redacts invitation tokens in preview and accept URLs', () => {
    const token = 'a'.repeat(64);
    expect(redactSensitivePath(`/api/invitations/${token}`)).toBe('/api/invitations/[redacted]');
    expect(redactSensitivePath(`/api/invitations/${token}/accept`)).toBe(
      '/api/invitations/[redacted]/accept',
    );
    expect(redactSensitivePath(`/invite/${token}`)).toBe('/invite/[redacted]');
  });

  it('leaves ordinary paths untouched', () => {
    expect(redactSensitivePath('/api/clients')).toBe('/api/clients');
    expect(redactSensitivePath('/api/invitations')).toBe('/api/invitations');
    expect(redactSensitivePath('/api/projects/123/invitations')).toBe(
      '/api/projects/123/invitations',
    );
  });
});
