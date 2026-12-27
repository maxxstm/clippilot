import { TextField } from './TextField';

export type TimeFieldProps = { label: string; value: string; onChange: (value: string) => void };

/** Uhrzeit als HH:MM. Im Browser übernimmt das der Zeitwähler des Geräts (TimeField.web.tsx). */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <TextField
      label={label}
      value={value}
      onChangeText={onChange}
      placeholder="18:00"
      inputMode="numeric"
      maxLength={5}
    />
  );
}
