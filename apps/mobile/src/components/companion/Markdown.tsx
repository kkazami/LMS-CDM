import React, { useMemo } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { parseMarkdown, type Block, type Inline } from '@lms/companions';
import { Text } from '../ui/Text';

type Colors = { text: string; strong: string; muted: string; link: string; codeBg: string };

function InlineNodes({ nodes, colors, onLink }: { nodes: Inline[]; colors: Colors; onLink: (href: string) => void }) {
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.type) {
          case 'text': return <React.Fragment key={i}>{n.text}</React.Fragment>;
          case 'bold': return <Text key={i} style={{ fontWeight: '700', color: colors.strong }}><InlineNodes nodes={n.children} colors={colors} onLink={onLink} /></Text>;
          case 'italic': return <Text key={i} style={{ fontStyle: 'italic' }}><InlineNodes nodes={n.children} colors={colors} onLink={onLink} /></Text>;
          case 'code': return <Text key={i} style={[styles.code, { backgroundColor: colors.codeBg }]}>{n.text}</Text>;
          case 'link': return <Text key={i} accessibilityRole="link" onPress={() => onLink(n.href)} style={{ color: colors.link, textDecorationLine: 'underline', fontWeight: '600' }}><InlineNodes nodes={n.children} colors={colors} onLink={onLink} /></Text>;
        }
      })}
    </>
  );
}

function BlockNode({ block, colors, onLink }: { block: Block; colors: Colors; onLink: (href: string) => void }) {
  const base = [styles.body, { color: colors.text }];
  switch (block.type) {
    case 'paragraph': return <Text style={base}><InlineNodes nodes={block.children} colors={colors} onLink={onLink} /></Text>;
    case 'heading': return <Text style={[base, { fontWeight: '700', color: colors.strong }]}><InlineNodes nodes={block.children} colors={colors} onLink={onLink} /></Text>;
    case 'quote': return <View style={[styles.quote, { borderColor: colors.muted }]}><Text style={[base, { color: colors.muted }]}><InlineNodes nodes={block.children} colors={colors} onLink={onLink} /></Text></View>;
    case 'code': return <View style={[styles.codeBlock, { backgroundColor: colors.codeBg }]}><Text selectable style={[styles.mono, { color: colors.strong }]}>{block.text}</Text></View>;
    case 'list':
      return (
        <View style={styles.list}>
          {block.items.map((item, i) => (
            <View key={i} style={styles.item}>
              <Text style={[base, styles.marker, { color: colors.muted }]}>{block.ordered ? `${i + 1}.` : '•'}</Text>
              <Text style={[base, styles.itemText]}><InlineNodes nodes={item} colors={colors} onLink={onLink} /></Text>
            </View>
          ))}
        </View>
      );
  }
}

/** Safe Markdown for assistant replies: no HTML, only http(s) or in-app links. */
export function Markdown({ text, colors }: { text: string; colors: Colors }) {
  const router = useRouter();
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  const onLink = (href: string) => {
    if (href.startsWith('/')) router.push(href as never);
    else void Linking.openURL(href);
  };
  return <View style={styles.root}>{blocks.map((b, i) => <BlockNode key={i} block={b} colors={colors} onLink={onLink} />)}</View>;
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  body: { fontSize: 15, lineHeight: 21 },
  code: { fontFamily: 'monospace', fontSize: 13, borderRadius: 4 },
  codeBlock: { borderRadius: 10, padding: 10 },
  mono: { fontFamily: 'monospace', fontSize: 13, lineHeight: 18 },
  quote: { borderLeftWidth: 2, paddingLeft: 10 },
  list: { gap: 4 },
  item: { flexDirection: 'row', gap: 6 },
  marker: { minWidth: 14 },
  itemText: { flex: 1 },
});
