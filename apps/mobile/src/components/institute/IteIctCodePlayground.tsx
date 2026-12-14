import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { Eraser, Play, RotateCcw, Terminal } from 'lucide-react-native';
import { Card, SegmentedControl } from '../ui';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSemantics, iteTint, iteType } from '../../lib/ite-design';
import { DEFAULT_EXAMPLE, PLAYGROUND_EXAMPLES } from '../../data/ite-ict-lab/examples';
import {
  MAX_PLAYGROUND_BYTES,
  buildMobilePlaygroundHtml,
  computeProjectByteSize,
  parsePlaygroundConsoleMessage,
  type PlaygroundConsoleEntry,
} from '../../data/ite-ict-lab/rules';
import { showAlert } from '../ui/AppDialog';

type EditorTab = 'html' | 'css' | 'js';

export interface IteIctCodePlaygroundProps {
  onDirtyChange?: (dirty: boolean) => void;
}

export function IteIctCodePlayground({ onDirtyChange }: IteIctCodePlaygroundProps = {}) {
  const theme = useTheme();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const [selectedExampleId, setSelectedExampleId] = useState(DEFAULT_EXAMPLE.id);
  const [htmlCode, setHtmlCode] = useState(DEFAULT_EXAMPLE.html);
  const [cssCode, setCssCode] = useState(DEFAULT_EXAMPLE.css);
  const [jsCode, setJsCode] = useState(DEFAULT_EXAMPLE.js);
  const [activeEditorTab, setActiveEditorTab] = useState<EditorTab>('html');
  const [autoRun, setAutoRun] = useState(false);

  const runCounterRef = useRef(0);
  const [previewHtml, setPreviewHtml] = useState(() =>
    buildMobilePlaygroundHtml(DEFAULT_EXAMPLE.html, DEFAULT_EXAMPLE.css, DEFAULT_EXAMPLE.js, 0)
  );
  const [consoleEntries, setConsoleEntries] = useState<PlaygroundConsoleEntry[]>([]);

  const currentExample = useMemo(
    () => PLAYGROUND_EXAMPLES.find((ex) => ex.id === selectedExampleId) ?? DEFAULT_EXAMPLE,
    [selectedExampleId]
  );

  const isDirty =
    htmlCode !== currentExample.html ||
    cssCode !== currentExample.css ||
    jsCode !== currentExample.js;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    return () => {
      onDirtyChange?.(false);
    };
  }, [onDirtyChange]);

  const byteSize = useMemo(
    () => computeProjectByteSize(htmlCode, cssCode, jsCode),
    [htmlCode, cssCode, jsCode]
  );
  const isOverLimit = byteSize > MAX_PLAYGROUND_BYTES;

  const runPreview = useCallback((h: string, c: string, j: string) => {
    runCounterRef.current += 1;
    setConsoleEntries([]);
    setPreviewHtml(buildMobilePlaygroundHtml(h, c, j, runCounterRef.current));
  }, []);

  useEffect(() => {
    if (!autoRun || isOverLimit) return;
    const timer = setTimeout(() => {
      runPreview(htmlCode, cssCode, jsCode);
    }, 550);
    return () => clearTimeout(timer);
  }, [autoRun, isOverLimit, htmlCode, cssCode, jsCode, runPreview]);

  const applyExample = useCallback(
    (exampleId: string) => {
      const next = PLAYGROUND_EXAMPLES.find((ex) => ex.id === exampleId);
      if (!next) return;
      setSelectedExampleId(next.id);
      setHtmlCode(next.html);
      setCssCode(next.css);
      setJsCode(next.js);
      runPreview(next.html, next.css, next.js);
    },
    [runPreview]
  );

  const handleSelectExample = useCallback(
    (exampleId: string) => {
      if (exampleId === selectedExampleId) return;
      if (isDirty) {
        showAlert(
          'Discard Current Edits?',
          'Loading another starter example will replace your current code.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Load Example', style: 'destructive', onPress: () => applyExample(exampleId) },
          ]
        );
      } else {
        applyExample(exampleId);
      }
    },
    [selectedExampleId, isDirty, applyExample]
  );

  const handleReset = useCallback(() => {
    const doReset = () => {
      setHtmlCode(currentExample.html);
      setCssCode(currentExample.css);
      setJsCode(currentExample.js);
      runPreview(currentExample.html, currentExample.css, currentExample.js);
    };
    if (isDirty) {
      showAlert(
        'Reset Code?',
        `Reset to the default "${currentExample.title}" snippet?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Reset', style: 'destructive', onPress: doReset },
        ]
      );
    } else {
      doReset();
    }
  }, [currentExample, isDirty, runPreview]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    const entry = parsePlaygroundConsoleMessage(event.nativeEvent.data);
    if (!entry) return;
    setConsoleEntries((prev) => [...prev.slice(-149), entry]);
  }, []);

  const activeValue =
    activeEditorTab === 'html' ? htmlCode : activeEditorTab === 'css' ? cssCode : jsCode;

  const handleCodeChange = useCallback(
    (text: string) => {
      if (activeEditorTab === 'html') setHtmlCode(text);
      else if (activeEditorTab === 'css') setCssCode(text);
      else setJsCode(text);
    },
    [activeEditorTab]
  );

  return (
    <View style={styles.sectionGap}>
      {/* Starter Examples */}
      <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700' }]}>
          Starter Examples
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {PLAYGROUND_EXAMPLES.map((ex) => {
            const active = ex.id === selectedExampleId;
            return (
              <Pressable
                key={ex.id}
                accessibilityRole="button"
                accessibilityLabel={`Load example ${ex.title}`}
                onPress={() => handleSelectExample(ex.id)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? accent : theme.colors.surfaceAlt,
                    borderColor: active ? accent : theme.colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    iteType.footnote,
                    { color: active ? '#FFFFFF' : theme.colors.text, fontWeight: '700' },
                  ]}
                >
                  {ex.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.toolbarRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Run playground code"
            disabled={isOverLimit}
            onPress={() => runPreview(htmlCode, cssCode, jsCode)}
            style={[
              styles.actionBtn,
              {
                backgroundColor: accent,
                borderColor: accent,
                opacity: isOverLimit ? 0.5 : 1,
              },
            ]}
          >
            <Play size={15} color="#FFFFFF" />
            <Text style={[iteType.footnote, { color: '#FFFFFF', fontWeight: '700' }]}>
              Run Code
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset code to example template"
            onPress={handleReset}
            style={[
              styles.actionBtn,
              { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
            ]}
          >
            <RotateCcw size={15} color={theme.colors.text} />
            <Text style={[iteType.footnote, { color: theme.colors.text, fontWeight: '600' }]}>
              Reset
            </Text>
          </Pressable>

          <View style={styles.autoRunRow}>
            <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '600' }]}>
              Auto-run
            </Text>
            <Switch
              accessibilityLabel="Toggle auto-run preview"
              value={autoRun}
              onValueChange={setAutoRun}
              trackColor={{ false: theme.colors.border, true: accent }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        <Text
          style={[
            iteType.caption,
            { color: isOverLimit ? sem.danger : theme.colors.textMuted, marginTop: 8 },
          ]}
        >
          Project size: {(byteSize / 1024).toFixed(1)} / 100 KB
          {isOverLimit ? ' — Exceeds limit, shorten code to run.' : ''}
        </Text>
      </Card>

      {/* Code Editor */}
      <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <SegmentedControl<EditorTab>
          accessibilityLabel="Code editor language tab"
          value={activeEditorTab}
          onChange={setActiveEditorTab}
          options={[
            { value: 'html', label: 'HTML' },
            { value: 'css', label: 'CSS' },
            { value: 'js', label: 'JS' },
          ]}
        />

        <TextInput
          accessibilityLabel={`${activeEditorTab.toUpperCase()} code editor`}
          value={activeValue}
          onChangeText={handleCodeChange}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          textAlignVertical="top"
          style={[
            styles.codeInput,
            {
              color: theme.colors.text,
              backgroundColor: theme.colors.surfaceAlt,
              borderColor: theme.colors.border,
              fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
            },
          ]}
        />
      </Card>

      {/* Live Preview */}
      <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <Text style={[iteType.headline, { color: theme.colors.text, marginBottom: 8 }]}>
          Live Preview
        </Text>
        <View style={[styles.previewBox, { borderColor: theme.colors.border }]}>
          <WebView
            originWhitelist={['*']}
            source={{ html: previewHtml }}
            javaScriptEnabled
            onMessage={handleWebViewMessage}
            style={{ flex: 1, backgroundColor: '#FFFFFF' }}
          />
        </View>
      </Card>

      {/* Console Output */}
      <Card style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }]}>
        <View style={styles.consoleHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Terminal size={16} color={accent} />
            <Text style={[iteType.headline, { color: theme.colors.text }]}>
              Console ({consoleEntries.length})
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear console output"
            onPress={() => setConsoleEntries([])}
            style={[styles.clearConsoleBtn, { backgroundColor: tint }]}
          >
            <Eraser size={14} color={accent} />
            <Text style={[iteType.caption, { color: accent, fontWeight: '700' }]}>Clear</Text>
          </Pressable>
        </View>

        {consoleEntries.length === 0 ? (
          <Text style={[iteType.caption, { color: theme.colors.textMuted, marginTop: 8 }]}>
            No console output yet. Use console.log(...) and tap Run Code.
          </Text>
        ) : (
          <View style={{ marginTop: 8, gap: 6 }}>
            {consoleEntries.map((entry, idx) => {
              const color =
                entry.level === 'error'
                  ? sem.danger
                  : entry.level === 'warn'
                    ? sem.warning
                    : theme.colors.text;
              return (
                <View
                  key={`${entry.timestamp}-${idx}`}
                  style={[styles.consoleLine, { backgroundColor: theme.colors.surfaceAlt }]}
                >
                  <Text
                    style={[
                      iteType.caption,
                      {
                        color,
                        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
                      },
                    ]}
                  >
                    [{entry.level.toUpperCase()}] {entry.text}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionGap: { gap: 14 },
  card: { padding: 14, borderRadius: 16, borderWidth: 1 },
  chipRow: { gap: 8, paddingVertical: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  autoRunRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginLeft: 'auto',
  },
  codeInput: {
    marginTop: 10,
    minHeight: 190,
    maxHeight: 280,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    lineHeight: 19,
  },
  previewBox: {
    height: 240,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  consoleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearConsoleBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  consoleLine: {
    padding: 8,
    borderRadius: 8,
  },
});
