import { Text } from './Text';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../common/Button';
import { useTheme } from '../../hooks/useTheme';

// Bound rich rows inside existing scroll layouts; do not nest virtualized lists.
const pageSize = 20;

export function PagedContent<T>({ items, initialItemIndex = 0, children }: { items: T[]; initialItemIndex?: number; children: (item: T, index: number) => React.ReactNode }) {
  const initialPage = Math.floor(Math.max(0, initialItemIndex) / pageSize);
  const [page, setPage] = useState(initialPage), theme = useTheme();
  useEffect(() => setPage(initialPage), [items, initialPage]);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages - 1);
  return <>
    {items.slice(current * pageSize, (current + 1) * pageSize).map((item, index) => children(item, current * pageSize + index))}
    {pages > 1 && <View style={{ gap: 8, marginVertical: 16 }}><Text accessibilityLiveRegion="polite" style={{ color: theme.colors.textSecondary, fontSize: 14 }}>Page {current + 1} of {pages} · {items.length} items</Text><View style={{ flexDirection: 'row', gap: 12 }}><Button title="Previous page" variant="outline" disabled={current === 0} onPress={() => setPage(current - 1)} style={{ flex: 1 }} /><Button title="Next page" variant="outline" disabled={current + 1 === pages} onPress={() => setPage(current + 1)} style={{ flex: 1 }} /></View></View>}
  </>;
}
