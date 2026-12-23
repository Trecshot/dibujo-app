import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Card, Empty, screen } from '../../components/ui';
import { listWorks, type WorkRow } from '../../db/queries';
import type { WorkStatus } from '../../db/schema';
import { formatDisplayDate, formatDuration } from '../../lib/format';
import { colors } from '../../theme';

export default function WorksScreen() {
  const db = useSQLiteContext();
  const [statusFilter, setStatusFilter] = useState<WorkStatus>('in_progress');
  const [query, setQuery] = useState('');
  const [allWorks, setAllWorks] = useState<WorkRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      listWorks(db).then(setAllWorks);
    }, [db]),
  );

  const inProgressCount = useMemo(
    () => allWorks.filter((w) => w.status !== 'completed').length,
    [allWorks],
  );
  const completedCount = useMemo(
    () => allWorks.filter((w) => w.status === 'completed').length,
    [allWorks],
  );

  const visibleWorks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allWorks
      .filter((w) => (statusFilter === 'completed' ? w.status === 'completed' : w.status !== 'completed'))
      .filter((w) => (!q ? true : w.title.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (statusFilter === 'completed') {
          return (b.completed_at ?? '').localeCompare(a.completed_at ?? '') || b.created_at - a.created_at;
        }
        return b.created_at - a.created_at;
      });
  }, [allWorks, query, statusFilter]);

  return (
    <View style={screen.container}>
      <FlatList
        contentContainerStyle={screen.content}
        data={visibleWorks}
        keyExtractor={(w) => String(w.id)}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <View style={styles.segmentRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: statusFilter === 'in_progress' }}
                onPress={() => setStatusFilter('in_progress')}
                style={[styles.segment, statusFilter === 'in_progress' && styles.segmentActive]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    statusFilter === 'in_progress' && styles.segmentTextActive,
                  ]}
                >
                  En progreso ({inProgressCount})
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: statusFilter === 'completed' }}
                onPress={() => setStatusFilter('completed')}
                style={[styles.segment, statusFilter === 'completed' && styles.segmentActive]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    statusFilter === 'completed' && styles.segmentTextActive,
                  ]}
                >
                  Terminadas ({completedCount})
                </Text>
              </Pressable>
            </View>

            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Buscar obra por nombre…"
              placeholderTextColor={colors.muted}
              accessibilityLabel="Buscar obra"
              style={styles.search}
            />

            {statusFilter === 'in_progress' && (
              <Button label="+ Nueva obra" onPress={() => router.push('/work/new')} />
            )}
          </View>
        }
        ListEmptyComponent={
          <Empty
            text={
              query.trim()
                ? `Sin resultados para "${query.trim()}".`
                : statusFilter === 'completed'
                  ? 'Aún no tienes obras terminadas.'
                  : 'Aún no tienes obras en progreso.'
            }
          />
        }
        renderItem={({ item: w }) => {
          const isCompleted = w.status === 'completed';
          return (
            <Pressable accessibilityRole="button" onPress={() => router.push(`/work/${w.id}`)}>
              <Card style={styles.row}>
                {w.cover_uri ? (
                  <Image
                    source={{ uri: w.cover_uri }}
                    style={styles.thumb}
                    contentFit="cover"
                    contentPosition="top"
                  />
                ) : (
                  <View style={[styles.thumb, styles.noThumb]}>
                    <Text style={styles.noThumbText}>Sin foto</Text>
                  </View>
                )}
                <View style={styles.flex}>
                  <View style={styles.titleRow}>
                    <Text style={[screen.title, styles.flex]} numberOfLines={1}>
                      {w.title}
                    </Text>
                    {!isCompleted && (
                      <View style={[styles.statusBadge, styles.statusProgress]}>
                        <Text style={[styles.statusText, styles.statusProgressText]}>
                          En progreso
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={screen.sub}>
                    {isCompleted && w.completed_at
                      ? `Terminada · ${formatDisplayDate(w.completed_at)}`
                      : `Inicio ${formatDisplayDate(w.start_date)} · ${w.phase_count} etapas`}
                  </Text>
                  <Text style={styles.duration}>{formatDuration(w.total_seconds)}</Text>
                </View>
              </Card>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerBlock: { gap: 10 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  segmentActive: { backgroundColor: colors.lime, borderColor: colors.lime },
  segmentText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  segmentTextActive: { color: '#000', fontWeight: '700' },
  search: {
    backgroundColor: colors.surface2,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.text,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 15,
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  flex: { flex: 1, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 64, height: 64, borderRadius: 10 },
  noThumb: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noThumbText: { color: colors.muted, fontSize: 10 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1 },
  statusDone: { borderColor: colors.lime },
  statusProgress: { borderColor: colors.crimson },
  statusText: { fontSize: 11, fontWeight: '700' },
  statusDoneText: { color: colors.lime },
  statusProgressText: { color: colors.crimson },
  duration: { color: colors.lime, fontWeight: '700', fontSize: 14 },
});
