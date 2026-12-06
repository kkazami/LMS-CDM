import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import { SurfacePressable } from '../motion/SurfacePressable';
import { useTheme } from '../../hooks/useTheme';
import { icsInk, icsSeparator, icsTint, icsType } from '../../lib/ics-design';

/** iOS "inset grouped" section: optional header and footer around rounded rows. */
export function GroupedSection({ title, footer, children, style }: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.section, style]}>
      {!!title && <Text accessibilityRole="header" style={[styles.sectionTitle, { color: theme.colors.textSecondary }]}>{title}</Text>}
      <View style={[styles.group, { backgroundColor: theme.colors.card }]}>
        {rows.map((row, index) => (
          <React.Fragment key={index}>
            {index > 0 && <View style={[styles.separator, { backgroundColor: icsSeparator(theme.isDark) }]} />}
            {row}
          </React.Fragment>
        ))}
      </View>
      {!!footer && <Text style={[styles.footer, { color: theme.colors.textSecondary }]}>{footer}</Text>}
    </View>
  );
}

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Right-aligned value text, like iOS Settings. */
  value?: string;
  icon?: LucideIcon;
  /** Background of the icon tile; defaults to the ICS tint. */
  iconBackground?: string;
  iconColor?: string;
  onPress?: () => void;
  /** Shows a chevron when the row navigates. Defaults to true when onPress is set. */
  chevron?: boolean;
  destructive?: boolean;
  accessory?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export function ListRow({ title, subtitle, value, icon: Icon, iconBackground, iconColor, onPress, chevron, destructive, accessory, accessibilityLabel, accessibilityHint }: ListRowProps) {
  const theme = useTheme();
  const showChevron = chevron ?? !!onPress;
  const titleColor = destructive ? theme.colors.danger : theme.colors.text;
  const content = (
    <>
      {Icon && (
        <View style={[styles.iconTile, { backgroundColor: iconBackground ?? icsTint(theme.isDark) }]}>
          <Icon size={17} strokeWidth={2.1} color={iconColor ?? (destructive ? theme.colors.danger : icsInk(theme.isDark))} />
        </View>
      )}
      <View style={styles.text}>
        <Text numberOfLines={1} style={[icsType.body, { color: titleColor }]}>{title}</Text>
        {!!subtitle && <Text numberOfLines={2} style={[icsType.footnote, { color: theme.colors.textSecondary }]}>{subtitle}</Text>}
      </View>
      {!!value && <Text numberOfLines={1} style={[icsType.callout, styles.value, { color: theme.colors.textSecondary }]}>{value}</Text>}
      {accessory}
      {showChevron && <ChevronRight size={18} color={theme.colors.textMuted} strokeWidth={2.2} />}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <SurfacePressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.colors.cardSecondary }]}
    >
      {content}
    </SurfacePressable>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 28 },
  sectionTitle: { fontSize: 13, lineHeight: 18, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3, marginLeft: 16, marginBottom: 6 },
  group: { borderRadius: 14, overflow: 'hidden' },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  footer: { fontSize: 13, lineHeight: 18, marginHorizontal: 16, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 16, paddingVertical: 10 },
  iconTile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 1 },
  value: { maxWidth: '45%' },
});
