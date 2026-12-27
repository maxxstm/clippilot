import { useTranslation } from 'react-i18next';

import { stageOf } from './model';
import type { Episode } from './api';

/** Gemeinsame Beschriftungen von Übersicht und Folge */
export function useSeriesTexts() {
  const { t, i18n } = useTranslation();
  const names = t('series.weekdays').split('|');
  return {
    weekdays: names,
    schedule: (days: number[], time: string) =>
      t('series.schedule', {
        days:
          days.length === 7
            ? t('series.everyDay')
            : [...days]
                .sort((a, b) => a - b)
                .map((d) => names[d - 1])
                .join(', '),
        time: time.slice(0, 5),
      }),
    date: (at: string | null) =>
      at
        ? new Date(at).toLocaleString(i18n.language, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
    stage: (episode: Pick<Episode, 'status' | 'episode_variants'>) => {
      const stage = stageOf(
        episode.status,
        episode.episode_variants.map((v) => ({ ...v, progress: v.render_jobs?.progress ?? null })),
      );
      return stage.key === 'render'
        ? t('series.status.render', { progress: stage.progress })
        : t(`series.status.${stage.key}`);
    },
  };
}
