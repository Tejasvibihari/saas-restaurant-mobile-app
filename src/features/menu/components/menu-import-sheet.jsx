import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Badge,
  Btn,
  Checkbox,
  Chip,
  ChipRow,
  Field,
  FormSheet,
  Input,
  Notice,
  Panel,
  SectionTitle,
  SelectField,
  TogglePill,
} from '../../../components/ui/controls';
import { menuApi } from '../../../services/api';
import { formatBytes, pickMenuDocuments, pickMenuPhotos, resolveMediaUrl } from '../../../services/media';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { AiModelPicker } from './ai-model-picker';
import { PhotoTile, searchDishImages } from './dish-image-finder';
import { FOOD_TYPES } from './menu-item-form';

const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 8;
const ANALYZE_STEPS = [
  'Reading your menu…',
  'Extracting dishes, prices & sizes…',
  'Cleaning names & removing duplicates…',
  'Matching dish photos…',
];

function lowestVariantPrice(variants) {
  const prices = variants.map((v) => Number(v.price)).filter((p) => Number.isFinite(p) && p >= 0);
  return prices.length ? Math.min(...prices) : 0;
}

function itemNeedsPrice(item) {
  if (item.variants?.length) return item.variants.some((v) => !(Number(v.price) > 0));
  return !(Number(item.price) > 0);
}

function photoBadge(item) {
  if (!item.imageUrl) return { label: 'No photo', tone: 'warning' };
  if (item._photoPicked) return { label: 'Your pick', tone: 'accent' };
  if (item.imageSource === 'local') return { label: 'Library match', tone: 'success' };
  return { label: 'Web photo', tone: 'neutral' };
}

/**
 * Bulk menu import: upload photos or a PDF of a printed menu, let the AI read
 * every dish/price/size, review and fix, then save it all in one go.
 * Mirrors the web's MenuImportModal.
 */
