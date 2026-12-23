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
import { formatDuration, formatHoursMinutes, parseManualDuration } from '../lib/format';
import { pickAndPersistPhoto } from '../lib/photos';
import { colors } from '../theme';
import { Button, Field, screen } from './ui';

export interface FinishWorkPayload {
  finalPhotoUri: string | null;
  manualTotalSeconds: number | null;
}

interface Props {
  visible: boolean;
  workTitle: string;
  suggestedPhotoUri: string | null;
  stageSumSeconds: number;
  initialManualTotalSeconds: number | null;
  onClose: () => void;
  onConfirm: (payload: FinishWorkPayload) => Promise<void>;
}

export function FinishWorkModal({
  visible,
  workTitle,
  suggestedPhotoUri,
  stageSumSeconds,
  initialManualTotalSeconds,
  onClose,
  onConfirm,
}: Props) {
  const [photoUri, setPhotoUri] = useState<string | null>(suggestedPhotoUri);
  const [manualStr, setManualStr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPhotoUri(suggestedPhotoUri);
    setManualStr(
      initialManualTotalSeconds !== null ? formatHoursMinutes(initialManualTotalSeconds) : '',
    );
    setSaving(false);
  }, [visible, suggestedPhotoUri, initialManualTotalSeconds]);

  const parsed = parseManualDuration(manualStr);
  const isInvalid = parsed === 'invalid';
  const canConfirm = !isInvalid && !saving;

  const pick = async (camera: boolean) => {
    const uri = await pickAndPersistPhoto(camera);
    if (uri) setPhotoUri(uri);
  };

  const handleConfirm = async () => {
    if (saving || parsed === 'invalid') return;
    setSaving(true);
    try {
      await onConfirm({
        finalPhotoUri: photoUri,
        manualTotalSeconds: parsed,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}
      >
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <Text style={screen.title}>Finalizar obra</Text>
            <Text style={screen.sub}>
              "{workTitle}" pasará a Terminadas. Foto final y tiempo manual son opcionales.
            </Text>

            <Field
              label="Tiempo total manual (opcional)"
              value={manualStr}
              onChangeText={setManualStr}
              placeholder="Ej. 3:30 (h:mm) o 90 (min)"
            />
            {isInvalid ? (
              <Text style={styles.error}>Usa formato H:MM (ej. 3:30) o minutos (ej. 90).</Text>
            ) : parsed !== null ? (
              <Text style={styles.hintLime}>
                Total guardado: {formatDuration(parsed)} (prevalece sobre las etapas)
              </Text>
            ) : (
              <Text style={screen.sub}>
                Vacío = suma automática de etapas ({formatDuration(stageSumSeconds)})
              </Text>
            )}

            {photoUri ? (
              <View style={styles.previewWrap}>
                <Image source={{ uri: photoUri }} style={styles.preview} contentFit="cover" />
                <Button label="Quitar foto final" variant="ghost" onPress={() => setPhotoUri(null)} />
              </View>
            ) : (
              <View style={styles.placeholder}>
                <Text style={screen.sub}>Sin foto final seleccionada (opcional)</Text>
              </View>
            )}

            <View style={styles.row}>
              <Button label="Cámara" variant="ghost" onPress={() => pick(true)} style={styles.flex} />
              <Button label="Galería" variant="ghost" onPress={() => pick(false)} style={styles.flex} />
            </View>

            <View style={styles.actions}>
              <Button label="Cancelar" variant="ghost" onPress={onClose} style={styles.flex} />
              <Button
                label={saving ? 'Finalizando…' : 'Finalizar'}
                variant="lime"
                onPress={handleConfirm}
                disabled={!canConfirm}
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
  error: { color: colors.crimson, fontSize: 12, marginTop: -6 },
  hintLime: { color: colors.lime, fontSize: 12, marginTop: -6, fontWeight: '600' },
  previewWrap: { gap: 8 },
  preview: { width: '100%', height: 200, borderRadius: 12 },
  placeholder: {
    height: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: 10 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  flex: { flex: 1 },
});
