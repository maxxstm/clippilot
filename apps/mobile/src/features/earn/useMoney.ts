import { useTranslation } from 'react-i18next';

/** Betrag in der Währung der Kampagne und in der Schreibweise der App-Sprache. */
export function useMoney() {
  const { i18n } = useTranslation();
  return (amount: number, currency: string) =>
    new Intl.NumberFormat(i18n.language, { style: 'currency', currency }).format(amount);
}
