import { useEffect, useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useProfile } from '@/features/profile/api';
import { isOnboarded } from '@/features/profile/schema';

import { rememberShown, useLastShown, useWaitlist } from './api';
import { isPaywallDue, localDay } from './model';

type Decision = 'open' | 'show' | 'skip';

/**
 * Zeigt die Abos beim Öffnen der App. Entschieden wird einmal pro Öffnen, damit die Seite nie mitten in der
 * Nutzung aufgeht. Wer gerade erst sein Setup macht, sieht zuerst seine erste Idee.
 */
export function usePaywall(opened: boolean) {
  const { session } = useAuth();
  const profile = useProfile();
  const lastShown = useLastShown();
  const waitlist = useWaitlist();
  const [decision, setDecision] = useState<Decision>(opened ? 'open' : 'skip');

  const waiting = decision === 'open' && Boolean(session) && !profile.isError;
  if (waiting && !profile.isPending && !lastShown.isPending) {
    const due =
      isOnboarded(profile.data) &&
      // Ohne Antwort der Warteliste (z. B. offline) lieber direkt in die App
      !waitlist.isError &&
      isPaywallDue({
        lastShown: lastShown.data ?? null,
        today: localDay(new Date()),
        plan: profile.data?.plan,
        joined: Boolean(waitlist.data),
      });
    // Auf die Warteliste nur warten, wenn die Seite sonst käme
    if (!due) setDecision('skip');
    else if (!waitlist.isPending) setDecision('show');
  }

  const visible = decision === 'show' && Boolean(session);
  useEffect(() => {
    if (visible) rememberShown();
  }, [visible]);

  return {
    visible,
    isPending: waiting,
    close: () => setDecision('skip'),
  };
}
