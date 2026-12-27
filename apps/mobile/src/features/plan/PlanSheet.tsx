import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/Button';
import { Notice } from '@/components/Notice';
import { Sheet } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';

import { localDay, monthOf, toInstant } from './model';
import { MonthGrid } from './MonthGrid';

/** Tag und Uhrzeit wählen. Vergangenes ist gesperrt, damit nichts versehentlich im Gestern landet. */
export function PlanSheet({
  title,
  subtitle,
  day: initialDay,
  time: initialTime,
  needsTime,
  saveLabel,
  loading,
  failed,
  onSave,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  day?: string | null;
  time?: string | null;
  /** Automatisches Posten braucht eine Uhrzeit in der Zukunft */
  needsTime?: boolean;
  saveLabel: string;
  loading?: boolean;
  /** Text statt true: eigener Grund */
  failed?: boolean | string;
  onSave: (day: string, time: string | null) => void;
  onClose: () => void;
  /** Weitere Aktionen unter der Auswahl */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const today = localDay(new Date());
  const [day, setDay] = useState(initialDay && initialDay >= today ? initialDay : today);
  const [month, setMonth] = useState(monthOf(day));
  const [time, setTime] = useState(initialTime?.slice(0, 5) ?? '');
  const [late, setLate] = useState(false);
  return (
    <Sheet
      testID="plan-sheet"
      title={title}
      subtitle={subtitle}
      closeLabel={t('plan.close')}
      onClose={onClose}
      footer={
        <Button
          testID="plan-save"
          icon="calendar-outline"
          label={saveLabel}
          loading={loading}
          disabled={needsTime && !time}
          onPress={() => {
            if (needsTime && toInstant(day, time) <= new Date()) return setLate(true);
            onSave(day, time || null);
          }}
        />
      }
    >
      <MonthGrid
        futureOnly
        month={month}
        onMonth={setMonth}
        selected={day}
        onSelect={(d) => {
          setDay(d);
          setLate(false);
        }}
      />
      <TimeField
        label={t(needsTime ? 'plan.time' : 'plan.timeOptional')}
        value={time}
        onChange={(v) => {
          setTime(v);
          setLate(false);
        }}
      />
      {late ? <Notice tone="danger" text={t('plan.late')} /> : null}
      {failed ? <Notice tone="danger" text={typeof failed === 'string' ? failed : t('common.errorGeneric')} /> : null}
      {children}
    </Sheet>
  );
}
