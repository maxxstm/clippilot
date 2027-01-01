/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { redactErrors } from './redact.ts';
import { InstagramClient } from './social/instagram.ts';

const failing = async (input: string): Promise<Response> => {
  throw new TypeError(`error sending request for url (${input}): connection reset`);
};

describe('redactErrors', () => {
  it('nimmt Token aus der Meldung eines Netzfehlers', async () => {
    const err = await redactErrors(failing)('https://example.com/me?access_token=geheim123').catch((e) => e);
    expect(err.message).toContain('https://example.com/me?…');
    expect(err.message).not.toContain('geheim123');
  });

  it('gilt auch für das Verlängern eines Instagram-Tokens', async () => {
    const err = await InstagramClient.refreshToken('geheim123', failing).catch((e) => e);
    expect(err.message).not.toContain('geheim123');
  });
});

describe('deploy.yml', () => {
  it('gibt Zugangsdaten nur an eigene Pushes auf main', () => {
    const yml = readFileSync(new URL('../../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
    const conditions = yml.split('\n').filter((l) => /^ {4}if:/.test(l));
    expect(conditions).toHaveLength(3);
    for (const c of conditions) {
      expect(c).toContain("github.event.workflow_run.event == 'push'");
      expect(c).toContain('github.event.workflow_run.head_repository.full_name == github.repository');
    }
  });
});
