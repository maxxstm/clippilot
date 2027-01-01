import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Notice } from '@/components/Notice';
import { TextField } from '@/components/TextField';
import { VideoPreview } from '@/components/VideoPreview';
import { signedVideoUrl } from '@/features/editor/api';

import { useDecide, type Submission } from './api';
import { decideError } from './model';

export const formatWhen = (iso: string, language: string) =>
  new Date(iso).toLocaleString(language, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Ein Video, das ein Agent posten möchte: ansehen, Text anpassen, freigeben oder ablehnen. */
export function ApprovalCard({ item }: { item: Submission }) {
  const { t, i18n } = useTranslation();
  const [caption, setCaption] = useState(item.caption);
  const decide = useDecide();
  const path = item.project?.output_path;
  const video = useQuery({
    queryKey: ['agent-video', path],
    enabled: Boolean(path),
    staleTime: 30 * 60_000,
    queryFn: () => signedVideoUrl(path as string),
  });
  const later = item.publish_at && new Date(item.publish_at) > new Date();
  const problem = decide.error?.message ?? item.error;

  return (
    <Card>
      <View style={styles.body} testID="agent-approval">
        <AppText variant="label">
          {item.project?.title ?? ''} · {t(`platforms.${item.platform as 'instagram'}`)}
        </AppText>
        <AppText variant="caption">
          {later
            ? t('agents.approval.at', { when: formatWhen(item.publish_at as string, i18n.language) })
            : t('agents.approval.now')}
        </AppText>
        {video.data ? <VideoPreview src={video.data} label={item.project?.title ?? ''} /> : null}
        <TextField
          label={t('agents.approval.caption')}
          value={caption}
          onChangeText={setCaption}
          multiline
          limit={2200}
        />
        {problem ? <Notice tone="danger" text={t(`agents.errors.${decideError(problem)}`)} /> : null}
        <Button
          icon="paper-plane-outline"
          testID="agent-approve"
          label={t(later ? 'agents.approval.approvePlan' : 'agents.approval.approveNow')}
          loading={decide.isPending && decide.variables?.decision === 'approve'}
          disabled={caption.length > 2200 || decide.isPending}
          onPress={() => decide.mutate({ id: item.id, decision: 'approve', caption })}
        />
        <Button
          size="sm"
          variant="ghost"
          testID="agent-reject"
          label={t('agents.approval.reject')}
          disabled={decide.isPending}
          onPress={() => decide.mutate({ id: item.id, decision: 'reject' })}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ body: { gap: 10 } });
