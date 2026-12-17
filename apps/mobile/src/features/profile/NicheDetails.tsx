import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { TextField } from '@/components/TextField';
import { useTheme } from '@/theme/useTheme';

import {
  ACCOUNT_PLATFORMS,
  toModelUrl,
  useAddModelReel,
  useBrandAccounts,
  useBrandFormats,
  useDeleteFormat,
  useDeleteModelReel,
  useModelReels,
  useSaveBrandAccounts,
  useSaveFormat,
  useToggleFormat,
  type AccountPlatform,
  type BrandAccount,
  type BrandFormat,
} from './niche';

export function AccountsSection({ brandId }: { brandId: string }) {
  const accounts = useBrandAccounts(brandId);
  if (accounts.isPending) return null;
  return <AccountsForm brandId={brandId} accounts={accounts.data ?? []} />;
}

function AccountsForm({ brandId, accounts }: { brandId: string; accounts: BrandAccount[] }) {
  const { t } = useTranslation();
  const save = useSaveBrandAccounts(brandId);
  const [handles, setHandles] = useState<Partial<Record<AccountPlatform, string>>>(() =>
    Object.fromEntries(accounts.map((a) => [a.platform, a.handle])),
  );
  const [saved, setSaved] = useState(false);
  return (
    <View style={styles.section} testID="niche-accounts">
      <AppText variant="muted">{t('niche.accounts.body')}</AppText>
      <Card>
        {ACCOUNT_PLATFORMS.map((p) => (
          <TextField
            key={p}
            label={t(`platforms.${p}`)}
            placeholder={t('niche.accounts.placeholder')}
            autoCapitalize="none"
            autoCorrect={false}
            value={handles[p] ?? ''}
            onChangeText={(v) => {
              setSaved(false);
              setHandles((h) => ({ ...h, [p]: v }));
            }}
            hint={p === 'snapchat' ? t('niche.accounts.snapchatHint') : undefined}
          />
        ))}
        <View accessibilityLiveRegion="polite">
          {save.isError ? <AppText variant="error">{t('common.errorGeneric')}</AppText> : null}
          {saved ? <AppText variant="muted">{t('niche.accounts.saved')}</AppText> : null}
        </View>
        <Button
          size="sm"
          label={t('niche.accounts.save')}
          loading={save.isPending}
          onPress={() => save.mutate(handles, { onSuccess: () => setSaved(true) })}
        />
      </Card>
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

  return (
    <View style={styles.section} testID="niche-formats">
      <AppText variant="muted">{t('niche.formats.body')}</AppText>
      {(formats.data ?? []).map((f) =>
        editing === f.id ? null : (
          <Card key={f.id}>
            <View style={styles.head}>
              <AppText variant="label" style={{ flex: 1 }}>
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
            {f.intro ? <AppText variant="muted">„{f.intro}“</AppText> : null}
            {f.style ? <AppText variant="muted">{f.style}</AppText> : null}
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button size="sm" variant="secondary" label={t('niche.formats.edit')} onPress={() => startEdit(f)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  size="sm"
                  variant="secondary"
                  label={f.active ? t('niche.formats.pause') : t('niche.formats.resume')}
                  onPress={() => toggle.mutate({ id: f.id, active: !f.active })}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  size="sm"
                  variant="ghost"
                  label={t('niche.formats.delete')}
                  onPress={() => remove.mutate(f.id)}
                />
              </View>
            </View>
          </Card>
        ),
      )}
      {editing ? (
        <Card testID="format-form">
          <TextField
            label={t('niche.formats.name')}
            placeholder={t('niche.formats.namePlaceholder')}
            value={draft.name}
            maxLength={80}
            onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
          />
          <TextField
            label={t('niche.formats.intro')}
            placeholder={t('niche.formats.introPlaceholder')}
            value={draft.intro}
            maxLength={500}
            onChangeText={(intro) => setDraft((d) => ({ ...d, intro }))}
          />
          <TextField
            label={t('niche.formats.style')}
            placeholder={t('niche.formats.stylePlaceholder')}
            value={draft.style}
            maxLength={1000}
            multiline
            onChangeText={(style) => setDraft((d) => ({ ...d, style }))}
          />
          <TextField
            label={t('niche.formats.parts')}
            value={draft.parts}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(parts) => setDraft((d) => ({ ...d, parts: parts.replace(/\D/g, '') }))}
          />
          {error || saveFormat.isError ? (
            <AppText variant="error" role="alert">
              {error ?? t('common.errorGeneric')}
            </AppText>
          ) : null}
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Button size="sm" variant="secondary" label={t('common.cancel')} onPress={() => setEditing(null)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button size="sm" label={t('common.save')} loading={saveFormat.isPending} onPress={onSave} />
            </View>
          </View>
        </Card>
      ) : (
        <Button size="sm" variant="secondary" label={t('niche.formats.add')} onPress={() => startEdit()} />
      )}
    </View>
  );
}

export function ReelsSection({ brandId, niche }: { brandId: string; niche: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reels = useModelReels(brandId);
  const add = useAddModelReel(brandId, niche);
  const remove = useDeleteModelReel(brandId);
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const onAdd = () => {
    const model = toModelUrl(url);
    if (!model) return setError(t('niche.reels.invalid'));
    setError(null);
    add.mutate(model, { onSuccess: () => setUrl('') });
  };
  return (
    <View style={styles.section} testID="niche-reels">
      <AppText variant="muted">{t('niche.reels.body')}</AppText>
      <Card>
        {reels.isSuccess && reels.data.length === 0 ? (
          <View style={styles.empty} testID="reels-empty">
            <View style={[styles.emptyIcon, { backgroundColor: `${colors.accentPink}22` }]}>
              <Ionicons name="flame-outline" size={22} color={colors.accentPink} accessible={false} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="label">{t('niche.reels.emptyTitle')}</AppText>
              <AppText variant="muted">{t('niche.reels.emptyBody')}</AppText>
            </View>
          </View>
        ) : null}
        {(reels.data ?? []).map((r) => (
          <View key={r.id} style={styles.head}>
            <Ionicons
              name={/tiktok\.com/.test(r.url) ? 'logo-tiktok' : /youtu/.test(r.url) ? 'logo-youtube' : 'logo-instagram'}
              size={18}
              color={colors.primary}
              accessible={false}
            />
            <AppText numberOfLines={1} style={{ flex: 1 }}>
              {r.url.replace(/^https:\/\/(www\.)?/, '')}
            </AppText>
            <Button size="sm" variant="ghost" label={t('niche.reels.remove')} onPress={() => remove.mutate(r.id)} />
          </View>
        ))}
        <TextField
          label={t('niche.reels.label')}
          placeholder={t('niche.reels.placeholder')}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={url}
          onChangeText={setUrl}
          error={error ?? (add.isError ? t('common.errorGeneric') : undefined)}
        />
        <Button size="sm" label={t('niche.reels.add')} loading={add.isPending} onPress={onAdd} disabled={!url.trim()} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 24 },
  section: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  empty: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 4 },
  emptyIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
