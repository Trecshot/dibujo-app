import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { Block } from '../db/schema';
import { isValidLocalDate, todayISO } from '../lib/format';
import { pickAndPersistPhoto } from '../lib/photos';
import { colors } from '../theme';
import { Button, Field, screen } from './ui';

export interface ManualSessionInput {
  dateISO: string;
  durationSeconds: number;
  photoUri: string | null;
  note: string;
}

interface Props {
  block: Block | null;
  onClose: () => void;
  onSave: (data: ManualSessionInput) => Promise<void>;
}

export function ManualSessionModal({ block, onClose, onSave }: Props) {
  const [dateStr, setDateStr] = useState(todayISO());
  const [minutesStr, setMinutesStr] = useState('');
  const [note, setNote] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!block) return;
    setDateStr(todayISO());
    setMinutesStr(String(block.minutes));
    setNote('');
    setPhotoUri(null);
    setSaving(false);
  }, [block]);

  const parsedMinutes = minutesStr.trim() === '' ? 0 : Number(minutesStr.replace(',', '.'));
  const dateValid = isValidLocalDate(dateStr);
  const durationValid = Number.isFinite(parsedMinutes) && parsedMinutes >= 0;
  const canSave = Boolean(block) && dateValid && durationValid && !saving;

  const pickPhoto = async (camera: boolean) => {
    const savedUri = await pickAndPersistPhoto(camera);
    if (savedUri) setPhotoUri(savedUri);
  };

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSave({
        dateISO: dateStr.trim(),
        durationSeconds: Math.round(parsedMinutes * 60),
        photoUri,
        note: note.trim(),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={block !== null} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={screen.title}>
              Registrar Día {block?.current_day}/{block?.total_days}
            </Text>
            <Text style={screen.sub}>
              {block?.name} · Registro manual (se guardará en Historial)
            </Text>

            <Field
              label="Fecha (AAAA-MM-DD)"
              value={dateStr}
              onChangeText={setDateStr}
              placeholder={todayISO()}
            />
            {!dateValid && <Text style={styles.error}>Usa formato válido AAAA-MM-DD</Text>}

            <Field
              label="Duración en minutos (opcional)"
              value={minutesStr}
              onChangeText={setMinutesStr}
              keyboardType="decimal-pad"
              placeholder={block ? String(block.minutes) : '5'}
            />

            <Field
              label="Nota breve (opcional)"
              value={note}
              onChangeText={setNote}
              placeholder="Ej. Práctica con reloj físico"
            />

            <Text style={styles.label}>Foto de evidencia (opcional)</Text>
            {photoUri && (
              <View style={styles.previewWrap}>
                <Image source={{ uri: photoUri }} style={styles.preview} contentFit="cover" />
                <Button label="Quitar foto" variant="ghost" onPress={() => setPhotoUri(null)} />
              </View>
            )}
            <View style={styles.row}>
              <Button label="Cámara" variant="ghost" onPress={() => pickPhoto(true)} style={styles.flex} />
              <Button label="Galería" variant="ghost" onPress={() => pickPhoto(false)} style={styles.flex} />
            </View>

            <View style={styles.actions}>
              <Button label="Cancelar" variant="ghost" onPress={onClose} style={styles.flex} />
              <Button
                label={saving ? 'Guardando…' : 'Guardar'}
                variant="lime"
                onPress={handleSave}
                disabled={!canSave}
                style={styles.flex}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.72)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '88%',
  },
  content: { padding: 18, gap: 12 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  error: { color: colors.crimson, fontSize: 12, marginTop: -6 },
  previewWrap: { gap: 8 },
  preview: { width: '100%', height: 180, borderRadius: 10 },
  row: { flexDirection: 'row', gap: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  flex: { flex: 1 },
});
