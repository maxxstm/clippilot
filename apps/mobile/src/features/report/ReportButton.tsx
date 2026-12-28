import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { ChoiceRow } from '@/components/ChoiceRow';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import { TextField } from '@/components/TextField';
import { requireSupabase } from '@/lib/supabase';

const REASONS = ['offensive', 'wrong', 'rights', 'other'] as const;
type Reason = (typeof REASONS)[number];
type Kind = 'idea' | 'episode';

/** KI-Inhalt melden (D-086): Google Play verlangt das bei allem, was eine KI erzeugt. */
export function ReportButton({ kind, id }: { kind: Kind; id: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<Reason>('offensive');
  const [note, setNote] = useState('');
  const send = useMutation({
    mutationFn: async () => {
      const { error } = await requireSupabase()
        .from('content_reports')
        .insert({ kind, ref: id, reason, note: note.trim() });
      // Schon gemeldet zählt als angekommen
      if (error && error.code !== '23505') throw error;
    },
  });

  return (
    <>
      <Button
        testID="report"
        variant="ghost"
        size="sm"
        icon="flag-outline"
        label={t('report.button')}
        onPress={() => setOpen(true)}
      />
      {open ? (
        <Sheet
          testID="report-sheet"
          title={t('report.title')}
          closeLabel={t('common.close')}
          onClose={() => setOpen(false)}
          footer={
            send.isSuccess ? (
              <Button label={t('common.done')} onPress={() => setOpen(false)} />
            ) : (
              <Button label={t('report.send')} loading={send.isPending} onPress={() => send.mutate()} />
            )
          }
        >
          {send.isSuccess ? (
            <Notice tone="success" text={t('report.thanks')} />
          ) : (
            <>
              {REASONS.map((r) => (
                <ChoiceRow
                  key={r}
                  title={t(`report.reasons.${r}`)}
                  selected={reason === r}
                  onPress={() => setReason(r)}
                />
              ))}
              <TextField label={t('report.note')} value={note} onChangeText={setNote} multiline maxLength={1000} />
              {send.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
            </>
          )}
        </Sheet>
      ) : null}
    </>
  );
}
