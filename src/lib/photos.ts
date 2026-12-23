import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

/** Copia la imagen desde la caché temporal a almacenamiento persistente local de la app. */
export async function persistLocalPhoto(uri: string): Promise<string> {
  try {
    const dir = new Directory(Paths.document, 'photos');
    if (!dir.exists) {
      dir.create({ idempotent: true, intermediates: true });
    }
    const extMatch = /\.([a-zA-Z0-9]{2,5})(?:\?|$)/.exec(uri);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const filename = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const src = new File(uri);
    const dest = new File(dir, filename);
    await src.copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
}

/** Abre cámara o galería y guarda una copia persistente local de la foto seleccionada. */
export async function pickAndPersistPhoto(camera: boolean): Promise<string | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return null;
  }
  const res = camera
    ? await ImagePicker.launchCameraAsync(opts)
    : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]?.uri) return null;
  return persistLocalPhoto(res.assets[0].uri);
}
