import { describe, expect, it } from 'vitest';

import { withAdLabel as server } from '../../../../../supabase/functions/_shared/social/adLabel';
import { withAdLabel } from './adLabel';

describe('Werbekennzeichnung (D-150)', () => {
  it('steht am Anfang der Caption, aber nie doppelt', () => {
    expect(withAdLabel('Mein Video #neu')).toBe('Werbung | Mein Video #neu');
    for (const done of ['Werbung | Text', 'ANZEIGE: Text', 'Bezahlte Werbepartnerschaft mit X'])
      expect(withAdLabel(done)).toBe(done);
    // Nur das Wort selbst zählt
    expect(withAdLabel('Werbungskosten erklärt')).toBe('Werbung | Werbungskosten erklärt');
    expect(withAdLabel('a'.repeat(2200))).toHaveLength(2200);
  });

  it('ist in App und Server gleich', () => {
    for (const text of ['', 'Text', 'Anzeige Text', '  werbung', 'Werbungen', 'Anzeigen'])
      expect(withAdLabel(text)).toBe(server(text));
  });
});
