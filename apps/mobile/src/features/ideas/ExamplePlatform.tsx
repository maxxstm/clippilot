import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconButton } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import { useAuth } from '@/features/auth/AuthProvider';
import { profileQueryKey, useProfile } from '@/features/profile/api';
import { requireSupabase } from '@/lib/supabase';

import type { ExamplePlatform } from './reel';

/** Plattform, deren Beispiele das Konto zuerst sehen will (D-105); null = gemischt. */
export function useExamplePlatform(): ExamplePlatform | null {
  const value = useProfile().data?.example_platform;
  return value === 'instagram' || value === 'youtube' ? value : null;
}

/** Speichert die Wahl und lässt den Server passende Beispiele an die heutigen Ideen hängen. */
function useSetExamplePlatform() {
  const queryClient = useQueryClient();
  const userId = useAuth().session?.user.id;
  return useMutation({
    mutationFn: async (platform: ExamplePlatform | null) => {
      const client = requireSupabase();
      const { error } = await client
        .from('profiles')
        .update({ example_platform: platform })
        .eq('user_id', userId as string);
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: profileQueryKey(userId) });
      if (platform) {
        // Fehlt der Server gerade, bleibt die Wahl trotzdem gespeichert und gilt ab morgen
        await client.functions.invoke('generate-daily-ideas', { body: {} }).catch(() => undefined);
        await queryClient.invalidateQueries({ queryKey: ['ideas'] });
      }
    },
  });
}

const OPTIONS = [
  { value: null, key: 'all', icon: 'apps-outline' },
  { value: 'instagram', key: 'instagram', icon: 'logo-instagram' },
  { value: 'youtube', key: 'youtube', icon: 'logo-youtube' },
] as const;

/** Kleiner Knopf oben auf Heute: Von welcher Plattform kommen die Beispiele? */
export function ExamplePlatformButton() {
  const { t } = useTranslation();
  const platform = useExamplePlatform();
  const save = useSetExamplePlatform();
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((o) => o.value === platform)!;
  return (
    <>
      <IconButton
        testID="example-platform"
        icon={current.icon}
        label={`${t('today.platform.title')}: ${t(`today.platform.${current.key}`)}`}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <Sheet
          title={t('today.platform.title')}
          subtitle={t('today.platform.body')}
          closeLabel={t('common.close')}
          onClose={() => setOpen(false)}
        >
          <View accessibilityRole="radiogroup" accessibilityLabel={t('today.platform.title')} style={{ gap: 8 }}>
            {OPTIONS.map((o) => (
              <ChoiceRow
                key={o.key}
                title={t(`today.platform.${o.key}`)}
                subtitle={t(`today.platform.${o.key}Hint`)}
                icon={o.icon}
                selected={o.value === platform}
                onPress={() => {
                  setOpen(false);
                  if (o.value !== platform) save.mutate(o.value);
                }}
              />
            ))}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

/** Ehrlich sagen, wenn es zur gewählten Plattform heute noch kein Beispiel gibt. */
export function ExamplePlatformHint({ ideas }: { ideas: { idea_references: { platform: string }[] }[] }) {
  const { t } = useTranslation();
  const platform = useExamplePlatform();
  if (!platform || ideas.some((i) => i.idea_references.some((r) => r.platform === platform))) return null;
  return <Notice text={t(`today.platform.${platform}Missing`)} />;
}
