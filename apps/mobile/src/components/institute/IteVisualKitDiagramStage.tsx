import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { Image, type ImageSource } from 'expo-image';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import {
  Check,
  Power,
  RotateCcw,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react-native';
import { Text } from '../ui/Text';
import { useTheme } from '../../hooks/useTheme';
import { iteInk, iteSemantics, iteTint, iteType } from '../../lib/ite-design';
import type { Diagram, Shape } from '../../data/ite-visual-kit/types';

const VISUAL_KIT_ASSETS: Record<string, ImageSource> = {
  '/visual-kit/heart.webp': require('../../../assets/visual-kit/heart.webp'),
  '/visual-kit/digestive-system.webp': require('../../../assets/visual-kit/digestive-system.webp'),
  '/visual-kit/animal-cell.webp': require('../../../assets/visual-kit/animal-cell.webp'),
  '/visual-kit/water-cycle.webp': require('../../../assets/visual-kit/water-cycle.webp'),
};

function renderSvgShape(
  shape: Shape,
  key: string,
  options?: {
    isSelected?: boolean;
    circuitClosed?: boolean;
    partId?: string;
    isDark?: boolean;
  }
) {
  let fill = shape.fill ?? 'none';
  let stroke = shape.stroke ?? 'none';
  let opacity = shape.opacity ?? 1;

  if (options?.partId === 'light-bulb-load' && options.circuitClosed === false) {
    if (fill === '#FEF08A' || fill === '#FACC15' || fill === '#FDE047') {
      fill = options.isDark ? '#334155' : '#E2E8F0';
    }
  }
  if (options?.partId === 'current-direction-flow' && options.circuitClosed === false) {
    opacity = 0.2;
  }

  const common = {
    fill,
    stroke,
    strokeWidth: shape.strokeWidth ?? (options?.isSelected ? 3 : 1.5),
    strokeDasharray: shape.strokeDasharray,
    strokeLinecap: shape.strokeLinecap,
    opacity,
  };

  switch (shape.type) {
    case 'rect':
      return (
        <Rect
          key={key}
          x={shape.x ?? 0}
          y={shape.y ?? 0}
          width={shape.width ?? 0}
          height={shape.height ?? 0}
          rx={shape.rx}
          ry={shape.ry}
          {...common}
        />
      );
    case 'circle':
      return (
        <Circle
          key={key}
          cx={shape.cx ?? 0}
          cy={shape.cy ?? 0}
          r={shape.r ?? 0}
          {...common}
        />
      );
    case 'ellipse':
      return (
        <Ellipse
          key={key}
          cx={shape.cx ?? 0}
          cy={shape.cy ?? 0}
          rx={shape.rx ?? 0}
          ry={shape.ry ?? 0}
          {...common}
        />
      );
    case 'line':
      return (
        <Line
          key={key}
          x1={shape.x1 ?? 0}
          y1={shape.y1 ?? 0}
          x2={shape.x2 ?? 0}
          y2={shape.y2 ?? 0}
          {...common}
        />
      );
    case 'polygon':
      return <Polygon key={key} points={shape.points ?? ''} {...common} />;
    case 'path':
      return <Path key={key} d={shape.d ?? ''} {...common} />;
    case 'text':
      return (
        <SvgText
          key={key}
          x={shape.x ?? 0}
          y={shape.y ?? 0}
          fontSize={shape.fontSize ?? 12}
          fill={shape.fill ?? (options?.isDark ? '#E2E8F0' : '#0F172A')}
          fontWeight="600"
        >
          {shape.text ?? ''}
        </SvgText>
      );
    default:
      return null;
  }
}

export interface IteVisualKitDiagramStageProps {
  diagram: Diagram;
  mode: 'explore' | 'label';
  selectedPartId: string | null;
  onSelectPart: (partId: string) => void;
  labelAnswers?: Record<string, string | null>;
  isSubmitted?: boolean;
  scoreResults?: Record<string, boolean>;
  circuitClosed?: boolean;
  onToggleCircuit?: () => void;
}

export function IteVisualKitDiagramStage({
  diagram,
  mode,
  selectedPartId,
  onSelectPart,
  labelAnswers = {},
  isSubmitted = false,
  scoreResults = {},
  circuitClosed = true,
  onToggleCircuit,
}: IteVisualKitDiagramStageProps) {
  const theme = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const accent = iteInk(theme.isDark);
  const tint = iteTint(theme.isDark);
  const sem = iteSemantics[theme.isDark ? 'dark' : 'light'];

  const [zoom, setZoom] = useState(1);

  const aspect = useMemo(() => {
    if (diagram.aspectRatio) {
      const [w, h] = diagram.aspectRatio.split('/').map(Number);
      if (w > 0 && h > 0) return w / h;
    }
    if (diagram.viewBox.w > 0 && diagram.viewBox.h > 0) {
      return diagram.viewBox.w / diagram.viewBox.h;
    }
    return 4 / 3;
  }, [diagram.aspectRatio, diagram.viewBox]);

  const baseWidth = Math.max(260, Math.min(windowWidth - 64, 520));
  const rawHeight = baseWidth / aspect;
  // Cap tall diagrams (like digestive system) sensibly at zoom=1 so user can see without excessive scrolling
  const baseHeight = Math.min(rawHeight, 440);
  const fittedWidth = baseHeight * aspect;
  const stageWidth = Math.round(fittedWidth * zoom);
  const stageHeight = Math.round(baseHeight * zoom);

  const imageSource = diagram.imageSrc ? VISUAL_KIT_ASSETS[diagram.imageSrc] : undefined;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: theme.colors.card, borderColor: theme.colors.border },
      ]}
    >
      {/* Top Stage Controls */}
      <View style={styles.controlsRow}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom out diagram"
            onPress={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
            disabled={zoom <= 1}
            style={[
              styles.ctrlBtn,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.border,
                opacity: zoom <= 1 ? 0.45 : 1,
              },
            ]}
          >
            <ZoomOut size={16} color={theme.colors.text} />
          </Pressable>

          <Text style={[iteType.caption, { color: theme.colors.textSecondary, fontWeight: '700', minWidth: 42, textAlign: 'center' }]}>
            {Math.round(zoom * 100)}%
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Zoom in diagram"
            onPress={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
            disabled={zoom >= 2.4}
            style={[
              styles.ctrlBtn,
              {
                backgroundColor: theme.colors.surfaceAlt,
                borderColor: theme.colors.border,
                opacity: zoom >= 2.4 ? 0.45 : 1,
              },
            ]}
          >
            <ZoomIn size={16} color={theme.colors.text} />
          </Pressable>

          {zoom > 1 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset diagram zoom"
              onPress={() => setZoom(1)}
              style={[
                styles.ctrlBtn,
                { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.border },
              ]}
            >
              <RotateCcw size={15} color={accent} />
            </Pressable>
          )}
        </View>

        {diagram.supportsCircuitToggle && onToggleCircuit && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={circuitClosed ? 'Open electric circuit switch' : 'Close electric circuit switch'}
            onPress={onToggleCircuit}
            style={[
              styles.circuitBtn,
              {
                backgroundColor: circuitClosed ? `${sem.success}1E` : theme.colors.surfaceAlt,
                borderColor: circuitClosed ? sem.success : theme.colors.border,
              },
            ]}
          >
            {circuitClosed ? (
              <Zap size={15} color={sem.success} />
            ) : (
              <Power size={15} color={theme.colors.textSecondary} />
            )}
            <Text
              style={[
                iteType.caption,
                {
                  color: circuitClosed ? sem.success : theme.colors.textSecondary,
                  fontWeight: '700',
                },
              ]}
            >
              {circuitClosed ? 'Switch: Closed (ON)' : 'Switch: Open (OFF)'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Scrollable Stage */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={zoom > 1}
        contentContainerStyle={styles.stageScrollContent}
      >
        <View
          style={[
            styles.stageCanvas,
            {
              width: stageWidth,
              height: stageHeight,
              backgroundColor: imageSource ? '#FFFFFF' : theme.isDark ? '#0F172A' : '#F8FAFC',
              borderColor: theme.colors.border,
            },
          ]}
        >
          {imageSource ? (
            <Image
              source={imageSource}
              contentFit="contain"
              style={StyleSheet.absoluteFill}
              accessibilityLabel={diagram.imageAlt || diagram.title}
            />
          ) : (
            <Svg
              width={stageWidth}
              height={stageHeight}
              viewBox={`0 0 ${diagram.viewBox.w} ${diagram.viewBox.h}`}
            >
              <G>
                {diagram.decorations.map((shape, idx) =>
                  renderSvgShape(shape, `dec-${idx}`, {
                    circuitClosed,
                    isDark: theme.isDark,
                  })
                )}
              </G>
              {diagram.parts.map((part) => {
                if (!part.shape) return null;
                const shapes = Array.isArray(part.shape) ? part.shape : [part.shape];
                const isSelected = selectedPartId === part.id;
                return (
                  <G key={part.id} onPress={() => onSelectPart(part.id)}>
                    {shapes.map((sh, sIdx) =>
                      renderSvgShape(sh, `${part.id}-${sIdx}`, {
                        isSelected,
                        circuitClosed,
                        partId: part.id,
                        isDark: theme.isDark,
                      })
                    )}
                  </G>
                );
              })}
            </Svg>
          )}

          {/* Cover boxes mask printed text labels during Label It quiz mode */}
          {mode === 'label' &&
            diagram.coverBoxes &&
            diagram.coverBoxes.map((box, idx) => (
              <View
                key={`cover-${idx}`}
                pointerEvents="none"
                style={[
                  styles.coverBox,
                  {
                    left: `${box.x}%`,
                    top: `${box.y}%`,
                    width: `${box.w}%`,
                    height: `${box.h}%`,
                    backgroundColor: theme.isDark ? '#1E293B' : '#E2E8F0',
                    borderColor: theme.colors.border,
                  },
                ]}
              />
            ))}

          {/* Interactive Numbered Hotspot Pins */}
          {diagram.parts.map((part, idx) => {
            const isSelected = selectedPartId === part.id;
            const assigned = labelAnswers[part.id];
            const isCorrect = isSubmitted ? scoreResults[part.id] === true : undefined;
            const isWrong = isSubmitted ? scoreResults[part.id] === false : undefined;

            let pinBg = isSelected ? accent : theme.isDark ? '#1E293B' : '#FFFFFF';
            let pinBorder = isSelected ? '#FFFFFF' : accent;
            let pinTextColor = isSelected ? '#FFFFFF' : accent;

            if (mode === 'label') {
              if (isCorrect) {
                pinBg = '#059669';
                pinBorder = '#FFFFFF';
                pinTextColor = '#FFFFFF';
              } else if (isWrong) {
                pinBg = '#DC2626';
                pinBorder = '#FFFFFF';
                pinTextColor = '#FFFFFF';
              } else if (assigned) {
                pinBg = isSelected ? accent : tint;
                pinBorder = accent;
                pinTextColor = isSelected ? '#FFFFFF' : accent;
              }
            }

            return (
              <Pressable
                key={part.id}
                accessibilityRole="button"
                accessibilityLabel={
                  mode === 'explore'
                    ? `Pin ${idx + 1}: ${part.name}`
                    : `Pin ${idx + 1}${assigned ? `, labeled ${assigned}` : ', unlabeled'}`
                }
                accessibilityState={{ selected: isSelected }}
                onPress={() => onSelectPart(part.id)}
                hitSlop={8}
                style={[
                  styles.pinButton,
                  {
                    left: `${part.anchor.x}%`,
                    top: `${part.anchor.y}%`,
                    backgroundColor: pinBg,
                    borderColor: pinBorder,
                    transform: [{ translateX: -14 }, { translateY: -14 }, { scale: isSelected ? 1.15 : 1 }],
                  },
                ]}
              >
                {mode === 'label' && isCorrect ? (
                  <Check size={13} color="#FFFFFF" />
                ) : mode === 'label' && isWrong ? (
                  <X size={13} color="#FFFFFF" />
                ) : (
                  <Text style={[styles.pinText, { color: pinTextColor }]}>{idx + 1}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Text style={[iteType.caption, { color: theme.colors.textSecondary, marginTop: 8, textAlign: 'center' }]}>
        {mode === 'explore'
          ? 'Tap any numbered pin on the diagram or choose a structure below to inspect.'
          : 'Tap a numbered pin, then pick the matching label from the Word Bank below.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  ctrlBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circuitBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  stageScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stageCanvas: {
    position: 'relative',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverBox: {
    position: 'absolute',
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pinButton: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  pinText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
