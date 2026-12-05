import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { applyValidationIssues } from './form-errors';

type SetErrorFn = Parameters<typeof applyValidationIssues>[1];

function mockSetError() {
  const calls: Array<[string, { message: string }]> = [];
  const setError = ((path: string, opts: { message: string }) => {
    calls.push([path, opts]);
  }) as unknown as SetErrorFn;
  return { calls, setError };
}

describe('applyValidationIssues', () => {
  it('maps zod issue paths to form fields', () => {
    const { calls, setError } = mockSetError();
    const error = new ApiError('Validation Failed', 400, [
      { path: ['email'], message: 'Invalid email' },
      { path: ['items', 0, 'name'], message: 'Required' },
    ]);

    expect(applyValidationIssues(error, setError)).toBe(true);
    expect(calls).toEqual([
      ['email', { message: 'Invalid email' }],
      ['items.0.name', { message: 'Required' }],
    ]);
  });

  it('falls back to a root error when there are no field issues', () => {
    const { calls, setError } = mockSetError();
    const error = new ApiError('Something broke', 400, []);

    expect(applyValidationIssues(error, setError)).toBe(true);
    expect(calls).toEqual([['root', { message: 'Something broke' }]]);
  });

  it('defaults missing issue messages and non-array issues', () => {
    const { calls, setError } = mockSetError();
    const error = new ApiError('Bad request', 400, [{ path: ['title'] }]);

    expect(applyValidationIssues(error, setError)).toBe(true);
    expect(calls).toEqual([['title', { message: 'Invalid value' }]]);
  });

  it('ignores non-400 and non-API errors', () => {
    const { calls, setError } = mockSetError();
    expect(applyValidationIssues(new ApiError('Nope', 409, []), setError)).toBe(false);
    expect(applyValidationIssues(new Error('boom'), setError)).toBe(false);
    expect(calls).toEqual([]);
  });
});
