import { useTranslation } from 'react-i18next';

/** „Mo., 28. Dez. · 18:00“, für Listen und Knöpfe. */
export function useWhen() {
  const { i18n } = useTranslation();
  return (day: string, time?: string | null) => {
    const date = new Date(`${day}T12:00:00`).toLocaleDateString(i18n.language, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    return time ? `${date} · ${time.slice(0, 5)}` : date;
  };
}
