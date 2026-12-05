import { describe, expect, it } from 'vitest';
import { formatDDMMYY, isISODate, isoToDDMMYY, parseDDMMYYtoISO, toISODate } from './format';

describe('parseDDMMYYtoISO', () => {
  it('parses 6-digit DDMMYY into ISO', () => {
    expect(parseDDMMYYtoISO('311227')).toBe('2027-12-31');
  });

  it('parses 8-digit DDMMYYYY into ISO', () => {
    expect(parseDDMMYYtoISO('05062026')).toBe('2026-06-05');
  });

  it('accepts Feb 29 in a leap year and rejects it otherwise', () => {
    expect(parseDDMMYYtoISO('290224')).toBe('2024-02-29');
    expect(parseDDMMYYtoISO('290225')).toBeNull();
  });

  it('rejects impossible dates', () => {
    expect(parseDDMMYYtoISO('311327')).toBeNull();
    expect(parseDDMMYYtoISO('000000')).toBeNull();
    expect(parseDDMMYYtoISO('3212')).toBeNull();
  });
});

describe('deadline display helpers', () => {
  it('formats digit strings with dashes', () => {
    expect(formatDDMMYY('3112')).toBe('31-12');
    expect(formatDDMMYY('311227')).toBe('31-12-27');
    expect(formatDDMMYY('')).toBe('');
  });

  it('round-trips ISO dates through DD-MM-YY', () => {
    const iso = toISODate(new Date(2026, 5, 5));
    expect(iso).toBe('2026-06-05');
    expect(isoToDDMMYY(iso)).toBe('05-06-2026');
    expect(isISODate(iso)).toBe(true);
  });

  it('rejects non-ISO strings in isISODate', () => {
    expect(isISODate('05-06-2026')).toBe(false);
    expect(isISODate(undefined)).toBe(false);
  });
});
