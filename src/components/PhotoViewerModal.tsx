import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme';

const ZOOM_LEVELS = [1, 2, 3] as const;

interface Props {
  uri: string | null;
  caption?: string;
  onClose: () => void;
}

export function PhotoViewerModal({ uri, caption, onClose }: Props) {
  const { width, height } = useWindowDimensions();
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    setZoom(1);
  }, [uri]);

  const cycleZoom = () => {
    const idx = ZOOM_LEVELS.indexOf(zoom as (typeof ZOOM_LEVELS)[number]);
    setZoom(ZOOM_LEVELS[(idx + 1) % ZOOM_LEVELS.length]);
  };

  const imgWidth = width * zoom;
  const imgHeight = Math.max(height * 0.72, 320) * zoom;

  return (
    <Modal visible={uri !== null} transparent={false} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.header}>
          <Text style={styles.caption} numberOfLines={1}>
            {caption ?? 'Evidencia'}
          </Text>
          <View style={styles.headerActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Zoom ${zoom}x`}
              onPress={cycleZoom}
              style={styles.pill}
            >
              <Text style={styles.pillText}>{zoom}x</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              onPress={onClose}
              style={[styles.pill, styles.closePill]}
            >
              <Text style={styles.closeText}>Cerrar</Text>
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={styles.viewport}
          contentContainerStyle={styles.scrollContent}
          maximumZoomScale={3}
          minimumZoomScale={1}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
        >
          <ScrollView
            horizontal
            contentContainerStyle={styles.scrollContent}
            showsHorizontalScrollIndicator={false}
          >
            <Pressable onPress={cycleZoom} accessibilityHint="Toca para alternar zoom">
              {uri && (
                <Image
                  source={{ uri }}
                  style={{ width: imgWidth, height: imgHeight }}
                  contentFit="contain"
                />
              )}
            </Pressable>
          </ScrollView>
        </ScrollView>

        <Text style={styles.hint}>Toca la imagen o el botón {zoom}x para hacer zoom</Text>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 12,
  },
  caption: { color: colors.text, fontSize: 15, fontWeight: '600', flex: 1 },
  headerActions: { flexDirection: 'row', gap: 8 },
  pill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.lime,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillText: { color: colors.lime, fontWeight: '700', fontSize: 14 },
  closePill: { borderColor: colors.border, backgroundColor: colors.surface2 },
  closeText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  viewport: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  hint: {
    color: colors.muted,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 10,
  },
});
