import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { Text } from './Text';
import { useTheme } from '../../hooks/useTheme';
import { icsFill, tapHaptic } from '../../lib/ics-design';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  /** Small count shown after the label. */
  badge?: number;
}

/** iOS segmented control with a sliding thumb. Equal-width segments. */
export function SegmentedControl<T extends string>({ options, value, onChange, style, accessibilityLabel }: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex(option => option.value === value));
  const segment = options.length ? (width - 4) / options.length : 0;
  const x = useSharedValue(index * segment);

  useEffect(() => {
    x.value = reduced ? index * segment : withSpring(index * segment, { damping: 22, stiffness: 260, mass: 0.7 });
  }, [index, segment, reduced, x]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: icsFill(theme.isDark) }, style]}
    >
      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.thumb, { width: segment, backgroundColor: theme.isDark ? '#636366' : '#FFFFFF' }, thumb]}
        />
      )}
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            accessibilityHint={option.badge ? `${option.badge} new` : undefined}
            onPress={() => { if (!selected) { tapHaptic('selection'); onChange(option.value); } }}
            style={[styles.segment, options.length > 3 && { paddingHorizontal: 2 }]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.label, { color: theme.colors.text, fontWeight: selected ? '600' : '500' }]}>
              {option.label}{option.badge ? ` · ${option.badge}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 10, padding: 2, minHeight: 36 },
  thumb: {
    position: 'absolute', top: 2, bottom: 2, left: 2, borderRadius: 8,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, minHeight: 32 },
  label: { fontSize: 13, lineHeight: 18 },
});
