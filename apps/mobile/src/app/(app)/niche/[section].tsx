import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useActiveBrand } from '@/features/profile/brands';
import { ModelCreators } from '@/features/profile/ModelCreators';
import { AccountsSection, FormatsSection } from '@/features/profile/NicheDetails';

const SECTIONS = ['accounts', 'formats', 'reels'] as const;
type Section = (typeof SECTIONS)[number];

/** Unterseiten des Profil-Tabs: Konten, Formate, Vorbild-Reels der aktiven Nische. */
export default function NicheSectionScreen() {
  const { t } = useTranslation();
  const { section } = useLocalSearchParams<{ section: string }>();
  const { brand, isPending } = useActiveBrand();
  const valid = (SECTIONS as readonly string[]).includes(section ?? '') ? (section as Section) : null;
  if (isPending) return <LoadingState />;
  if (!brand || !valid) return <ErrorState />;
  return (
    <Screen kind="stack">
      <Stack.Screen options={{ title: t(`menu.${valid}`) }} />
      {valid === 'accounts' ? <AccountsSection brandId={brand.id} key={brand.id} /> : null}
      {valid === 'formats' ? <FormatsSection brandId={brand.id} key={brand.id} /> : null}
      {valid === 'reels' ? <ModelCreators brandId={brand.id} niche={brand.niche} key={brand.id} /> : null}
    </Screen>
  );
}