export function MenuImportSheet({ visible, existingCategories = [], onClose, onImport }) {
  const { colors } = useTheme();

  const [stage, setStage] = useState('upload');
  const [files, setFiles] = useState([]);
  const [autoFetchImages, setAutoFetchImages] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeStep, setAnalyzeStep] = useState(0);
  const [importing, setImporting] = useState(false);
  const [picking, setPicking] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [draftCategories, setDraftCategories] = useState([]);
  const [newCategory, setNewCategory] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const [searchingUid, setSearchingUid] = useState(null);

  const [aiModels, setAiModels] = useState(null);
  const [aiPinLength, setAiPinLength] = useState(6);
  const [aiProvider, setAiProvider] = useState('gemini');
  const [aiUnlock, setAiUnlock] = useState(null);

  useEffect(() => {
    if (!visible) return undefined;
    let cancelled = false;
    menuApi
      .aiModels()
      .then((res) => {
        if (cancelled) return;
        setAiModels(Array.isArray(res?.models) ? res.models : null);
        if (res?.pinLength) setAiPinLength(res.pinLength);
        if (res?.defaultProvider) setAiProvider(res.defaultProvider);
      })
      .catch(() => {
        // Keep the built-in list: Gemini still works without it.
      });
    return () => {
      cancelled = true;
    };
  }, [visible]);

  useEffect(() => {
    if (!analyzing) return undefined;
    const id = setInterval(() => setAnalyzeStep((s) => (s + 1) % ANALYZE_STEPS.length), 2600);
    return () => clearInterval(id);
  }, [analyzing]);

  const unlockAi = async (pin) => {
    const res = await menuApi.unlockAiModels(pin);
    setAiUnlock({ token: res.unlockToken, expiresAt: res.expiresAt });
  };

  /* ----------------------------- Upload ----------------------------- */

  const addFiles = async (kind) => {
    setError('');
    setPicking(kind);
    try {
      const incoming = kind === 'files' ? await pickMenuDocuments() : await pickMenuPhotos({ source: kind });
      if (incoming.length === 0) return;
      if (files.length + incoming.length > MAX_FILES) {
        setError(`You can add up to ${MAX_FILES} files (one per menu page).`);
        return;
      }
      const total = files.reduce((s, f) => s + f.size, 0) + incoming.reduce((s, f) => s + f.size, 0);
      if (total > MAX_TOTAL_BYTES) {
        setError('All files together must be 10 MB or smaller. Try smaller photos.');
        return;
      }
      setFiles((prev) => [...prev, ...incoming]);
    } catch (err) {
      setError(err?.message || "Couldn't read the selected file.");
    } finally {
      setPicking('');
    }
  };

  const handleAnalyze = async () => {
    if (files.length === 0) {
      setError('Choose a photo or PDF of your menu first.');
      return;
    }
    setError('');
    setNotice('');
    setAnalyzeStep(0);
    setAnalyzing(true);
    try {
      const usePremium = aiProvider !== 'gemini';
      if (usePremium && !(aiUnlock && new Date(aiUnlock.expiresAt).getTime() > Date.now())) {
        setAiUnlock(null);
        setAiProvider('gemini');
        setError('Your ChatGPT unlock has expired. Select ChatGPT and enter the PIN again.');
        return;
      }
      const res = await menuApi.extractFromFile({
        fileDataUrls: files.map((f) => f.dataUrl),
        autoFetchImages,
        aiProvider,
        ...(usePremium ? { aiUnlockToken: aiUnlock.token } : {}),
        existingCategories: existingCategories.map((c) => c.name).filter(Boolean),
      });
      const stamp = Date.now();
      const items = (res?.items ?? []).map((it, idx) => ({
        ...it,
        name: it.name ?? '',
        category: it.category ?? '',
        description: it.description ?? '',
        price: it.price ?? '',
        variants: Array.isArray(it.variants) ? it.variants : [],
        imageCandidates: Array.isArray(it.imageCandidates) ? it.imageCandidates : [],
        _uid: `draft-${idx}-${stamp}`,
        _photoQuery: it.name,
        _photoPicked: false,
        included: true,
      }));
      if (items.length === 0) {
        setError('No dishes were found. Try a sharper, well-lit photo or a PDF.');
        return;
      }
      if (res?.failedParts > 0) {
        setNotice(
          `${res.failedParts} page${res.failedParts === 1 ? '' : 's'} couldn't be read. Check that every dish is listed, or upload those pages again.`,
        );
      }
      setDraftCategories(res?.categories ?? []);
      setDraftItems(items);
      setStage('review');
    } catch (err) {
      if (err?.status === 403 && aiProvider !== 'gemini') {
        setAiUnlock(null);
        setAiProvider('gemini');
      }
      setError(err?.message || "Couldn't analyze this menu.");
    } finally {
      setAnalyzing(false);
    }
  };

  /* ----------------------------- Review ----------------------------- */

  const patchItem = (uid, patch) => {
    setDraftItems((prev) => prev.map((it) => (it._uid === uid ? { ...it, ...(typeof patch === 'function' ? patch(it) : patch) } : it)));
  };

  const findPhotos = async (item, { web = false, auto = false } = {}) => {
    const name = item.name?.trim();
    if (!name || name.length < 2) return;
    setSearchingUid(item._uid);
    try {
      const found = await searchDishImages(name, { web, category: item.category });
      patchItem(item._uid, (cur) => {
        const seen = new Set();
        const candidates = [...found, ...(web ? cur.imageCandidates ?? [] : [])].filter((c) => c?.url && !seen.has(c.url) && seen.add(c.url));
        // Auto re-match (after a rename) replaces the photo unless the user chose one.
        const keepCurrent = cur._photoPicked || (!auto && cur.imageUrl);
        const best = found[0];
        return {
          _photoQuery: name,
          imageCandidates: candidates.slice(0, 8),
          ...(keepCurrent || !best ? {} : { imageUrl: best.url, imageSource: best.source === 'local' ? 'local' : 'web' }),
        };
      });
    } catch {
      // Photo search is a helper; the dish can still be saved without it.
    } finally {
      setSearchingUid(null);
    }
  };

  const setVariant = (item, index, patch) => patchItem(item._uid, (cur) => ({ variants: cur.variants.map((v, i) => (i === index ? { ...v, ...patch } : v)) }));

  const addVariant = (item) =>
    patchItem(item._uid, (cur) => ({
      variants: cur.variants.length
        ? [...cur.variants, { name: '', price: 0, isAvailable: true }]
        : [
            { name: 'Half', price: Number(cur.price) || 0, isDefault: true, isAvailable: true },
            { name: 'Full', price: 0, isAvailable: true },
          ],
    }));

  const removeVariant = (item, index) =>
    patchItem(item._uid, (cur) => {
      const next = cur.variants.filter((_, i) => i !== index);
      if (next.length === 1) return { variants: [], price: Number(next[0].price) || 0 };
      return { variants: next };
    });

  const addDraftCategory = () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (!draftCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setDraftCategories((prev) => [...prev, trimmed]);
    }
    setNewCategory('');
  };

  const includedItems = draftItems.filter((it) => it.included && it.name.trim());
  const allIncluded = draftItems.length > 0 && draftItems.every((it) => it.included);
  const priceIssues = includedItems.filter(itemNeedsPrice).length;
  const withPhotos = includedItems.filter((it) => it.imageUrl).length;

  const groupedItems = useMemo(() => {
    const order = [...draftCategories];
    for (const it of draftItems) {
      const cat = it.category?.trim() || 'General';
      if (!order.includes(cat)) order.push(cat);
    }
    return order
      .map((cat) => ({ category: cat, items: draftItems.filter((it) => (it.category?.trim() || 'General') === cat) }))
      .filter((g) => g.items.length > 0);
  }, [draftCategories, draftItems]);

  const allCategoryChoices = Array.from(new Set([...draftCategories, ...existingCategories.map((c) => c.name).filter(Boolean)]));

  const handleConfirmImport = async () => {
    if (includedItems.length === 0) {
      setError('Select at least one dish to save to your menu.');
      return;
    }
    setError('');
    setImporting(true);
    try {
      const usedCategories = new Set(includedItems.map((it) => it.category?.trim()).filter(Boolean));
      await onImport({
        categories: draftCategories.filter((c) => usedCategories.has(c)),
        items: includedItems.map((it) => {
          const variants = (it.variants ?? [])
            .filter((v) => String(v.name || '').trim())
            .map((v, idx) => ({
              name: String(v.name).trim(),
              price: Math.max(0, Number(v.price) || 0),
              isDefault: idx === 0,
              isAvailable: v.isAvailable !== false,
            }));
          return {
            name: it.name.trim(),
            category: it.category?.trim() || 'General',
            foodType: it.foodType,
            description: it.description?.trim() ?? '',
            price: variants.length ? lowestVariantPrice(variants) : Math.max(0, Number(it.price) || 0),
            variants,
            customizationGroups: it.customizationGroups ?? [],
            isCombo: Boolean(it.isCombo),
            comboItems: [],
            imageUrl: it.imageUrl || '',
          };
        }),
      });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't save the imported dishes.");
    } finally {
      setImporting(false);
    }
  };

  /* ----------------------------- Render ----------------------------- */

  const renderItem = (item) => {
    const needsPrice = item.included && itemNeedsPrice(item);
    const hasVariants = item.variants.length > 0;
    const busy = searchingUid === item._uid;
    const candidates = (item.imageCandidates ?? []).slice(0, 6);
    const badge = photoBadge(item);
    return (
      <View
        key={item._uid}
        style={{
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: item.included && needsPrice ? colors.warning : colors.border,
          backgroundColor: colors.surface,
          padding: 12,
          gap: 10,
          opacity: item.included ? 1 : 0.55,
        }}
      >
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Checkbox checked={item.included} onChange={(v) => patchItem(item._uid, { included: v })} />
          <View style={{ width: 76, height: 76, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
            {item.imageUrl ? (
              <Image source={{ uri: resolveMediaUrl(item.imageUrl) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Text style={{ color: colors.textMuted, fontSize: 10 }}>No photo</Text>
            )}
          </View>
          <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
            <Badge label={badge.label} tone={badge.tone} />
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => findPhotos(item, { web: true })}>
              <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>{busy ? 'Searching…' : 'More photos'}</Text>
            </Pressable>
            {item.imageUrl ? (
              <Pressable accessibilityRole="button" onPress={() => patchItem(item._uid, { imageUrl: '', _photoPicked: true })}>
                <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>Remove photo</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {candidates.length > 1 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {candidates.map((c) => (
              <PhotoTile
                key={c.url}
                img={c}
                size={46}
                selected={c.url === item.imageUrl}
                badge={c.source !== 'local' ? 'WEB' : ''}
                onPress={() => patchItem(item._uid, { imageUrl: c.url, imageSource: c.source === 'local' ? 'local' : 'web', _photoPicked: true })}
              />
            ))}
          </View>
        ) : null}

        <Field label="Dish name">
          <Input
            small
            value={item.name}
            invalid={item.included && !item.name.trim()}
            onChangeText={(t) => patchItem(item._uid, { name: t })}
            onBlur={() => {
              const name = item.name.trim();
              if (name.length >= 2 && name !== item._photoQuery && !item._photoPicked) findPhotos(item, { auto: true });
            }}
          />
        </Field>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field label="Category" style={{ flex: 1 }}>
            <SelectField
              small
              title="Category"
              value={item.category?.trim() || 'General'}
              onChange={(v) => patchItem(item._uid, { category: v })}
              options={Array.from(new Set([...allCategoryChoices, item.category?.trim() || 'General'])).map((c) => ({ value: c, label: c }))}
            />
          </Field>
          <Field label="Price (₹)" style={{ width: 96 }}>
            {hasVariants ? (
              <View style={{ minHeight: 36, justifyContent: 'center', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 8 }}>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>from ₹{lowestVariantPrice(item.variants)}</Text>
              </View>
            ) : (
              <Input
                small
                keyboardType="decimal-pad"
                invalid={needsPrice}
                value={item.price === '' || item.price === undefined ? '' : String(item.price)}
                onChangeText={(t) => patchItem(item._uid, { price: t === '' ? '' : t })}
              />
            )}
          </Field>
        </View>
        <ChipRow>
          {FOOD_TYPES.map((ft) => (
            <Chip key={ft.value} label={ft.label} active={item.foodType === ft.value} onPress={() => patchItem(item._uid, { foodType: ft.value })} />
          ))}
        </ChipRow>
        <Input small value={item.description} placeholder="Description (optional)" onChangeText={(t) => patchItem(item._uid, { description: t })} />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          {hasVariants ? <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '700' }}>Sizes:</Text> : null}
          {item.variants.map((v, vIdx) => (
            <View
              key={vIdx}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.sm, borderWidth: 1, borderColor: item.included && !(Number(v.price) > 0) ? colors.warning : colors.border, paddingHorizontal: 6 }}
            >
              <Input small style={{ width: 64, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 2 }} value={String(v.name ?? '')} placeholder="Size" onChangeText={(t) => setVariant(item, vIdx, { name: t })} />
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>₹</Text>
              <Input small style={{ width: 54, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 2 }} keyboardType="decimal-pad" value={v.price === '' ? '' : String(v.price ?? '')} onChangeText={(t) => setVariant(item, vIdx, { price: t })} />
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${v.name || 'size'}`} hitSlop={8} onPress={() => removeVariant(item, vIdx)}>
                <Ionicons name="close" size={14} color={colors.textMuted} />
              </Pressable>
            </View>
          ))}
          <Pressable accessibilityRole="button" onPress={() => addVariant(item)} style={{ borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, paddingHorizontal: 8, paddingVertical: 6 }}>
            <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '600' }}>{hasVariants ? '+ Add size' : '+ Add sizes (Half / Full…)'}</Text>
          </Pressable>
          {needsPrice ? <Text style={{ color: colors.warning, fontSize: 11, fontWeight: '700' }}>⚠ Check price</Text> : null}
        </View>
      </View>
    );
  };

  const busy = analyzing || importing;

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      dismissible={!busy}
      title={stage === 'upload' ? 'Import menu from photo or PDF' : 'Review your menu'}
      subtitle={
        stage === 'upload'
          ? 'Upload photos or a PDF of your printed menu. AI reads every dish, price and size.'
          : 'Fix anything that looks wrong, then save. Nothing is saved until you confirm.'
      }
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          {stage === 'review' ? (
            <Btn size="sm" variant="ghost" title="← Back" disabled={importing} onPress={() => setStage('upload')} />
          ) : (
            <Text style={{ flex: 1, color: colors.textMuted, fontSize: 11 }}>Nothing is saved until you review & confirm.</Text>
          )}
          {stage === 'upload' ? (
            <Btn title={analyzing ? ANALYZE_STEPS[analyzeStep] : 'Read menu with AI'} icon="sparkles" loading={analyzing} disabled={files.length === 0} onPress={handleAnalyze} />
          ) : (
            <Btn
              title={`Save ${includedItems.length} ${includedItems.length === 1 ? 'dish' : 'dishes'}`}
              loading={importing}
              onPress={handleConfirmImport}
            />
          )}
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}

      {stage === 'upload' ? (
        <>
          <Panel title={files.length ? 'Add more pages' : 'Add your menu'} subtitle="Photos (PNG, JPG, WEBP) or PDF · several pages allowed · up to 10 MB in total">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Btn size="sm" variant="secondary" icon="camera-outline" title="Take photo" loading={picking === 'camera'} disabled={busy} onPress={() => addFiles('camera')} />
              <Btn size="sm" variant="secondary" icon="images-outline" title="From gallery" loading={picking === 'library'} disabled={busy} onPress={() => addFiles('library')} />
              <Btn size="sm" variant="secondary" icon="document-outline" title="PDF / files" loading={picking === 'files'} disabled={busy} onPress={() => addFiles('files')} />
            </View>
            {files.map((f, idx) => (
              <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, padding: 8 }}>
                {f.type === 'application/pdf' ? (
                  <View style={{ width: 44, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                    <Text style={{ color: colors.accent, fontSize: 10, fontWeight: '800' }}>PDF</Text>
                  </View>
                ) : (
                  <Image source={{ uri: f.dataUrl }} style={{ width: 44, height: 44, borderRadius: 8 }} accessibilityLabel={`Menu page ${idx + 1}`} />
                )}
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{f.name}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>Page {idx + 1} · {formatBytes(f.size)}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${f.name}`} hitSlop={8} disabled={busy} onPress={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}>
                  <Ionicons name="trash-outline" size={17} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </Panel>

          <Notice tone="info">For best results: take each page straight-on in good light, keep prices in the frame, and add every page of the menu.</Notice>

          <AiModelPicker
            models={aiModels}
            value={aiProvider}
            onChange={setAiProvider}
            unlocked={Boolean(aiUnlock)}
            onUnlock={unlockAi}
            pinLength={aiPinLength}
            disabled={analyzing}
          />

          <Panel
            title="Add dish photos automatically"
            subtitle="Uses your photo library first, and searches the web only when nothing matches."
            right={<TogglePill value={autoFetchImages} onChange={setAutoFetchImages} />}
          />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 12 }}>
            <Ionicons name="sparkles" size={16} color={colors.accent} />
            <Text style={{ flex: 1, color: colors.text, fontSize: 12 }}>
              Found <Text style={{ fontWeight: '800' }}>{draftItems.length}</Text> dishes in <Text style={{ fontWeight: '800' }}>{groupedItems.length}</Text> categories · {withPhotos} with photos
              {priceIssues > 0 ? <Text style={{ color: colors.warning, fontWeight: '700' }}>{` · ${priceIssues} price${priceIssues === 1 ? '' : 's'} to check`}</Text> : null}
            </Text>
          </View>
          <Checkbox checked={allIncluded} label="Select all" onChange={(v) => setDraftItems((prev) => prev.map((it) => ({ ...it, included: v })))} />

          {notice ? <Notice tone="warning">{notice}</Notice> : null}

          <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>
            Photos marked Library match come from your photo library; Web photo ones are suggestions from the internet. Tap a small photo to switch, or change photos later from your menu.
          </Text>

          <Panel title={`Categories (${draftCategories.length})`}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Input small style={{ flex: 1 }} value={newCategory} placeholder="Add category…" onChangeText={setNewCategory} onSubmitEditing={addDraftCategory} returnKeyType="done" />
              <Btn size="sm" variant="secondary" title="Add" onPress={addDraftCategory} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {draftCategories.map((cat) => (
                <View key={cat} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{cat}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove category ${cat}`} hitSlop={8} onPress={() => setDraftCategories((prev) => prev.filter((c) => c !== cat))}>
                    <Ionicons name="close" size={13} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </View>
          </Panel>

          {groupedItems.map((group) => (
            <View key={group.category} style={{ gap: 10 }}>
              <SectionTitle>{`${group.category} · ${group.items.length}`}</SectionTitle>
              {group.items.map(renderItem)}
            </View>
          ))}
        </>
      )}
    </FormSheet>
  );
}
