import { describe, expect, it } from 'vitest';
import { profile, profileText, toNumber, toDate, numStats, linearFit, splitHeader } from '../../../shared/dataStats';

describe('[A161] data studio statistics (computed in code, exact)', () => {
  it('parses Indian / currency / percent / bracketed numbers and common dates', () => {
    expect(toNumber('1,234.5')).toBe(1234.5); expect(toNumber('₹ 1,20,000')).toBe(120000); expect(toNumber('45%')).toBe(45);
    expect(toNumber('(30)')).toBe(-30); expect(toNumber('abc')).toBeNull(); expect(toNumber('12 apples')).toBeNull();
    expect(new Date(toDate('05/03/2026')!).toISOString().slice(0, 10)).toBe('2026-03-05');   // day/month/year
    expect(toDate('2026-03')).not.toBeNull(); expect(toDate('hello')).toBeNull();
  });
  it('computes mean, median, quartiles, sample std and outliers', () => {
    const s = numStats([1, 2, 3, 4, 100], 1);
    expect(s).toMatchObject({ count: 5, missing: 1, mean: 22, median: 3, min: 1, max: 100, sum: 110, q1: 2, q3: 4, outliers: 1 });
    expect(s.std).toBeCloseTo(Math.sqrt(7610 / 4), 9);   // sample variance: (21²+20²+19²+18²+78²) / 4
    expect(linearFit([0, 1, 2, 3], [1, 3, 5, 7])).toEqual({ slope: 2, intercept: 1, r2: 1 });
  });
  it('profiles a table: types, missing values, trend over the date column, correlations, warnings', () => {
    const rows = [['Month', 'Sales', 'Ads', 'Region'], ['2026-01-01', '100', '10', 'North'], ['2026-02-01', '120', '12', 'South'], ['2026-03-01', '140', '14', 'North'], ['2026-04-01', '160', '16', 'North'], ['2026-05-01', '', '18', 'South'], ['2026-06-01', '200', '20', 'North']];
    const p = profile(rows);
    expect(p.rows).toBe(6); expect(p.dateColumn).toBe('Month');
    const sales = p.columns.find((c) => c.name === 'Sales')!;
    expect(sales.type).toBe('number'); expect(sales.missing).toBe(1); expect(sales.trend?.direction).toBe('rising');
    expect(p.columns.find((c) => c.name === 'Region')!.top?.[0]).toEqual({ value: 'North', count: 4 });
    expect(p.correlations[0]).toMatchObject({ a: 'Sales', b: 'Ads' }); expect(p.correlations[0].r).toBeCloseTo(1, 6);
    expect(profileText(p)).toMatch(/Sales \[number\] values 5, missing 1/);
    expect(rows[5][1]).toBe('');   // the original data is untouched
  });
  it('detects when there is no header row', () => {
    expect(splitHeader([['1', '2'], ['3', '4']]).header).toEqual(['Column 1', 'Column 2']);
  });
});
