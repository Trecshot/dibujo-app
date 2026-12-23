import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useConfirm } from '../../components/ConfirmDialog';
import {
  ManualSessionModal,
  type ManualSessionInput,
} from '../../components/ManualSessionModal';
import { Button, Card, Empty, screen } from '../../components/ui';
import {
  deleteBlock,
  hasBlockSessionOnDate,
  listBlocks,
  recordPracticeSession,
  undoLastBlockDay,
} from '../../db/queries';
import type { Block } from '../../db/schema';
import { isoFromLocalDate, todayISO } from '../../lib/format';
import { colors } from '../../theme';

export default function BlocksScreen() {
  const db = useSQLiteContext();
  const confirm = useConfirm();
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [manualBlock, setManualBlock] = useState<Block | null>(null);

  const load = useCallback(() => listBlocks(db).then(setBlocks), [db]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const requestManualDay = async (b: Block) => {
    const alreadyToday = await hasBlockSessionOnDate(db, b.id, todayISO());
    if (alreadyToday) {
      confirm({
        title: 'Sesión ya registrada hoy',
        message: `Ya completaste la sesión de hoy para "${b.name}". ¿Deseas adelantar el Día ${b.current_day}/${b.total_days} de todas formas?`,
        actions: [
          { label: 'Cancelar', variant: 'ghost' },
          { label: 'Adelantar', variant: 'lime', onPress: () => setManualBlock(b) },
        ],
      });
      return;
    }
    setManualBlock(b);
  };

  const commitManualDay = async (block: Block, input: ManualSessionInput) => {
    await recordPracticeSession(db, {
      blockId: block.id,
      durationSeconds: input.durationSeconds,
      source: 'manual',
      photoUri: input.photoUri,
      note: input.note,
      completedAt: isoFromLocalDate(input.dateISO),
    });
    setManualBlock(null);
    await load();
  };

  const handleManualSave = async (input: ManualSessionInput) => {
    if (!manualBlock) return;
    const target = manualBlock;
    // Si cambió la fecha a otro día distinto de hoy, verificar también ese día
    if (input.dateISO !== todayISO()) {
      const existsOnDate = await hasBlockSessionOnDate(db, target.id, input.dateISO);
      if (existsOnDate) {
        confirm({
          title: 'Sesión ya registrada en esa fecha',
          message: `Ya existe una sesión de "${target.name}" el ${input.dateISO}. ¿Registrar de todas formas?`,
          actions: [
            { label: 'Cancelar', variant: 'ghost' },
            { label: 'Registrar', variant: 'lime', onPress: () => commitManualDay(target, input) },
          ],
        });
        return;
      }
    }
    await commitManualDay(target, input);
  };

  const undoDay = (b: Block) =>
    confirm({
      title: 'Deshacer último día',
      message: `¿Revertir el último día de "${b.name}"? También se eliminará su última sesión del historial.`,
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        {
          label: 'Deshacer',
          variant: 'primary',
          onPress: async () => {
            await undoLastBlockDay(db, b.id);
            await load();
          },
        },
      ],
    });

  const remove = (b: Block) =>
    confirm({
      title: 'Eliminar bloque',
      message: `¿Eliminar "${b.name}"?`,
      actions: [
        { label: 'Cancelar', variant: 'ghost' },
        {
          label: 'Eliminar',
          variant: 'primary',
          onPress: async () => {
            await deleteBlock(db, b.id);
            await load();
          },
        },
      ],
    });

  return (
    <View style={screen.container}>
      <FlatList
        contentContainerStyle={screen.content}
        data={blocks}
        keyExtractor={(b) => String(b.id)}
        ListHeaderComponent={<Button label="+ Nuevo bloque" onPress={() => router.push('/block/new')} />}
        ListEmptyComponent={<Empty text="Aún no tienes bloques de entrenamiento." />}
        renderItem={({ item: b }) => {
          const pct = (b.completed ? b.total_days : b.current_day - 1) / b.total_days;
          const canUndo = b.completed === 1 || b.current_day > 1;
          return (
            <Card>
              <Pressable onLongPress={() => remove(b)} accessibilityHint="Mantén pulsado para eliminar">
                <View style={styles.head}>
                  <Text style={[screen.title, styles.flex]}>{b.name}</Text>
                  <Text style={styles.badge}>
                    {b.total_days}/{b.total_days}
                    {b.direct_entry ? ' · directo' : ''}
                  </Text>
                </View>
                <Text style={screen.sub}>
                  {b.focus || 'Sin enfoque'} · {b.minutes === 60 ? '1 hora' : `${b.minutes} min`}
                </Text>
              </Pressable>
              <View style={styles.bar}>
                <View style={[styles.fill, { width: `${pct * 100}%` }]} />
              </View>
              <Text style={screen.text}>
                {b.completed ? '✔ Completado' : `Día ${b.current_day}/${b.total_days}`}
              </Text>
              {!b.completed && (
                <View style={styles.row}>
                  <Button
                    label="Iniciar timer"
                    variant="lime"
                    style={styles.flex}
                    onPress={() =>
                      router.navigate({
                        pathname: '/',
                        params: { blockId: String(b.id), minutes: String(b.minutes) },
                      })
                    }
                  />
                  <Button
                    label="Día hecho"
                    variant="ghost"
                    style={styles.flex}
                    onPress={() => requestManualDay(b)}
                  />
                </View>
              )}
              {canUndo && (
                <Button label="Deshacer último día" variant="danger" onPress={() => undoDay(b)} />
              )}
            </Card>
          );
        }}
      />

      <ManualSessionModal
        block={manualBlock}
        onClose={() => setManualBlock(null)}
        onSave={handleManualSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  badge: { color: colors.crimson, fontWeight: '700' },
  bar: { height: 6, backgroundColor: colors.surface2, borderRadius: 3, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.lime },
  row: { flexDirection: 'row', gap: 10 },
});
