import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { PageHead } from '@/components/PageHead';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { VideoPreview } from '@/components/VideoPreview';

import { useVideoUrl, type useSeriesTemplate } from './api';
import { SERIES_LANGUAGES, type SeriesLanguage } from './model';
import { TemplateSwitch } from './TemplateSwitch';

type Template = NonNullable<ReturnType<typeof useSeriesTemplate>['data']>;

/** Vorlage ansehen, bevor der Autopilot eingerichtet ist */
export function SeriesIntro({ template }: { template: Template }) {
  const { t, i18n } = useTranslation();
  const languages = SERIES_LANGUAGES.filter((l) => template.samples[l]);
  const [picked, setPicked] = useState<SeriesLanguage>(i18n.language.startsWith('en') ? 'en' : 'de');
  const language = languages.includes(picked) ? picked : languages[0];
  const url = useVideoUrl(language && template.samples[language]);
  return (
    <Screen
      kind="stack"
      footer={
        <Button label={t('series.use')} testID="series-use" onPress={() => router.push('/series/setup' as Href)} />
      }
    >
      <TemplateSwitch value={template.id} />
      <PageHead title={t(`series.templates.${template.id}.name`)} body={t(`series.templates.${template.id}.body`)} />
      {language && url.data ? (
        <View style={{ gap: 12 }}>
          {languages.length > 1 ? (
            <Segmented
              options={languages.map((l) => ({ value: l, label: t(`profile.languages.${l}`) }))}
              value={language}
              onChange={setPicked}
            />
          ) : null}
          <VideoPreview
            key={language}
            src={url.data}
            label={t('series.sampleLabel', { language: t(`profile.languages.${language}`) })}
          />
          <AppText variant="caption" center>
            {t('series.sample')}
          </AppText>
        </View>
      ) : null}
      <List>
        <ListRow
          icon="sparkles-outline"
          title={t('series.facts.auto')}
          subtitle={t(`series.templates.${template.id}.proof`)}
        />
        <ListRow
          icon="language-outline"
          title={t('series.facts.languages')}
          subtitle={t('series.facts.languagesBody')}
        />
      </List>
    </Screen>
  );
}
