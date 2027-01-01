import { describe, expect, it } from 'vitest';

import { agentState, decideError, hermesConfig } from './model';

describe('Agents', () => {
  it('liest den Stand aus Auftrag und Beitrag', () => {
    expect(agentState('pending', null)).toBe('waiting');
    expect(agentState('approved', 'scheduled')).toBe('processing');
    expect(agentState('approved', 'draft')).toBe('inbox');
    // Beitrag in der App gestrichen
    expect(agentState('approved', null)).toBe('cancelled');
    expect(agentState('rejected', null)).toBe('rejected');
  });

  it('fasst unbekannte Fehler zusammen und baut die Hermes-Konfiguration', () => {
    expect(decideError('plan_limit')).toBe('plan_limit');
    expect(decideError('irgendwas')).toBe('failed');
    expect(hermesConfig('https://x.test/functions/v1/agent/mcp')).toContain('Bearer ${CLIPPILOT_API_KEY}');
  });
});
