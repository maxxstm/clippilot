import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';

import { FormatPicker } from './FormatPicker';
import type { FormatId } from './formats';

/** Fenster hinter „Neue Nische“: erst die Vorlage, dann das Setup. */
export function FormatSheet({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [format, setFormat] = useState<FormatId>('follow_the_money');
  return (
    <Sheet
      testID="format-sheet"
      title={t('brands.add')}
      subtitle={t('formats.sheetBody')}
      closeLabel={t('common.close')}
      onClose={onClose}
      footer={
        <Button
          label={t('common.next')}
          onPress={() => {
            onClose();
            router.push({ pathname: '/brand-new', params: { format } });
          }}
        />
      }
    >
      <FormatPicker value={format} onChange={setFormat} />
    </Sheet>
  );
}
