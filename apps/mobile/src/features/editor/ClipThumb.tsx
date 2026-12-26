import { Icon } from '@/components/Icon';

/** Nativ gibt es den Editor noch nicht (D-034); hier nur das Symbol. */
export function ClipThumb(_props: { file: File | undefined }) {
  return <Icon name="film-outline" size={20} tone="textMuted" />;
}
