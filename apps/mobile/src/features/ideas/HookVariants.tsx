import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/components/Button';
import { List, ListRow } from '@/components/List';
import { Notice } from '@/components/Notice';
import { assistantError } from '@/features/publish/useAdaptedCaptions';
import { FunctionError, invokeFunction } from '@/lib/functions';

import { useSetIdeaHook } from './api';
import type { Idea } from './model';

/** Drei andere Einstiege zur selben Idee; ein Tipp übernimmt. */
export function HookVariants({ idea }: { idea: Pick<Idea, 'id' | 'hook' | 'script'> }) {
  const { t } = useTranslation();
  const setHook = useSetIdeaHook();
  const suggest = useMutation({
    mutationFn: () => invokeFunction<{ hooks: string[] }>('post-assistant', { action: 'hooks', ideaId: idea.id }),
  });

  if (suggest.data)
    return (
      <View testID="hook-variants">
        <List title={t('ideas.hooks.pick')}>
          {suggest.data.hooks.map((hook) => (
            <ListRow
              key={hook}
              title={hook}
              lines={4}
              right={<View />}
              onPress={() => setHook.mutate({ idea, hook }, { onSuccess: () => suggest.reset() })}
            />
          ))}
        </List>
        {setHook.isError ? <Notice tone="danger" text={t('common.errorGeneric')} /> : null}
      </View>
    );
  return (
    <>
      <Button
        testID="more-hooks"
        size="sm"
        variant="ghost"
        icon="shuffle-outline"
        label={t(suggest.isPending ? 'ideas.hooks.busy' : 'ideas.hooks.button')}
        loading={suggest.isPending}
        onPress={() => suggest.mutate()}
      />
      {suggest.isError ? (
        <Notice text={t(`publish.assistant.${assistantError((suggest.error as FunctionError).code)}`)} />
      ) : null}
    </>
  );
}
