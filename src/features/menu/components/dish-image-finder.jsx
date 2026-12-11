import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Input, Panel } from '../../../components/ui/controls';
import { Spinner } from '../../../components/ui/Spinner';
import { menuApi } from '../../../services/api';
import { pickImageDataUrl, resolveMediaUrl } from '../../../services/media';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';

const AUTO_SUGGEST_DELAY_MS = 600;
const SOURCE_LABELS = { google: 'Web', wikipedia: 'Wikipedia', wikimedia: 'Wikimedia', mealdb: 'MealDB' };

export async function searchDishImages(query, opts = {}) {
  const res = await menuApi.searchImages(query, opts);
  return Array.isArray(res?.images) ? res.images : [];
}

/** Photo tile used by the finder and the import review. */
export function PhotoTile({ img, selected, badge, strong, onPress, size }) {
  const { colors } = useTheme();
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Use photo ${img.title || ''}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        width: size || '48%',
        aspectRatio: size ? 1 : 4 / 3,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.accent : colors.border,
        backgroundColor: colors.surfaceMuted,
      }}
    >
      <Image
        source={{ uri: resolveMediaUrl(img.thumbUrl || img.url) }}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
        onError={() => setBroken(true)}
      />
      {badge ? (
        <View style={{ position: 'absolute', left: 5, top: 5, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: selected || strong ? colors.accent : 'rgba(0,0,0,0.6)' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 9, fontWeight: '800' }}>{selected ? 'Selected' : badge}</Text>
        </View>
      ) : null}
      {img.title && !size ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 6, paddingVertical: 3 }}>
          <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '600' }}>{img.title}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Upload & crop (library or camera), paste a URL, or remove the photo.
 * Mirrors the web's ImageUpload component.
 */
export function ImageUploadField({ value, onChange, aspect = [4, 3], label = 'Dish photo', allowUrl = true }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const pick = async (source) => {
    setError('');
    setBusy(source);
    try {
      const dataUrl = await pickImageDataUrl({ source, aspect });
      if (dataUrl) onChange(dataUrl);
    } catch (err) {
      setError(err?.message || "Couldn't open the photo picker.");
    } finally {
      setBusy('');
    }
  };
  const uri = resolveMediaUrl(value);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ width: 88, aspectRatio: aspect[0] / aspect[1], borderRadius: 12, borderWidth: 1, borderStyle: uri ? 'solid' : 'dashed', borderColor: colors.border, backgroundColor: colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {uri ? (
            <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel={label} />
          ) : (
            <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800' }}>{`${aspect[0]}:${aspect[1]}`}</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Btn size="sm" variant="secondary" icon="images-outline" title={value ? 'Change & crop' : 'Upload & crop'} loading={busy === 'library'} onPress={() => pick('library')} />
            <Btn size="sm" variant="secondary" icon="camera-outline" title="Camera" loading={busy === 'camera'} onPress={() => pick('camera')} />
            {value ? <Btn size="sm" variant="ghost" title="Remove" onPress={() => onChange('')} /> : null}
          </View>
          {allowUrl ? (
            <Input
              small
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={value?.startsWith('data:') ? '' : value ?? ''}
              placeholder={value?.startsWith('data:') ? 'Cropped photo ready (or paste URL to replace)' : 'Or paste image URL (https://…)'}
              onChangeText={(t) => {
                setError('');
                onChange(t);
              }}
            />
          ) : null}
        </View>
      </View>
      {error ? <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>{error}</Text> : null}
    </View>
  );
}

/**
 * Dish photo picker:
 *  - While the dish name is typed, matching photos from the photo library
 *    appear automatically (no web search).
 *  - "Find photos" searches the library first, the web only when nothing
 *    matches well. "Search the web too" forces it.
 *  - Upload & crop your own photo at any time.
 */
export function DishImageFinder({ dishName, category = '', value, onChange }) {
  const { colors } = useTheme();
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [webSearched, setWebSearched] = useState(false);
  const requestRef = useRef(0);
  const query = (dishName || '').trim();

  const runSearch = async ({ web = false, local = false, silent = false } = {}) => {
    if (query.length < 2) {
      if (!silent) setSearchError('Type a dish name above first (at least 2 characters).');
      return;
    }
    const requestId = ++requestRef.current;
    if (!silent) {
      setSearchError('');
      setSearching(true);
    }
    try {
      const images = await searchDishImages(query, { web, local, category });
      if (requestId !== requestRef.current) return;
      setResults(images);
      setSearchedQuery(query);
      setWebSearched(!local && (web || images.some((img) => img.source !== 'local')));
      if (!silent && images.length === 0) {
        setSearchError(`No matching photos found for "${query}". Upload your own below.`);
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      if (!silent) setSearchError(err?.message || "Couldn't search dish photos.");
    } finally {
      if (requestId === requestRef.current && !silent) setSearching(false);
    }
  };

  // Instant library suggestions while the dish name is being typed.
  useEffect(() => {
    if (query.length < 3 || query === searchedQuery) return undefined;
    const timer = setTimeout(() => {
      runSearch({ local: true, silent: true });
    }, AUTO_SUGGEST_DELAY_MS);
    return () => clearTimeout(timer);
    // runSearch is recreated every render; the query is the real trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const libraryResults = results.filter((img) => img.source === 'local');
  const webResults = results.filter((img) => img.source !== 'local');
  const hasStrongLocal = libraryResults.some((img) => img.match === 'strong');
  const isStale = Boolean(searchedQuery) && searchedQuery !== query;
  const offerWebToo = hasStrongLocal && !isStale && !webSearched;

  const grid = (list, isLibrary) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 }}>
      {list.map((img, idx) => (
        <PhotoTile
          key={img.url}
          img={img}
          selected={value === img.url}
          strong={isLibrary && img.match === 'strong'}
          badge={isLibrary ? (img.match === 'strong' ? (idx === 0 ? 'Best match' : 'Match') : 'Similar') : SOURCE_LABELS[img.source] || 'Web'}
          onPress={() => onChange(img.url)}
        />
      ))}
    </View>
  );

  return (
    <Panel
      title="Dish photo"
      subtitle="Pick a matching photo from your library, search the web, or upload your own."
    >
      <Btn
        size="sm"
        variant="secondary"
        icon="search-outline"
        loading={searching}
        title={offerWebToo ? 'Search the web too' : `Find photos for “${query || 'dish'}”`}
        onPress={() => runSearch({ web: offerWebToo })}
      />
      {searchError ? <Text style={{ color: colors.warning, fontSize: 12, fontWeight: '600' }}>{searchError}</Text> : null}
      {searching ? <Spinner label="Searching matching food photos…" /> : null}
      {!searching && libraryResults.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }}>FROM YOUR PHOTO LIBRARY</Text>
          {grid(libraryResults, true)}
        </View>
      ) : null}
      {!searching && webResults.length > 0 ? (
        <View style={{ gap: 6 }}>
          <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '800', letterSpacing: 0.6 }}>FROM THE WEB</Text>
          {grid(webResults, false)}
        </View>
      ) : null}
      <ImageUploadField value={value} onChange={onChange} aspect={[4, 3]} />
      {!value ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="information-circle-outline" size={14} color={colors.textMuted} />
          <Text style={{ flex: 1, color: colors.textMuted, fontSize: 11 }}>Dishes with photos get ordered more on the customer menu.</Text>
        </View>
      ) : null}
    </Panel>
  );
}
