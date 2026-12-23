import { useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useConfirm } from '../../components/ConfirmDialog';
import { PhotoViewerModal } from '../../components/PhotoViewerModal';
import { Card, Empty, screen } from '../../components/ui';
import {
  deletePracticeSession,
  listBlockHistorySummaries,
  listFreeSessions,
  listSessionsByBlock,
  type BlockHistorySummary,
} from '../../db/queries';
import type { PracticeSession } from '../../db/schema';
import { formatDuration, formatISODate, formatShortDateRange } from '../../lib/format';
import { colors } from '../../theme';

type Filter = 'all' | 'blocks' | 'free';

const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todo' },
  { value: 'blocks', label: 'Bloques' },
  { value: 'free', label: 'Libres' },
];

export default function HistoryScreen() {
  const db = useSQLiteContext();
  const confirm = useConfirm();
  const [filter, setFilter] = useState<Filter>('all');
  const [blocks, setBlocks] = useState<BlockHistorySummary[]>([]);
  const [freeSessions, setFreeSessions] = useState<PracticeSession[]>([]);
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [childrenMap, setChildrenMap] = useState<Record<number, PracticeSession[]>>({});
  const [viewer, setViewer] = useState<{ uri: string; caption: string } | null>(null);
  const expandedRef = useRef(expanded);
  expandedRef.current = expanded;

  const load = useCallback(async () => {
    const [blockRows, freeRows] = await Promise.all([
      listBlockHistorySummaries(db),
      listFreeSessions(db),
    ]);
    setBlocks(blockRows);
    setFreeSessions(freeRows);

    // Refresca únicamente los bloques que están abiertos actualmente
    const openIds = Object.entries(expandedRef.current)
      .filter(([, isOpen]) => isOpen)
      .map(([id]) => Number(id));

    if (openIds.length === 0) {
      setChildrenMap({});
      return;
    }

    const entries = await Promise.all(
      openIds.map(async (id) => [id, await listSessionsByBlock(db, id)] as const),
    );
    setChildrenMap(Object.fromEntries(entries));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const toggleBlock = async (blockId: number) => {
    const nextOpen = !expanded[blockId];
    setExpanded((prev) => ({ ...prev, [blockId]: nextOpen }));
    if (nextOpen && !childrenMap[blockId]) {
      const rows = await listSessionsByBlock(db, blockId);
      setChildrenMap((prev) => ({ ...prev, [blockId]: rows }));
    }
  };

  const confirmDeleteSession = (s: PracticeSession, blockName?: string) => {
    if (s.block_id !== null) {
      confirm({
        title: 'Eliminar sesión',
        message: `¿Cómo quieres eliminar este registro de "${blockName ?? 'este bloque'}"?`,
        actions: [
          {
            label: 'Eliminar y revertir día',
            variant: 'primary',
            onPress: async () => {
              await deletePracticeSession(db, s.id, true);
              await load();
            },
          },
          {
            label: 'Solo eliminar registro',
            variant: 'danger',
            onPress: async () => {
              await deletePracticeSession(db, s.id, false);
              await load();
            },
          },
          { label: 'Cancelar', variant: 'ghost' },
        ],
      });
      return;
    }

    confirm({
      title: 'Eliminar sesión',
      message: '¿Eliminar esta sesión libre del historial?',
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        {
          label: 'Eliminar',
          variant: 'primary',
          onPress: async () => {
            await deletePracticeSession(db, s.id, false);
            await load();
          },
        },
      ],
    });
  };

  const showBlocks = filter === 'all' || filter === 'blocks';
  const showFree = filter === 'all' || filter === 'free';
  const hasVisibleContent =
    (showBlocks && blocks.length > 0) || (showFree && freeSessions.length > 0);

  return (
    <View style={screen.container}>
      <ScrollView contentContainerStyle={screen.content}>
        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = f.value === filter;
            return (
              <Pressable
                key={f.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(f.value)}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {!hasVisibleContent && (
          <Empty
            text={
              filter === 'blocks'
                ? 'Aún no tienes sesiones registradas en bloques.'
                : filter === 'free'
                  ? 'Aún no tienes sesiones libres registradas.'
                  : 'Aún no hay sesiones de entrenamiento.'
            }
          />
        )}

        {showBlocks && blocks.length > 0 && (
          <View style={styles.section}>
            {filter === 'all' && <Text style={styles.sectionTitle}>Bloques</Text>}
            {blocks.map((b) => {
              const isOpen = Boolean(expanded[b.block_id]);
              const sessions = childrenMap[b.block_id];
              const isCompleted = b.completed === 1 || b.completed_days >= b.total_days;
              const photosLabel =
                b.photo_count === 0
                  ? 'Sin fotos'
                  : b.photo_count === 1
                    ? '1 foto'
                    : `${b.photo_count} fotos`;

              return (
                <Card key={b.block_id} style={styles.blockCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => toggleBlock(b.block_id)}
                    style={styles.parentRow}
                  >
                    {b.cover_uri ? (
                      <Image
                        source={{ uri: b.cover_uri }}
                        style={styles.thumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={[styles.thumb, styles.emptyThumb]}>
                        <Text style={styles.emptyThumbText}>{b.completed_days}/{b.total_days}</Text>
                      </View>
                    )}

                    <View style={styles.flex}>
                      <View style={styles.titleRow}>
                        <Text style={[screen.title, styles.flex]} numberOfLines={1}>
                          {b.block_name}
                        </Text>
                        <View
                          style={[
                            styles.statusBadge,
                            isCompleted ? styles.statusDone : styles.statusProgress,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusText,
                              isCompleted ? styles.statusDoneText : styles.statusProgressText,
                            ]}
                          >
                            {isCompleted ? 'Completado' : 'En progreso'}
                          </Text>
                        </View>
                      </View>

                      <Text style={screen.sub}>
                        {b.completed_days}/{b.total_days} días · {formatShortDateRange(b.first_session_at, b.last_session_at)}
                      </Text>

                      <View style={styles.metaRow}>
                        <Text style={styles.metaHighlight}>
                          {formatDuration(b.total_seconds)}
                        </Text>
                        <Text style={screen.sub}>· {photosLabel}</Text>
                        <Text style={styles.chevron}>{isOpen ? '▴' : '▾'}</Text>
                      </View>
                    </View>
                  </Pressable>

                  {isOpen && (
                    <View style={styles.accordionBody}>
                      {!sessions ? (
                        <Text style={screen.sub}>Cargando sesiones…</Text>
                      ) : (
                        sessions.map((s, idx) => {
                          const dayNum = s.day_number ?? idx + 1;
                          const isManual = s.source === 'manual';
                          return (
                            <Pressable
                              key={s.id}
                              onLongPress={() => confirmDeleteSession(s, b.block_name)}
                              accessibilityHint="Mantén pulsado para eliminar"
                              style={styles.childRow}
                            >
                              {s.photo_uri ? (
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`Ver foto Día ${dayNum}`}
                                  onPress={() =>
                                    setViewer({
                                      uri: s.photo_uri!,
                                      caption: `${b.block_name} · Día ${dayNum}/${b.total_days}`,
                                    })
                                  }
                                >
                                  <Image
                                    source={{ uri: s.photo_uri }}
                                    style={styles.childThumb}
                                    contentFit="cover"
                                  />
                                </Pressable>
                              ) : (
                                <View style={[styles.childThumb, styles.emptyThumb]}>
                                  <Text style={styles.noPhotoText}>Sin foto</Text>
                                </View>
                              )}

                              <View style={styles.flex}>
                                <View style={styles.titleRow}>
                                  <Text style={styles.childTitle}>
                                    Día {dayNum}/{b.total_days}
                                  </Text>
                                  <View
                                    style={[
                                      styles.sourceBadge,
                                      isManual ? styles.badgeManual : styles.badgeTimer,
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.sourceText,
                                        isManual ? styles.badgeManualText : styles.badgeTimerText,
                                      ]}
                                    >
                                      {isManual ? 'Manual' : 'Timer'}
                                    </Text>
                                  </View>
                                </View>
                                <Text style={screen.sub}>
                                  {formatISODate(s.completed_at)} · {formatDuration(s.duration_seconds)}
                                </Text>
                                {s.note ? (
                                  <Text style={styles.note} numberOfLines={2}>
                                    {s.note}
                                  </Text>
                                ) : !s.photo_uri ? (
                                  <Text style={styles.mutedNote}>Sin foto de evidencia</Text>
                                ) : null}
                              </View>
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                  )}
                </Card>
              );
            })}
          </View>
        )}

        {showFree && freeSessions.length > 0 && (
          <View style={styles.section}>
            {filter === 'all' && <Text style={styles.sectionTitle}>Sesiones libres</Text>}
            {freeSessions.map((s) => {
              const isManual = s.source === 'manual';
              return (
                <Pressable
                  key={s.id}
                  onLongPress={() => confirmDeleteSession(s)}
                  accessibilityHint="Mantén pulsado para eliminar"
                >
                  <Card style={styles.parentRow}>
                    {s.photo_uri ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Ver foto de sesión libre"
                        onPress={() =>
                          setViewer({
                            uri: s.photo_uri!,
                            caption: `Sesión libre · ${formatISODate(s.completed_at)}`,
                          })
                        }
                      >
                        <Image
                          source={{ uri: s.photo_uri }}
                          style={styles.thumb}
                          contentFit="cover"
                        />
                      </Pressable>
                    ) : (
                      <View style={[styles.thumb, styles.emptyThumb]}>
                        <Text style={styles.noPhotoText}>Sin foto</Text>
                      </View>
                    )}

                    <View style={styles.flex}>
                      <View style={styles.titleRow}>
                        <Text style={[screen.text, styles.flex]} numberOfLines={1}>
                          Sesión libre
                        </Text>
                        <View
                          style={[
                            styles.sourceBadge,
                            isManual ? styles.badgeManual : styles.badgeTimer,
                          ]}
                        >
                          <Text
                            style={[
                              styles.sourceText,
                              isManual ? styles.badgeManualText : styles.badgeTimerText,
                            ]}
                          >
                            {isManual ? 'Manual' : 'Timer'}
                          </Text>
                        </View>
                      </View>
                      <Text style={screen.sub}>{formatISODate(s.completed_at)}</Text>
                      <Text style={styles.metaHighlight}>
                        {formatDuration(s.duration_seconds)}
                      </Text>
                    </View>
                  </Card>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <PhotoViewerModal
        uri={viewer?.uri ?? null}
        caption={viewer?.caption}
        onClose={() => setViewer(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: { backgroundColor: colors.lime, borderColor: colors.lime },
  filterText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  filterTextActive: { color: '#000', fontWeight: '700' },
  section: { gap: 10 },
  sectionTitle: { color: colors.muted, fontSize: 13, fontWeight: '700', marginTop: 4 },
  blockCard: { gap: 10 },
  parentRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  flex: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  metaHighlight: { color: colors.lime, fontWeight: '700', fontSize: 13 },
  chevron: { color: colors.muted, fontSize: 15, marginLeft: 'auto', fontWeight: '700' },
  thumb: { width: 58, height: 58, borderRadius: 10 },
  childThumb: { width: 56, height: 56, borderRadius: 8 },
  emptyThumb: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyThumbText: { color: colors.lime, fontSize: 13, fontWeight: '700' },
  noPhotoText: { color: colors.muted, fontSize: 10, textAlign: 'center' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1 },
  statusDone: { borderColor: colors.lime },
  statusProgress: { borderColor: colors.crimson },
  statusText: { fontSize: 11, fontWeight: '700' },
  statusDoneText: { color: colors.lime },
  statusProgressText: { color: colors.crimson },
  accordionBody: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
    gap: 10,
  },
  childRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: colors.surface2,
    borderRadius: 10,
    padding: 8,
  },
  childTitle: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
  sourceBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  badgeTimer: { borderColor: colors.lime },
  badgeManual: { borderColor: colors.crimson },
  sourceText: { fontSize: 11, fontWeight: '700' },
  badgeTimerText: { color: colors.lime },
  badgeManualText: { color: colors.crimson },
  note: { color: colors.text, fontSize: 12, marginTop: 2 },
  mutedNote: { color: colors.muted, fontSize: 12, fontStyle: 'italic' },
});
