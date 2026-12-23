import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Button, Chips, Field, screen } from '../../components/ui';
import { createBlock } from '../../db/queries';
import { colors } from '../../theme';

const DAY_PRESETS = [
  { value: 3, label: '3/3' },
  { value: 5, label: '5/5' },
  { value: 7, label: '7/7' },
  { value: 10, label: '10/10' },
  { value: 0, label: 'Otro' },
] as const;

const MINUTES = [
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hora' },
] as const;

const FOCUS_OPTIONS = [
  'Cuerpo general',
  'Ojos',
  'Manos',
  'Ropa',
  'Pies',
  'Pliegues',
  'Rostro',
  'Poses',
] as const;

export default function NewBlock() {
  const db = useSQLiteContext();
  const [name, setName] = useState('');
  const [dayPreset, setDayPreset] = useState<number>(5);
  const [customDays, setCustomDays] = useState('14');
  const [focus, setFocus] = useState<string>('Cuerpo general');
  const [focusOpen, setFocusOpen] = useState(false);
  const [minutes, setMinutes] = useState<number>(5);
  const [direct, setDirect] = useState(false);

  const parsedCustom = Number.parseInt(customDays, 10);
  const totalDays = dayPreset === 0 ? parsedCustom : dayPreset;
  const canSave = Boolean(name.trim()) && Number.isFinite(totalDays) && totalDays >= 1;

  const save = async () => {
    if (!canSave) return;
    await createBlock(db, {
      name: name.trim(),
      focus,
      minutes,
      directEntry: direct,
      totalDays,
    });
    router.back();
  };

  return (
    <ScrollView style={screen.container} contentContainerStyle={screen.content} keyboardShouldPersistTaps="handled">
      <Field label="Nombre" value={name} onChangeText={setName} placeholder="Boceto general" />

      <Chips label="Días del bloque" options={DAY_PRESETS} value={dayPreset} onChange={setDayPreset} />
      {dayPreset === 0 && (
        <Field
          label="Cantidad de días personalizados"
          value={customDays}
          onChangeText={setCustomDays}
          keyboardType="number-pad"
          placeholder="Ej. 14"
        />
      )}

      <View style={styles.field}>
        <Text style={styles.label}>Enfoque</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Enfoque: ${focus}`}
          accessibilityState={{ expanded: focusOpen }}
          onPress={() => setFocusOpen((v) => !v)}
          style={[styles.dropdownTrigger, focusOpen && styles.dropdownTriggerOpen]}
        >
          <Text style={styles.dropdownValue}>{focus}</Text>
          <Text style={styles.chevron}>{focusOpen ? '▴' : '▾'}</Text>
        </Pressable>
        {focusOpen && (
          <View style={styles.dropdownCard}>
            {FOCUS_OPTIONS.map((opt) => {
              const selected = opt === focus;
              return (
                <Pressable
                  key={opt}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setFocus(opt);
                    setFocusOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.dropdownItem,
                    selected && styles.dropdownItemSelected,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[styles.dropdownItemText, selected && styles.dropdownItemTextSelected]}>
                    {opt}
                  </Text>
                  {selected && <Text style={styles.check}>✓</Text>}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <Chips label="Duración" options={MINUTES} value={minutes} onChange={setMinutes} />

      <View style={styles.switchRow}>
        <Text style={screen.text}>Entrada directa (sin escalera)</Text>
        <Switch
          value={direct}
          onValueChange={setDirect}
          trackColor={{ true: colors.lime, false: colors.surface2 }}
          thumbColor={direct ? '#000000' : colors.muted}
          accessibilityLabel="Entrada directa"
        />
      </View>

      <Button label="Crear bloque" onPress={save} disabled={!canSave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  dropdownTrigger: {
    backgroundColor: colors.surface2,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownTriggerOpen: {
    borderColor: colors.lime,
  },
  dropdownValue: { color: colors.text, fontSize: 15, fontWeight: '600' },
  chevron: { color: colors.lime, fontSize: 16, fontWeight: '700' },
  dropdownCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  dropdownItem: {
    minHeight: 46,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dropdownItemSelected: {
    backgroundColor: colors.surface2,
  },
  dropdownItemText: { color: colors.text, fontSize: 15 },
  dropdownItemTextSelected: { color: colors.lime, fontWeight: '700' },
  check: { color: colors.lime, fontSize: 15, fontWeight: '700' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
