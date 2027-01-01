import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/AppText';
import { Icon, type IconName } from '@/components/Icon';
import { transition } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

export type Tool = {
  id: string;
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  danger?: boolean;
  /** Autocut ist als einziges Werkzeug farbig hervorgehoben */
  highlight?: boolean;
};

/** Werkzeuge unter der Zeitleiste: ohne Auswahl die für das ganze Video, sonst die für den gewählten Block. */
export function Toolbar({ tools, onBack }: { tools: Tool[]; onBack?: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  return (
    <View style={styles.bar} role="toolbar" accessibilityLabel={t('editor.tools')}>
      {onBack ? (
        <Pressable
          testID="tool-back"
          accessibilityRole="button"
          accessibilityLabel={t('editor.deselect')}
          onPress={onBack}
          style={({ pressed }) => [
            styles.back,
            transition,
            { borderRadius: radius.md, backgroundColor: pressed ? colors.border : colors.surfaceRaised },
          ]}
        >
          <Icon name="chevron-down" size={20} />
        </Pressable>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.tools}
      >
        {tools.map((tool) => (
          <Pressable
            key={tool.id}
            testID={`tool-${tool.id}`}
            accessibilityRole="button"
            accessibilityLabel={tool.label}
            aria-disabled={!!tool.disabled}
            aria-busy={!!tool.busy}
            disabled={tool.disabled || tool.busy}
            onPress={tool.onPress}
            style={({ pressed }) => [
              styles.tool,
              transition,
              tool.highlight && styles.highlight,
              {
                borderRadius: radius.md,
                backgroundColor: tool.highlight ? colors.autocut : pressed ? colors.surfaceRaised : 'transparent',
                opacity: tool.disabled || tool.busy ? 0.4 : pressed && tool.highlight ? 0.85 : 1,
              },
            ]}
          >
            <Icon name={tool.icon} size={23} tone={tool.danger ? 'danger' : 'text'} />
            <AppText variant="caption" tone={tool.danger ? 'danger' : 'text'} numberOfLines={1} style={styles.label}>
              {tool.label}
            </AppText>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 8 },
  back: { width: 34, height: 52, alignItems: 'center', justifyContent: 'center' },
  tools: { flexGrow: 1, justifyContent: 'center', paddingRight: 8 },
  tool: { minWidth: 70, height: 62, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', gap: 4 },
  highlight: { minWidth: 84, marginRight: 6 },
  label: { fontSize: 12, lineHeight: 15 },
});
