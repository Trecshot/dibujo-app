import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useConfirm } from '../../components/ConfirmDialog';
import { FinishWorkModal, type FinishWorkPayload } from '../../components/FinishWorkModal';
import { PhotoViewerModal } from '../../components/PhotoViewerModal';
import { Button, Card, Field, screen } from '../../components/ui';
import {
  addPhase,
  completeWork,
  deletePhase,
  deleteWork,
  getWork,
  listPhases,
  pausePhase,
  reopenWork,
  setPhaseDuration,
  setPhasePhoto,
  startPhase,
} from '../../db/queries';
import type { Phase, Work } from '../../db/schema';
import { formatClock, formatDisplayDate, formatDuration } from '../../lib/format';
import { pickAndPersistPhoto } from '../../lib/photos';
import { colors } from '../../theme';

const elapsed = (p: Phase, now: number): number =>
  p.duration_seconds + (p.started_at ? Math.max(0, Math.floor((now - p.started_at) / 1000)) : 0);

interface SlideItem {
  key: string;
  label: string;
  uri: string;
}

export default function WorkDetail() {
  const db = useSQLiteContext();
  const confirm = useConfirm();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const workId = Number(id);
  const [work, setWork] = useState<Work | null>(null);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [now, setNow] = useState(Date.now());
  const [newPhase, setNewPhase] = useState('');
  const [editing, setEditing] = useState<{ id: number; value: string } | null>(null);
  const [menuPhase, setMenuPhase] = useState<Phase | null>(null);
  const [showStages, setShowStages] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [viewer, setViewer] = useState<{ uri: string; caption: string } | null>(null);

  const load = useCallback(async () => {
    setWork(await getWork(db, workId));
    setPhases(await listPhases(db, workId));
  }, [db, workId]);

  useEffect(() => {
    load();
  }, [load]);

  const anyRunning = phases.some((p) => p.started_at !== null);
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [anyRunning]);

  const stageSum = phases.reduce((acc, p) => acc + elapsed(p, now), 0);
  const displayTotal = work?.manual_total_seconds ?? stageSum;

  const toggle = async (p: Phase) => {
    if (p.started_at) await pausePhase(db, p.id);
    else await startPhase(db, p.id);
    setNow(Date.now());
    await load();
  };

  const attach = async (p: Phase, camera: boolean) => {
    const uri = await pickAndPersistPhoto(camera);
    if (!uri) return;
    await setPhasePhoto(db, p.id, uri);
    await load();
  };

  const saveEdit = async () => {
    if (!editing) return;
    const mins = Number(editing.value.replace(',', '.'));
    if (Number.isFinite(mins) && mins >= 0) {
      await setPhaseDuration(db, editing.id, mins * 60);
      await load();
    }
    setEditing(null);
  };

  const handleFinish = async (payload: FinishWorkPayload) => {
    await completeWork(db, workId, payload.finalPhotoUri, payload.manualTotalSeconds);
    setFinishOpen(false);
    setShowStages(false);
    await load();
  };

  const handleReopen = () => {
    if (!work) return;
    confirm({
      title: 'Reabrir obra',
      message: `¿Mover "${work.title}" de nuevo a En progreso para seguir registrando tiempo y etapas?`,
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        {
          label: 'Reabrir',
          variant: 'lime',
          onPress: async () => {
            await reopenWork(db, workId);
            await load();
          },
        },
      ],
    });
  };

  const confirmDelete = (title: string, onOk: () => Promise<void>) =>
    confirm({
      title: 'Eliminar',
      message: `¿Eliminar "${title}"?`,
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        { label: 'Eliminar', variant: 'primary', onPress: onOk },
      ],
    });

  if (!work) return <View style={screen.container} />;

  const isCompleted = work.status === 'completed';
  const withPhoto = phases.filter((p) => p.photo_uri);
  const lastStagePhoto = withPhoto.length > 0 ? withPhoto[withPhoto.length - 1].photo_uri : null;
  const heroPhoto = work.final_photo_uri ?? lastStagePhoto;
  const startLabel = formatDisplayDate(work.start_date);
  const endLabel = work.completed_at ? formatDisplayDate(work.completed_at) : null;

  const slides: SlideItem[] = withPhoto.map((p) => ({
    key: `phase-${p.id}`,
    label: `${p.name} · ${formatDuration(elapsed(p, now))}`,
    uri: p.photo_uri!,
  }));

  return (
    <View style={screen.container}>
      <ScrollView contentContainerStyle={screen.content} keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: work.title }} />

        {isCompleted ? (
          <>
            <Card style={styles.completedCard}>
              {heroPhoto && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver foto final en pantalla completa"
                  onPress={() => setViewer({ uri: heroPhoto, caption: work.title })}
                >
                  <Image source={{ uri: heroPhoto }} style={styles.heroFull} contentFit="contain" />
                </Pressable>
              )}

              <View style={styles.head}>
                <Text style={[screen.title, styles.flex]}>{work.title}</Text>
                <View style={[styles.statusBadge, styles.statusDone]}>
                  <Text style={[styles.statusText, styles.statusDoneText]}>Terminada</Text>
                </View>
              </View>

              <Text style={styles.total}>{formatDuration(displayTotal)}</Text>

              <Text style={screen.sub}>
                Inicio: {startLabel}
                {endLabel ? ` · Término: ${endLabel}` : ''}
                {work.manual_total_seconds !== null ? ' · Tiempo manual' : ''}
              </Text>

              {!!work.materials && <Text style={screen.text}>Soporte: {work.materials}</Text>}
              {!!work.notes && <Text style={screen.sub}>{work.notes}</Text>}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: showStages }}
                onPress={() => setShowStages((prev) => !prev)}
                style={styles.accordionToggle}
              >
                <Text style={styles.accordionToggleText}>
                  {showStages ? 'Ocultar desglose por etapas ▴' : 'Ver desglose por etapas ▾'}
                </Text>
              </Pressable>

              {showStages && (
                <View style={styles.stagesBreakdown}>
                  {phases.map((p) => (
                    <View key={p.id} style={styles.breakdownItem}>
                      <View style={styles.head}>
                        <Text style={[styles.breakdownName, styles.flex]}>{p.name}</Text>
                        <Text style={styles.breakdownTime}>
                          {formatDuration(elapsed(p, now))}
                        </Text>
                      </View>
                      {p.photo_uri && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Ver foto de ${p.name}`}
                          onPress={() =>
                            setViewer({
                              uri: p.photo_uri!,
                              caption: `${work.title} · ${p.name} (${formatDuration(elapsed(p, now))})`,
                            })
                          }
                        >
                          <Image
                            source={{ uri: p.photo_uri }}
                            style={styles.stagePhotoContain}
                            contentFit="contain"
                          />
                        </Pressable>
                      )}
                    </View>
                  ))}
                </View>
              )}
            </Card>

            <View style={styles.secondaryActions}>
              <Button label="Reabrir obra" variant="ghost" onPress={handleReopen} />
              <Button
                label="Eliminar obra"
                variant="danger"
                onPress={() =>
                  confirmDelete(work.title, async () => {
                    await deleteWork(db, workId);
                    router.back();
                  })
                }
              />
            </View>
          </>
        ) : (
          <>
            <Card>
              {heroPhoto && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ver foto principal en pantalla completa"
                  onPress={() => setViewer({ uri: heroPhoto, caption: work.title })}
                >
                  <Image source={{ uri: heroPhoto }} style={styles.heroFull} contentFit="contain" />
                </Pressable>
              )}
              <View style={styles.head}>
                <Text style={[styles.total, styles.flex]}>{formatDuration(displayTotal)}</Text>
                <View style={[styles.statusBadge, styles.statusProgress]}>
                  <Text style={[styles.statusText, styles.statusProgressText]}>En progreso</Text>
                </View>
              </View>
              <Text style={screen.sub}>
                Inicio: {startLabel}
                {work.manual_total_seconds !== null ? ' · Tiempo manual' : ''}
              </Text>
              {!!work.materials && <Text style={screen.text}>Soporte: {work.materials}</Text>}
              {!!work.notes && <Text style={screen.sub}>{work.notes}</Text>}
              <Button label="Finalizar obra" variant="lime" onPress={() => setFinishOpen(true)} />
            </Card>

            {slides.length > 0 && (
              <>
                <Text style={screen.title}>Progresión</Text>
                <FlatList
                  horizontal
                  pagingEnabled
                  data={slides}
                  keyExtractor={(s) => s.key}
                  showsHorizontalScrollIndicator={false}
                  renderItem={({ item: s }) => (
                    <Pressable
                      onPress={() => setViewer({ uri: s.uri, caption: `${work.title} · ${s.label}` })}
                      style={{ width: width - 32, gap: 6, paddingRight: 8 }}
                    >
                      <Image source={{ uri: s.uri }} style={styles.slide} contentFit="contain" />
                      <Text style={screen.text}>{s.label}</Text>
                    </Pressable>
                  )}
                />
              </>
            )}

            <Text style={screen.title}>Etapas</Text>
            {phases.map((p) => (
              <Card key={p.id} style={styles.stageCard}>
                <View style={styles.head}>
                  <Text style={[screen.title, styles.flex]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={[styles.time, p.started_at ? { color: colors.lime } : null]}>
                    {formatClock(elapsed(p, now))}
                  </Text>
                </View>

                {p.photo_uri && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ver foto de ${p.name}`}
                    onPress={() =>
                      setViewer({
                        uri: p.photo_uri!,
                        caption: `${work.title} · ${p.name} (${formatDuration(elapsed(p, now))})`,
                      })
                    }
                  >
                    <Image
                      source={{ uri: p.photo_uri }}
                      style={styles.stagePhotoContain}
                      contentFit="contain"
                    />
                  </Pressable>
                )}

                <View style={styles.actionRow}>
                  <Button
                    label={p.started_at ? 'Pausar' : 'Iniciar'}
                    variant={p.started_at ? 'primary' : 'lime'}
                    onPress={() => toggle(p)}
                    style={styles.flex}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tomar foto para ${p.name}`}
                    onPress={() => attach(p, true)}
                    style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.iconGlyph}>📷</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Elegir foto de galería para ${p.name}`}
                    onPress={() => attach(p, false)}
                    style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.iconGlyph}>🖼️</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Más opciones de ${p.name}`}
                    onPress={() => setMenuPhase(p)}
                    style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
                  >
                    <Text style={styles.menuGlyph}>⋮</Text>
                  </Pressable>
                </View>

                {editing?.id === p.id && (
                  <View style={styles.editRow}>
                    <View style={styles.flex}>
                      <Field
                        label="Minutos"
                        keyboardType="decimal-pad"
                        value={editing.value}
                        onChangeText={(v) => setEditing({ id: p.id, value: v })}
                      />
                    </View>
                    <Button label="OK" variant="lime" onPress={saveEdit} style={styles.editBtn} />
                    <Button
                      label="✕"
                      variant="ghost"
                      onPress={() => setEditing(null)}
                      style={styles.editBtn}
                    />
                  </View>
                )}
              </Card>
            ))}

            <Field
              label="Nueva etapa"
              value={newPhase}
              onChangeText={setNewPhase}
              placeholder="Fondo, Detalles, Final…"
            />
            <Button
              label="Añadir etapa"
              variant="ghost"
              disabled={!newPhase.trim()}
              onPress={async () => {
                await addPhase(db, workId, newPhase.trim());
                setNewPhase('');
                await load();
              }}
            />

            <Button
              label="Eliminar obra"
              variant="danger"
              onPress={() =>
                confirmDelete(work.title, async () => {
                  await deleteWork(db, workId);
                  router.back();
                })
              }
            />
          </>
        )}
      </ScrollView>

      <Modal
        visible={menuPhase !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuPhase(null)}
      >
        <View style={styles.menuOverlay}>
          <Pressable
            style={styles.menuBackdrop}
            onPress={() => setMenuPhase(null)}
            accessibilityLabel="Cerrar menú"
          />
          {menuPhase && (
            <View style={styles.menuSheet}>
              <Text style={styles.menuTitle}>{menuPhase.name}</Text>
              <Button
                label="Editar tiempo"
                variant="ghost"
                onPress={() => {
                  const target = menuPhase;
                  setMenuPhase(null);
                  setEditing({
                    id: target.id,
                    value: String(Math.round(elapsed(target, Date.now()) / 60)),
                  });
                }}
              />
              {menuPhase.photo_uri && (
                <Button
                  label="Quitar foto"
                  variant="ghost"
                  onPress={async () => {
                    const target = menuPhase;
                    setMenuPhase(null);
                    await setPhasePhoto(db, target.id, null);
                    await load();
                  }}
                />
              )}
              <Button
                label="Eliminar etapa"
                variant="danger"
                onPress={() => {
                  const target = menuPhase;
                  setMenuPhase(null);
                  confirmDelete(target.name, async () => {
                    await deletePhase(db, target.id);
                    await load();
                  });
                }}
              />
              <Button label="Cancelar" variant="ghost" onPress={() => setMenuPhase(null)} />
            </View>
          )}
        </View>
      </Modal>

      <FinishWorkModal
        visible={finishOpen}
        workTitle={work.title}
        suggestedPhotoUri={work.final_photo_uri ?? lastStagePhoto}
        stageSumSeconds={stageSum}
        initialManualTotalSeconds={work.manual_total_seconds}
        onClose={() => setFinishOpen(false)}
        onConfirm={handleFinish}
      />

      <PhotoViewerModal
        uri={viewer?.uri ?? null}
        caption={viewer?.caption}
        onClose={() => setViewer(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  completedCard: { gap: 10 },
  heroFull: {
    width: '100%',
    height: 360,
    borderRadius: 12,
    backgroundColor: '#111111',
  },
  stagePhotoContain: {
    width: '100%',
    height: 220,
    borderRadius: 10,
    backgroundColor: '#111111',
  },
  total: { color: colors.lime, fontSize: 32, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  time: { color: colors.text, fontSize: 22, fontVariant: ['tabular-nums'] },
  accordionToggle: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    minHeight: 42,
    justifyContent: 'center',
  },
  accordionToggleText: { color: colors.lime, fontSize: 14, fontWeight: '700' },
  stagesBreakdown: { gap: 10, paddingTop: 4 },
  breakdownItem: {
    backgroundColor: colors.surface2,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  breakdownName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  breakdownTime: { color: colors.lime, fontSize: 14, fontWeight: '700' },
  secondaryActions: { gap: 10, marginTop: 4 },
  stageCard: { padding: 12, gap: 10 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: { fontSize: 18 },
  menuGlyph: { color: colors.text, fontSize: 22, fontWeight: '700', lineHeight: 24 },
  editRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  editBtn: { paddingHorizontal: 14 },
  flex: { flex: 1 },
  slide: { width: '100%', height: 320, borderRadius: 12, backgroundColor: '#111111' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusDone: { borderColor: colors.lime },
  statusProgress: { borderColor: colors.crimson },
  statusText: { fontSize: 12, fontWeight: '700' },
  statusDoneText: { color: colors.lime },
  statusProgressText: { color: colors.crimson },
  menuOverlay: { flex: 1, justifyContent: 'flex-end' },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.72)' },
  menuSheet: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 10,
  },
  menuTitle: { color: colors.text, fontSize: 17, fontWeight: '700', marginBottom: 2 },
});
