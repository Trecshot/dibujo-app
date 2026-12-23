import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { useKeepAwake } from 'expo-keep-awake';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useConfirm } from '../../components/ConfirmDialog';
import { Button, Card, Chips, screen } from '../../components/ui';
import { hasBlockSessionOnDate, listBlocks, recordPracticeSession } from '../../db/queries';
import type { Block } from '../../db/schema';
import { formatClock, todayISO } from '../../lib/format';
import { pickAndPersistPhoto } from '../../lib/photos';
import { useCountdown } from '../../lib/useCountdown';
import { colors } from '../../theme';

const PRESETS = [
  { value: 10, label: '10 s (test)' },
  { value: 5 * 60, label: '5 min' },
  { value: 10 * 60, label: '10 min' },
  { value: 15 * 60, label: '15 min' },
  { value: 30 * 60, label: '30 min' },
  { value: 60 * 60, label: '60 min' },
] as const;

function ActiveKeepAwake() {
  useKeepAwake();
  return null;
}

export default function TimerScreen() {
  const db = useSQLiteContext();
  const confirm = useConfirm();
  const params = useLocalSearchParams<{ blockId?: string; minutes?: string }>();
  const cd = useCountdown();
  const [durationSeconds, setDurationSeconds] = useState<number>(10 * 60);
  const [blockId, setBlockId] = useState<number | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      listBlocks(db).then((all) => setBlocks(all.filter((b) => !b.completed)));
    }, [db]),
  );

  useFocusEffect(
    useCallback(() => {
      if (params.blockId) setBlockId(Number(params.blockId));
      if (params.minutes) setDurationSeconds(Number(params.minutes) * 60);
    }, [params.blockId, params.minutes]),
  );

  const pick = async (camera: boolean) => {
    const uri = await pickAndPersistPhoto(camera);
    if (uri) setPhoto(uri);
  };

  const commitSession = async () => {
    await recordPracticeSession(db, {
      blockId: cd.blockId,
      durationSeconds: cd.durationSeconds,
      source: 'timer',
      photoUri: photo,
    });
    setPhoto(null);
    await cd.reset();
    listBlocks(db).then((all) => setBlocks(all.filter((b) => !b.completed)));
  };

  const saveSession = async () => {
    if (cd.blockId !== null) {
      const alreadyToday = await hasBlockSessionOnDate(db, cd.blockId, todayISO());
      if (alreadyToday) {
        const blockName = blocks.find((b) => b.id === cd.blockId)?.name ?? 'este bloque';
        confirm({
          title: 'Sesión ya registrada hoy',
          message: `Ya completaste la sesión de hoy para "${blockName}". ¿Deseas guardar esta sesión y adelantar el día de todas formas?`,
          actions: [
            { label: 'Cancelar', variant: 'ghost' },
            { label: 'Guardar', variant: 'lime', onPress: commitSession },
          ],
        });
        return;
      }
    }
    await commitSession();
  };

  const busy = cd.status === 'running' || cd.status === 'paused';
  const selected = blocks.find((b) => b.id === (busy || cd.status === 'done' ? cd.blockId : blockId));

  return (
    <ScrollView style={screen.container} contentContainerStyle={screen.content}>
      {cd.status === 'running' && <ActiveKeepAwake />}

      <View style={styles.clockWrap}>
        <Text style={styles.clock} accessibilityLabel="Tiempo restante">
          {formatClock(
            cd.status === 'idle' ? durationSeconds : Math.ceil(cd.remainingMs / 1000),
          )}
        </Text>
        {selected && (
          <Text style={screen.sub}>
            {selected.name} · Día {selected.current_day}/{selected.total_days}
          </Text>
        )}
      </View>

      {cd.status === 'idle' && cd.ready && (
        <>
          <Chips label="Duración" options={PRESETS} value={durationSeconds} onChange={setDurationSeconds} />
          <Chips
            label="Bloque (opcional)"
            options={[{ value: 0, label: 'Sesión libre' }, ...blocks.map((b) => ({ value: b.id, label: b.name }))]}
            value={blockId ?? 0}
            onChange={(v) => setBlockId(v === 0 ? null : v)}
          />
          <Button label="Iniciar" variant="lime" onPress={() => cd.start(durationSeconds, blockId)} />
        </>
      )}

      {cd.status === 'running' && (
        <View style={styles.row}>
          <Button label="Pausar" variant="ghost" onPress={cd.pause} style={styles.flex} />
          <Button label="Reiniciar" variant="danger" onPress={cd.reset} style={styles.flex} />
        </View>
      )}

      {cd.status === 'paused' && (
        <View style={styles.row}>
          <Button label="Continuar" variant="lime" onPress={cd.resume} style={styles.flex} />
          <Button label="Reiniciar" variant="danger" onPress={cd.reset} style={styles.flex} />
        </View>
      )}

      {cd.status === 'done' && (
        <Card>
          <Text style={screen.title}>¡Sesión terminada!</Text>
          <Text style={screen.sub}>Adjunta una foto de tu boceto (opcional).</Text>
          {photo && <Image source={{ uri: photo }} style={styles.preview} contentFit="cover" />}
          <View style={styles.row}>
            <Button label="Cámara" variant="ghost" onPress={() => pick(true)} style={styles.flex} />
            <Button label="Galería" variant="ghost" onPress={() => pick(false)} style={styles.flex} />
          </View>
          <Button label="Guardar en historial" variant="lime" onPress={saveSession} />
          <Button label="Descartar" variant="danger" onPress={cd.reset} />
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  clockWrap: { alignItems: 'center', paddingVertical: 36, gap: 6 },
  clock: { color: colors.lime, fontSize: 72, fontWeight: '200', fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  preview: { width: '100%', height: 220, borderRadius: 10 },
});
