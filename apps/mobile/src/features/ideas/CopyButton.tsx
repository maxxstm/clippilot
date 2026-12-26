import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';

/** Kopiert Text und bestätigt es zwei Sekunden lang am Knopf. */
export function CopyButton({
  text,
  label,
  size,
  variant = 'secondary',
}: {
  text: string;
  label?: string;
  size?: 'md' | 'sm';
  variant?: 'secondary' | 'ghost';
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <Button
      variant={variant}
      size={size}
      icon={copied ? 'checkmark' : 'copy-outline'}
      label={copied ? t('ideas.copied') : (label ?? t('ideas.copy'))}
      onPress={() => {
        void Clipboard.setStringAsync(text).then(() => setCopied(true));
      }}
    />
  );
}
