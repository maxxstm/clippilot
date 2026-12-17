import { describe, expect, it } from 'vitest';

import { normalizeBasePath } from './basePath';

describe('normalizeBasePath', () => {
  it('normalisiert Schrägstriche', () => {
    expect(normalizeBasePath(undefined)).toBe('');
    expect(normalizeBasePath('')).toBe('');
    expect(normalizeBasePath('/')).toBe('');
    expect(normalizeBasePath('clippilot')).toBe('/clippilot');
    expect(normalizeBasePath('/clippilot/')).toBe('/clippilot');
  });
});
