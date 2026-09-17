import { describe, it, expect } from 'vitest';
import { formatCurrency, formatDate, formatTime, calculatePercentage, findSimilarNames, categoryVisuals } from './helpers';

describe('formatCurrency', () => {
  it('formats zero', () => {
    expect(formatCurrency(0)).toContain('0');
  });

  it('formats positive numbers', () => {
    const result = formatCurrency(1234.56);
    expect(result).toContain('1,234');
  });

  it('formats negative numbers', () => {
    const result = formatCurrency(-50);
    expect(result).toContain('50');
  });
});

describe('formatDate', () => {
  it('formats a date string', () => {
    const result = formatDate('2025-06-15T00:00:00');
    expect(result).toBeTruthy();
    expect(typeof result).toBe('string');
  });

  it('returns a string for any date', () => {
    const result = formatDate(new Date().toISOString());
    expect(typeof result).toBe('string');
  });
});

describe('formatTime', () => {
  it('returns a time string', () => {
    const result = formatTime('2025-06-15T14:30:00');
    expect(typeof result).toBe('string');
    expect(result).toBeTruthy();
  });
});

describe('calculatePercentage', () => {
  it('returns 0 when total is 0', () => {
    expect(calculatePercentage(10, 0)).toBe(0);
  });

  it('calculates correct percentage', () => {
    expect(calculatePercentage(25, 100)).toBe('25.00');
  });

  it('handles decimal results', () => {
    expect(calculatePercentage(1, 3)).toBe('33.33');
  });
});

describe('findSimilarNames', () => {
  it('returns empty for short input', () => {
    expect(findSimilarNames('ab', ['apple', 'banana'])).toEqual([]);
  });

  it('returns empty for empty input', () => {
    expect(findSimilarNames('', ['apple'])).toEqual([]);
  });

  it('finds substring matches', () => {
    const result = findSimilarNames('apple', ['green apple', 'pineapple']);
    expect(result.length).toBeGreaterThan(0);
  });

  it('excludes exact matches', () => {
    const result = findSimilarNames('apple', ['apple', 'banana']);
    expect(result).not.toContain('apple');
  });

  it('finds similar names by Levenshtein distance', () => {
    const result = findSimilarNames('aple', ['apple', 'grape']);
    expect(result).toContain('apple');
  });
});

describe('categoryVisuals', () => {
  it('returns an object with color and emoji for known category', () => {
    const result = categoryVisuals('fruits');
    expect(result).toHaveProperty('emoji');
    expect(result).toHaveProperty('color');
  });

  it('returns visuals for unknown category (stable hash)', () => {
    const result = categoryVisuals('random-xyz-123');
    expect(result).toHaveProperty('emoji');
  });

  it('returns default for empty input', () => {
    const result = categoryVisuals('');
    expect(result).toHaveProperty('emoji');
  });
});
