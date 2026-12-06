import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SheetModal, SheetDragHandle } from './SheetModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MoreHorizontal, type LucideIcon } from 'lucide-react-native';
import { Text } from './Text';
import { HeaderIconButton } from './AppHeader';
import { useTheme } from '../../hooks/useTheme';
import { icsInk, icsSeparator, icsType, tapHaptic } from '../../lib/ics-design';

export interface ActionMenuItem {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
}

/**
 * One "•••" button that opens an iOS-style action sheet. Use it instead of
 * rows of small secondary buttons.
 */
export function ActionMenu({ items, accessibilityLabel = 'More actions', title, trigger }: {
  items: ActionMenuItem[];
  accessibilityLabel?: string;
  title?: string;
  /** Custom trigger; receives the open function. */
  trigger?: (open: () => void) => React.ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const show = () => { tapHaptic('selection'); setOpen(true); };
  const visible = items.filter(Boolean);
  if (!visible.length) return null;

  return (
    <>
      {trigger ? trigger(show) : (
        <HeaderIconButton accessibilityLabel={accessibilityLabel} onPress={show}>
          <MoreHorizontal size={22} color={icsInk(theme.isDark)} />
        </HeaderIconButton>
      )}
      <SheetModal visible={open} onClose={() => setOpen(false)} closeAccessibilityLabel="Close menu">
        <SheetDragHandle>
          <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
            <View style={[styles.group, { backgroundColor: theme.colors.card }]}>
              {!!title && <Text style={[icsType.footnote, styles.title, { color: theme.colors.textSecondary }]}>{title}</Text>}
              {visible.map((item, index) => {
                const Icon = item.icon;
                const color = item.disabled ? theme.colors.textMuted : item.destructive ? theme.colors.danger : icsInk(theme.isDark);
                return (
                  <React.Fragment key={item.label}>
                    {(index > 0 || !!title) && <View style={[styles.separator, { backgroundColor: icsSeparator(theme.isDark) }]} />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !!item.disabled }}
                      disabled={item.disabled}
                      onPress={() => { setOpen(false); item.onPress(); }}
                      style={({ pressed }) => [styles.item, pressed && { backgroundColor: theme.colors.cardSecondary }]}
                    >
                      {Icon && <Icon size={19} color={color} />}
                      <Text style={[styles.itemLabel, { color }]}>{item.label}</Text>
                    </Pressable>
                  </React.Fragment>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpen(false)}
              style={({ pressed }) => [styles.group, styles.cancel, { backgroundColor: pressed ? theme.colors.cardSecondary : theme.colors.card }]}
            >
              <Text style={[styles.itemLabel, { color: icsInk(theme.isDark), fontWeight: '700' }]}>Cancel</Text>
            </Pressable>
          </View>
        </SheetDragHandle>
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 10, gap: 8, width: '100%', maxWidth: 560, alignSelf: 'center' },
  group: { borderRadius: 14, overflow: 'hidden' },
  title: { textAlign: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  separator: { height: StyleSheet.hairlineWidth },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, paddingHorizontal: 16 },
  itemLabel: { fontSize: 18, lineHeight: 23, fontWeight: '500' },
  cancel: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
});
