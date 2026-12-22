import { describe, it, expect } from 'vitest';
import {
  formatGraceText,
  getGraceMarkMap,
  parseGraceEntries,
  resolveGraceNumericValue,
} from '../src/lib/analytics/graceDisplay';

describe('graceDisplay helpers', () => {
  it('normalizes split grace spacing like "11+ 7" to "11+7"', () => {
    expect(formatGraceText('MN2 Ext 11+ 7')).toBe('MN2 Ext 11+7');
    expect(formatGraceText('MJ2 Ext 18*; MN2 Ext 12+ 6')).toBe('MJ2 Ext 18*; MN2 Ext 12+6');
    expect(formatGraceText('MJ1 Ext TH 15 + 3')).toBe('MJ1 Ext TH 15+3');
    expect(formatGraceText('')).toBe('');
  });

  it('parses structured grace entries and builds component lookup map', () => {
    const raw = 'MJ1 Ext 18*; MJ3 Ext 18*; MN2 Ext 10+ 8';
    const entries = parseGraceEntries(raw);
    expect(entries).toEqual([
      { subjectCode: 'MJ1', componentLabel: 'Ext', componentKey: 'ext', displayMark: '18*' },
      { subjectCode: 'MJ3', componentLabel: 'Ext', componentKey: 'ext', displayMark: '18*' },
      { subjectCode: 'MN2', componentLabel: 'Ext', componentKey: 'ext', displayMark: '10+8' },
    ]);

    const map = getGraceMarkMap({ graceMarks: raw });
    expect(map['MJ1:ext']).toBe('18*');
    expect(map['MJ3:ext']).toBe('18*');
    expect(map['MN2:ext']).toBe('10+8');
    expect(map['MJ2:ext']).toBeUndefined();
  });

  it('resolves grace notations to plain numbers for Excel export', () => {
    expect(resolveGraceNumericValue('18*')).toBe(18);
    expect(resolveGraceNumericValue('15+4')).toBe(19);
    expect(resolveGraceNumericValue('15 + 4')).toBe(19);
    expect(resolveGraceNumericValue('11+7*')).toBe(18);
    expect(resolveGraceNumericValue('(44)')).toBe(44);
    expect(resolveGraceNumericValue('78')).toBe(78);
    expect(resolveGraceNumericValue('AB')).toBeNull();
    expect(resolveGraceNumericValue('ZR')).toBeNull();
    expect(resolveGraceNumericValue('NE')).toBeNull();
    expect(resolveGraceNumericValue('')).toBeNull();
  });
});
