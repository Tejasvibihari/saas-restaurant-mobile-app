import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');

/** Same rule as the web admin: server-relative media paths get the API host. */
export function resolveMediaUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const val = raw.trim();
  if ((val.startsWith('/uploads/') || val.startsWith('/food/')) && BASE_URL) {
    return `${BASE_URL}${val}`;
  }
  return val;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Rough size of a base64 payload in bytes. */
export function base64Bytes(base64 = '') {
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Pick one photo (library or camera) and let the user crop it to `aspect`.
 * Resolves to a `data:image/...;base64,` URL (what the server's upload
 * handling expects, same as the web cropper), or null when cancelled.
 */
export async function pickImageDataUrl({ source = 'library', aspect = [4, 3], quality = 0.7 } = {}) {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is needed to take a photo.');
  } else if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error('Photo library permission is needed to pick a photo.');
  }
  const options = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality,
    base64: true,
  };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error("Couldn't read the selected photo.");
  const mime = asset.mimeType && asset.mimeType.startsWith('image/') ? asset.mimeType : 'image/jpeg';
  return `data:${mime};base64,${asset.base64}`;
}

const MENU_FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

function guessMime(name = '', fallback = '') {
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return fallback;
}

async function readAsBase64(uri) {
  return new File(uri).base64();
}

/**
 * Pick menu pages: PDFs or photos from files. Resolves to
 * [{ id, name, type, size, dataUrl }] (empty when cancelled).
 */
export async function pickMenuDocuments() {
  const result = await DocumentPicker.getDocumentAsync({
    type: MENU_FILE_TYPES,
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return [];
  const out = [];
  for (const asset of result.assets) {
    const type = asset.mimeType && MENU_FILE_TYPES.includes(asset.mimeType)
      ? asset.mimeType
      : guessMime(asset.name, asset.mimeType || '');
    if (!MENU_FILE_TYPES.includes(type)) {
      throw new Error(`"${asset.name}" isn't supported. Use PNG, JPG, WEBP photos or a PDF.`);
    }
    const base64 = asset.base64 || (await readAsBase64(asset.uri));
    out.push({
      id: `${asset.name}-${asset.size}-${Date.now()}-${Math.random()}`,
      name: asset.name,
      type,
      size: asset.size || base64Bytes(base64),
      dataUrl: `data:${type};base64,${base64}`,
    });
  }
  return out;
}

/** Photograph or pick menu pages as images (no crop, several allowed from the library). */
export async function pickMenuPhotos({ source = 'library' } = {}) {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera permission is needed to photograph the menu.');
  } else if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) throw new Error('Photo library permission is needed to pick menu photos.');
  }
  const options = { mediaTypes: ['images'], quality: 0.75, base64: true };
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync({ ...options, allowsMultipleSelection: true, selectionLimit: 8 });
  if (result.canceled || !result.assets?.length) return [];
  return result.assets
    .filter((a) => a.base64)
    .map((a, idx) => {
      const type = a.mimeType && a.mimeType.startsWith('image/') ? a.mimeType : 'image/jpeg';
      return {
        id: `${a.assetId || a.uri}-${Date.now()}-${idx}`,
        name: a.fileName || `Menu photo ${idx + 1}.jpg`,
        type,
        size: a.fileSize || base64Bytes(a.base64),
        dataUrl: `data:${type};base64,${a.base64}`,
      };
    });
}
