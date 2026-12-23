import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { Button, Field, screen } from '../../components/ui';
import { createWork } from '../../db/queries';
import { todayISO } from '../../lib/format';

export default function NewWork() {
  const db = useSQLiteContext();
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState(todayISO());
  const [materials, setMaterials] = useState('');
  const [notes, setNotes] = useState('');

  const save = async () => {
    if (!title.trim()) return;
    const id = await createWork(db, {
      title: title.trim(),
      startDate: startDate.trim() || todayISO(),
      materials: materials.trim(),
      notes: notes.trim(),
    });
    router.replace(`/work/${id}`);
  };

  return (
    <ScrollView style={screen.container} contentContainerStyle={screen.content} keyboardShouldPersistTaps="handled">
      <Field label="Título" value={title} onChangeText={setTitle} />
      <Field label="Fecha de inicio (AAAA-MM-DD)" value={startDate} onChangeText={setStartDate} />
      <Field label="Soporte / materiales" value={materials} onChangeText={setMaterials} placeholder="Croquera A5, papel kraft…" />
      <Field label="Notas" value={notes} onChangeText={setNotes} multiline />
      <Button label="Crear obra" onPress={save} disabled={!title.trim()} />
    </ScrollView>
  );
}
