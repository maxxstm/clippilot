import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button, IconButton } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { ListSkeleton } from '@/components/Skeleton';
import { EmptyState } from '@/components/StateViews';
import { TextField } from '@/components/TextField';
import { useMainAccount } from '@/features/connect/mainAccount';
import { SeriesTeaser } from '@/features/series/SeriesTeaser';

import { connectedName } from './channels';

import {
  ACCOUNT_PLATFORMS,
  useBrandAccounts,
  useBrandFormats,
  useDeleteFormat,
  useSaveBrandAccounts,
  useSaveFormat,
  useToggleFormat,
  type AccountPlatform,
  type BrandAccount,
  type BrandFormat,
} from './niche';

export function AccountsSection({ brandId }: { brandId: string }) {
  const accounts = useBrandAccounts(brandId);
  if (accounts.isPending) return <ListSkeleton rows={4} />;
  return <AccountsForm brandId={brandId} accounts={accounts.data ?? []} />;
}

function AccountsForm({ brandId, accounts }: { brandId: string; accounts: BrandAccount[] }) {
  const { t } = useTranslation();
  const save = useSaveBrandAccounts(brandId);
  const [handles, setHandles] = useState<Partial<Record<AccountPlatform, string>>>(() =>
    Object.fromEntries(accounts.map((a) => [a.platform, a.handle])),
  );
  const [saved, setSaved] = useState(false);
  const { mainId, connected } = useMainAccount();
  return (
    <View style={styles.section} testID="niche-accounts">
      <AppText variant="muted">{t('niche.accounts.body')}</AppText>
      {ACCOUNT_PLATFORMS.map((p) => {
        const auto = connectedName(connected, p, mainId);
        return (
          <TextField
            key={p}
            label={t(`platforms.${p}`)}
            placeholder={auto ?? t('niche.accounts.placeholder')}
            hint={auto && !handles[p] ? t('niche.accounts.auto') : undefined}
            autoCapitalize="none"
            autoCorrect={false}
            value={handles[p] ?? ''}
            onChangeText={(v) => {
              setSaved(false);
              setHandles((h) => ({ ...h, [p]: v }));
            }}
          />
        );
      })}
      <View accessibilityLiveRegion="polite">
        {save.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
        {saved ? <Notice tone="success" text={t('niche.accounts.saved')} /> : null}
      </View>
      <Button
        label={t('niche.accounts.save')}
        loading={save.isPending}
        onPress={() => save.mutate(handles, { onSuccess: () => setSaved(true) })}
      />
    </View>
  );
}

const EMPTY_FORMAT = { name: '', intro: '', style: '', parts: '3' };

export function FormatsSection({ brandId }: { brandId: string }) {
  const { t } = useTranslation();
  const formats = useBrandFormats(brandId);
  const saveFormat = useSaveFormat(brandId);
  const toggle = useToggleFormat(brandId);
  const remove = useDeleteFormat(brandId);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState(EMPTY_FORMAT);
  const [error, setError] = useState<string | null>(null);

  const startEdit = (f?: BrandFormat) => {
    setError(null);
    setEditing(f?.id ?? 'new');
    setDraft(f ? { name: f.name, intro: f.intro, style: f.style, parts: String(f.parts) } : EMPTY_FORMAT);
  };
  const onSave = () => {
    const parts = Number(draft.parts);
    if (draft.name.trim().length < 2) return setError(t('niche.formats.nameRequired'));
    if (!Number.isInteger(parts) || parts < 1 || parts > 50) return setError(t('niche.formats.partsInvalid'));
    saveFormat.mutate(
      { id: editing === 'new' ? undefined : (editing ?? undefined), input: { ...draft, parts } },
      { onSuccess: () => setEditing(null) },
    );
  };

  if (formats.isPending) return <ListSkeleton rows={2} />;
  const set = (key: keyof typeof EMPTY_FORMAT) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const failure = error ?? (saveFormat.isError ? t('common.errorGeneric') : null);
  const list = formats.data ?? [];

  return (
    <View style={styles.section} testID="niche-formats">
      <SeriesTeaser />
      {list.length || editing ? <AppText variant="muted">{t('niche.formats.body')}</AppText> : null}
      {list.map((f) =>
        editing === f.id ? null : (
          <Card key={f.id} style={styles.format}>
            <View style={styles.head}>
              <AppText variant="heading" style={styles.flex}>
                {f.name}
              </AppText>
              <Badge
                label={
                  f.active
                    ? t('niche.formats.nextPart', { part: f.next_part, parts: f.parts })
                    : t('niche.formats.paused')
                }
                tone={f.active ? 'success' : 'neutral'}
              />
            </View>
            {f.intro ? <AppText variant="quote">„{f.intro}“</AppText> : null}
            {f.style ? <AppText variant="muted">{f.style}</AppText> : null}
            <View style={styles.actions}>
              <Button
                size="sm"
                variant="ghost"
                icon="create-outline"
                label={t('niche.formats.edit')}
                onPress={() => startEdit(f)}
              />
              <View style={styles.flex} />
              <IconButton
                plain
                tone="textMuted"
                icon={f.active ? 'pause' : 'play'}
                label={f.active ? t('niche.formats.pause') : t('niche.formats.resume')}
                onPress={() => toggle.mutate({ id: f.id, active: !f.active })}
              />
              <IconButton
                plain
                tone="danger"
                icon="trash-outline"
                label={t('niche.formats.delete')}
                onPress={() => remove.mutate(f.id)}
              />
            </View>
          </Card>
        ),
      )}
      {editing ? (
        <Card testID="format-form" style={styles.form}>
          <TextField
            label={t('niche.formats.name')}
            placeholder={t('niche.formats.namePlaceholder')}
            value={draft.name}
            maxLength={80}
            onChangeText={set('name')}
          />
          <TextField
            label={t('niche.formats.intro')}
            placeholder={t('niche.formats.introPlaceholder')}
            value={draft.intro}
            maxLength={500}
            onChangeText={set('intro')}
          />
          <TextField
            label={t('niche.formats.style')}
            placeholder={t('niche.formats.stylePlaceholder')}
            value={draft.style}
            maxLength={1000}
            multiline
            onChangeText={set('style')}
          />
          <TextField
            label={t('niche.formats.parts')}
            value={draft.parts}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(parts) => set('parts')(parts.replace(/\D/g, ''))}
          />
          {failure ? <Notice tone="danger" text={failure} /> : null}
          <View>
            <Button label={t('common.save')} loading={saveFormat.isPending} onPress={onSave} />
            <Button variant="ghost" label={t('common.cancel')} onPress={() => setEditing(null)} />
          </View>
        </Card>
      ) : list.length ? (
        <Button variant="secondary" icon="add" label={t('niche.formats.add')} onPress={() => startEdit()} />
      ) : (
        <EmptyState
          icon="repeat-outline"
          title={t('niche.formats.emptyTitle')}
          body={t('niche.formats.body')}
          action={{ label: t('niche.formats.add'), onPress: () => startEdit() }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 18, flexGrow: 1 },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  format: { paddingBottom: 8 },
  form: { gap: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -8 },
});
