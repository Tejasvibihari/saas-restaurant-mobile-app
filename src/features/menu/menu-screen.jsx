import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { ConfirmationModal } from '../../components/ui/FeedbackDialogs';
import { Spinner } from '../../components/ui/Spinner';
import { Btn, Checkbox, Chip, ChipRow, Field, Input, Notice, TogglePill } from '../../components/ui/controls';
import { useAuth } from '../../features/auth/AuthProvider';
import { menuApi } from '../../services/api';
import { resolveMediaUrl } from '../../services/media';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { MenuImportSheet } from './components/menu-import-sheet';
import { MenuItemForm } from './components/menu-item-form';
import { getDisplayPricing } from './menu-pricing';

const FOOD_FILTERS = [
  { id: 'all', label: 'All types' },
  { id: 'veg', label: 'Veg' },
  { id: 'non_veg', label: 'Non-Veg' },
  { id: 'egg', label: 'Egg' },
];

const FOOD_TYPE_META = {
  veg: { label: 'Veg', color: 'success' },
  non_veg: { label: 'Non-Veg', color: 'danger' },
  egg: { label: 'Egg', color: 'warning' },
  vegan: { label: 'Vegan', color: 'accent' },
};

export function MenuScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();

  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  const isManager = user?.userType === 'branch_manager';
  const canManageMenu = isOwner || isManager;
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canToggleAvailability = canManageMenu || perms.includes('*') || perms.includes('menu.availability');

  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState('');

  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [foodFilter, setFoodFilter] = useState('all');
  const [onlyDeals, setOnlyDeals] = useState(false);
  const [search, setSearch] = useState('');

  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  const [itemForm, setItemForm] = useState({ open: false, initial: null, defaultCombo: false, key: 0 });
  const [importOpen, setImportOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catSortOrder, setCatSortOrder] = useState('0');
  const [catActive, setCatActive] = useState(true);
  const [catError, setCatError] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Delete confirmation: { type: 'item' | 'category' | 'bulk', id?, name?, ids? }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isOwner) return undefined;
    let cancelled = false;
    menuApi
      .branches()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.branches) ? res.branches : [];
        setBranches(list);
        if (!selectedBranchId && list.length > 0) {
          const main = list.find((b) => b.isMainBranch) ?? list[0];
          setSelectedBranchId(String(main.id || main._id || ''));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOwner, selectedBranchId]);

  const branchArg = isOwner && selectedBranchId ? selectedBranchId : undefined;

  const loadMenu = useCallback(async () => {
    setError('');
    try {
      const [catRes, itemRes] = await Promise.all([menuApi.categories(branchArg), menuApi.items(branchArg)]);
      setCategories(Array.isArray(catRes?.categories) ? catRes.categories : []);
      setItems(Array.isArray(itemRes?.items) ? itemRes.items : []);
      if (!selectedBranchId && (catRes?.branchId || itemRes?.branchId)) {
        setSelectedBranchId(String(catRes?.branchId || itemRes?.branchId));
      }
    } catch (err) {
      setError(err?.message || "Couldn't load menu.");
    } finally {
      setLoading(false);
    }
  }, [branchArg, selectedBranchId]);

  useEffect(() => {
    const t = setTimeout(() => loadMenu(), 0);
    return () => clearTimeout(t);
  }, [loadMenu]);

  const dealStats = useMemo(() => {
    const combos = items.filter((it) => it.isCombo).length;
    const offers = items.filter((it) => getDisplayPricing(it).activeOffer).length;
    return { combos, offers };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) return false;
      if (foodFilter !== 'all' && item.foodType !== foodFilter) return false;
      if (onlyDeals && !item.isCombo && !getDisplayPricing(item).activeOffer) return false;
      if (q) {
        const hay = `${item.name} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, foodFilter, onlyDeals, search]);

  const selectedCategoryObj = useMemo(() => categories.find((c) => c.id === selectedCategoryId) ?? null, [categories, selectedCategoryId]);

  const openItemForm = (initial = null, defaultCombo = false) =>
    setItemForm((prev) => ({ open: true, initial, defaultCombo, key: prev.key + 1 }));
  const closeItemForm = () => setItemForm((prev) => ({ ...prev, open: false }));

  const handleSaveItem = async (payload, editingId) => {
    if (editingId) {
      const res = await menuApi.updateItem(editingId, payload);
      if (res?.item) setItems((prev) => prev.map((it) => (it.id === editingId ? res.item : it)));
      setFeedback(`Updated "${payload.name}".`);
    } else {
      const res = await menuApi.createItem({ ...payload, ...(selectedBranchId ? { branchId: selectedBranchId } : {}) });
      if (res?.item) setItems((prev) => [res.item, ...prev]);
      setFeedback(`Added "${payload.name}" to menu.`);
    }
    loadMenu();
  };

  const handleImport = async (payload) => {
    const res = await menuApi.bulkImport({ ...payload, ...(selectedBranchId ? { branchId: selectedBranchId } : {}) });
    const count = Array.isArray(res?.items) ? res.items.length : payload.items.length;
    setFeedback(`Imported ${count} ${count === 1 ? 'dish' : 'dishes'} to your menu.`);
    await loadMenu();
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await menuApi.seedCategories(selectedBranchId);
      if (Array.isArray(res?.categories)) setCategories(res.categories);
      setFeedback('Default categories added.');
    } catch (err) {
      setError(err?.message || "Couldn't add default categories.");
    } finally {
      setSeeding(false);
    }
  };

  const handleToggleAvailability = async (item) => {
    if (!canToggleAvailability) return;
    const next = item.isAvailable === false;
    setBusyId(item.id);
    setFeedback('');
    try {
      const res = await menuApi.updateItem(item.id, { isAvailable: next });
      setItems((prev) => prev.map((it) => (it.id === item.id ? res?.item ?? { ...it, isAvailable: next } : it)));
    } catch (err) {
      setError(err?.message || "Couldn't update dish availability.");
    } finally {
      setBusyId('');
    }
  };

  const openCategoryModal = (cat = null) => {
    setEditingCat(cat);
    setCatName(cat?.name || '');
    setCatDescription(cat?.description || '');
    setCatSortOrder(String(cat?.sortOrder ?? 0));
    setCatActive(cat?.isActive ?? true);
    setCatError('');
    setCatModalOpen(true);
  };

  const handleSaveCategory = async () => {
    setCatError('');
    const trimmed = catName.trim();
    if (!trimmed) {
      setCatError('Category name is required.');
      return;
    }
    setSavingCat(true);
    try {
      const payload = { name: trimmed, description: catDescription.trim(), sortOrder: Number(catSortOrder) || 0, isActive: catActive };
      if (editingCat) {
        await menuApi.updateCategory(editingCat.id, payload);
        setFeedback(`Updated category "${trimmed}".`);
      } else {
        await menuApi.createCategory({ ...payload, ...(selectedBranchId ? { branchId: selectedBranchId } : {}) });
        setFeedback(`Added category "${trimmed}".`);
      }
      setCatModalOpen(false);
      await loadMenu();
    } catch (err) {
      setCatError(err?.message || "Couldn't save category.");
    } finally {
      setSavingCat(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'item') {
        await menuApi.deleteItem(deleteTarget.id);
        setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id));
        setFeedback(`Deleted "${deleteTarget.name}".`);
      } else if (deleteTarget.type === 'bulk') {
        await menuApi.bulkDeleteItems(deleteTarget.ids);
        const idSet = new Set(deleteTarget.ids);
        setItems((prev) => prev.filter((it) => !idSet.has(it.id)));
        setSelectedIds([]);
        setSelectMode(false);
        setFeedback(`Deleted ${deleteTarget.ids.length} ${deleteTarget.ids.length === 1 ? 'dish' : 'dishes'}.`);
      } else {
        await menuApi.deleteCategory(deleteTarget.id);
        if (selectedCategoryId === deleteTarget.id) setSelectedCategoryId('all');
        setFeedback(`Deleted category "${deleteTarget.name}".`);
        setCatModalOpen(false);
      }
      setDeleteTarget(null);
      loadMenu();
    } catch (err) {
      setError(err?.message || "Couldn't delete.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allVisibleSelected = filteredItems.length > 0 && filteredItems.every((it) => selectedIds.includes(it.id));

  const deleteCopy = (() => {
    if (!deleteTarget) return { title: '', message: '' };
    if (deleteTarget.type === 'category') {
      return {
        title: `Delete "${deleteTarget.name}" category?`,
        message: "Dishes in this category won't be deleted, they will simply become uncategorized.",
        confirm: 'Delete category',
      };
    }
    if (deleteTarget.type === 'bulk') {
      const n = deleteTarget.ids.length;
      return {
        title: `Delete ${n} selected ${n === 1 ? 'dish' : 'dishes'}?`,
        message: 'All selected dishes and their uploaded photos will be permanently removed.',
        confirm: `Delete ${n}`,
      };
    }
    return { title: `Delete "${deleteTarget.name}"?`, message: 'This dish and its uploaded photo will be permanently removed.', confirm: 'Delete dish' };
  })();

  const styles = makeStyles(colors);

  return (
    <View>
      <PageHeader
        eyebrow="CATALOG · MENU"
        title="Menu"
        description={canManageMenu ? 'Build categories, customizable dishes, combo deals, and timed offers.' : 'Browse categories, dishes, pricing, and live availability.'}
        action={
          <View style={styles.headerActions}>
            {canManageMenu ? (
              <>
                <Btn size="sm" variant="secondary" icon="document-text-outline" title="Import Image / PDF" onPress={() => setImportOpen(true)} />
                <Btn size="sm" variant="secondary" icon="gift-outline" title="+ Combo Deal" onPress={() => openItemForm(null, true)} />
                <Btn size="sm" icon="add" title="Add Dish" onPress={() => openItemForm(null, false)} />
              </>
            ) : null}
            <Btn size="sm" variant="secondary" icon="refresh-outline" accessibilityLabel="Refresh menu" onPress={loadMenu} />
          </View>
        }
      />

      {feedback ? (
        <View style={{ marginBottom: 10 }}>
          <Notice tone="success" onClose={() => setFeedback('')}>{feedback}</Notice>
        </View>
      ) : null}

      {isOwner && branches.length > 1 ? (
        <View style={{ marginBottom: 10 }}>
          <ChipRow>
            {branches.map((b) => {
              const id = String(b.id || b._id);
              return (
                <Chip
                  key={id}
                  label={`${b.name}${b.isMainBranch ? ' (Main)' : ''}`}
                  active={selectedBranchId === id}
                  onPress={() => {
                    setSelectedBranchId(id);
                    setSelectedCategoryId('all');
                    setSelectedIds([]);
                    setLoading(true);
                  }}
                />
              );
            })}
          </ChipRow>
        </View>
      ) : null}

      {loading && items.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading menu…" />
        </SectionCard>
      ) : error && items.length === 0 && categories.length === 0 ? (
        <SectionCard title="Couldn't load menu">
          <Text style={styles.errorText}>{error}</Text>
          <Btn size="sm" title="Try again" onPress={loadMenu} style={{ alignSelf: 'flex-start' }} />
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {error ? <Notice tone="error" onClose={() => setError('')}>{error}</Notice> : null}

          {/* Categories */}
          <SectionCard title={`Categories (${categories.length})`} action={canManageMenu ? '+ Category' : undefined} onActionPress={() => openCategoryModal(null)}>
            {categories.length === 0 ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.mutedText}>No categories yet. Group dishes like Starters, Main Course, Breads, Drinks.</Text>
                {canManageMenu ? <Btn size="sm" variant="secondary" icon="sparkles-outline" title="Add default categories" loading={seeding} onPress={handleSeed} style={{ alignSelf: 'flex-start' }} /> : null}
              </View>
            ) : (
              <ChipRow>
                <Chip
                  label={`All items (${items.length})`}
                  active={selectedCategoryId === 'all'}
                  onPress={() => {
                    setSelectedCategoryId('all');
                    setOnlyDeals(false);
                  }}
                />
                {categories.map((cat) => (
                  <Chip
                    key={cat.id}
                    label={`${cat.name} (${cat.itemCount ?? items.filter((it) => it.categoryId === cat.id).length})${cat.isActive === false ? ' · Hidden' : ''}`}
                    active={selectedCategoryId === cat.id}
                    onPress={() => {
                      setSelectedCategoryId(cat.id);
                      setOnlyDeals(false);
                    }}
                  />
                ))}
              </ChipRow>
            )}
            {canManageMenu && selectedCategoryObj ? (
              <View style={styles.catBar}>
                <Text style={styles.catBarText} numberOfLines={1}>Category: {selectedCategoryObj.name}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Btn size="sm" variant="soft" icon="create-outline" title="Edit" onPress={() => openCategoryModal(selectedCategoryObj)} />
                  <Btn
                    size="sm"
                    variant="dangerSoft"
                    icon="trash-outline"
                    accessibilityLabel={`Delete category ${selectedCategoryObj.name}`}
                    onPress={() => setDeleteTarget({ type: 'category', id: selectedCategoryObj.id, name: selectedCategoryObj.name })}
                  />
                </View>
              </View>
            ) : null}
          </SectionCard>

          {/* Offers & combos */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: onlyDeals }}
            onPress={() => {
              setSelectedCategoryId('all');
              setOnlyDeals((v) => !v);
            }}
            style={[styles.dealsCard, onlyDeals && { borderColor: colors.success }]}
          >
            <View style={[styles.dealsIcon, { backgroundColor: colors.successSoft }]}>
              <Ionicons name="pricetags-outline" size={18} color={colors.success} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dealsTitle}>Offers & Combos</Text>
              <Text style={styles.mutedText}>
                {dealStats.combos} combo {dealStats.combos === 1 ? 'deal' : 'deals'} · {dealStats.offers} live {dealStats.offers === 1 ? 'offer' : 'offers'} · {onlyDeals ? 'Showing deals only' : 'Tap to show deals only'}
              </Text>
            </View>
            {canManageMenu ? <Btn size="sm" variant="soft" title="+ Combo" onPress={() => openItemForm(null, true)} /> : null}
          </Pressable>

          <Input value={search} onChangeText={setSearch} placeholder="Search dishes, categories, or descriptions…" />

          <ChipRow>
            {FOOD_FILTERS.map((ft) => (
              <Chip key={ft.id} label={ft.label} active={foodFilter === ft.id} onPress={() => setFoodFilter(ft.id)} />
            ))}
            {onlyDeals ? <Chip label="Deals only ×" active tone="success" onPress={() => setOnlyDeals(false)} /> : null}
            {canManageMenu && filteredItems.length > 0 ? (
              <Chip
                label={selectMode ? 'Done selecting' : 'Select'}
                icon={selectMode ? 'checkmark-done' : 'checkbox-outline'}
                active={selectMode}
                onPress={() => {
                  setSelectMode((v) => !v);
                  setSelectedIds([]);
                }}
              />
            ) : null}
          </ChipRow>

          {selectMode && filteredItems.length > 0 ? (
            <View style={styles.selectBar}>
              <Btn
                size="sm"
                variant="secondary"
                title={allVisibleSelected ? 'Unselect all' : `Select all (${filteredItems.length})`}
                onPress={() => setSelectedIds(allVisibleSelected ? [] : filteredItems.map((it) => it.id))}
              />
              <Text style={styles.selectCount}>{selectedIds.length} selected</Text>
              <Btn
                size="sm"
                variant="danger"
                title={`Delete (${selectedIds.length})`}
                disabled={selectedIds.length === 0}
                onPress={() => setDeleteTarget({ type: 'bulk', ids: [...selectedIds] })}
              />
            </View>
          ) : null}

          {filteredItems.length === 0 ? (
            <SectionCard>
              <View style={{ alignItems: 'center', gap: 8, paddingVertical: 10 }}>
                <Text style={styles.emptyTitle}>{items.length === 0 ? 'Your menu is empty' : 'No dishes match these filters'}</Text>
                <Text style={[styles.mutedText, { textAlign: 'center' }]}>
                  {items.length === 0
                    ? 'Add your first dish with sizes, customizable toppings, and smart dish photo search — or import your printed menu.'
                    : 'Try clearing your search or switching category.'}
                </Text>
                {canManageMenu && items.length === 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                    <Btn size="sm" variant="secondary" icon="document-text-outline" title="Import menu" onPress={() => setImportOpen(true)} />
                    <Btn size="sm" icon="add" title="Add your first dish" onPress={() => openItemForm(null, false)} />
                  </View>
                ) : null}
              </View>
            </SectionCard>
          ) : (
            <View style={styles.list}>
              {filteredItems.map((item) => (
                <DishCard
                  key={item.id}
                  item={item}
                  colors={colors}
                  styles={styles}
                  busy={busyId === item.id}
                  canToggle={canToggleAvailability}
                  canManage={canManageMenu}
                  selectable={canManageMenu && selectMode}
                  selected={selectedIds.includes(item.id)}
                  onToggleSelect={() => toggleSelect(item.id)}
                  onToggleAvailable={() => handleToggleAvailability(item)}
                  onEdit={() => openItemForm(item, false)}
                  onDelete={() => setDeleteTarget({ type: 'item', id: item.id, name: item.name })}
                />
              ))}
            </View>
          )}
        </View>
      )}

      {itemForm.open ? (
        <MenuItemForm
          key={itemForm.key}
          visible={itemForm.open}
          initial={itemForm.initial}
          defaultCombo={itemForm.defaultCombo}
          categories={categories}
          allItems={items}
          branchId={branchArg}
          onClose={closeItemForm}
          onSave={handleSaveItem}
        />
      ) : null}

      {importOpen ? (
        <MenuImportSheet visible={importOpen} existingCategories={categories} onClose={() => setImportOpen(false)} onImport={handleImport} />
      ) : null}

      <AppModal
        visible={catModalOpen}
        onClose={() => !savingCat && setCatModalOpen(false)}
        title={editingCat ? 'Edit category' : 'New food category'}
        description="Organize your menu dishes into categories."
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => !savingCat && setCatModalOpen(false)} />
            <DialogButton title={savingCat ? 'Saving…' : editingCat ? 'Save changes' : 'Create category'} onPress={handleSaveCategory} />
          </>
        }
      >
        <View style={{ gap: 12 }}>
          {catError ? <Notice tone="error">{catError}</Notice> : null}
          <Field label="Category name">
            <Input value={catName} onChangeText={setCatName} placeholder="e.g. Starter, Main Course, Pizza, Roti, Rice, Deals" />
          </Field>
          <Field label="Short description">
            <Input value={catDescription} onChangeText={setCatDescription} placeholder="Optional note shown under the category" />
          </Field>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
            <Field label="Display order" style={{ flex: 1 }}>
              <Input value={catSortOrder} onChangeText={setCatSortOrder} keyboardType="number-pad" />
            </Field>
            <Field label="Active" style={{ flex: 1 }}>
              <TogglePill value={catActive} onChange={setCatActive} onLabel="Yes" offLabel="Hidden" />
            </Field>
          </View>
        </View>
      </AppModal>

      <ConfirmationModal
        visible={Boolean(deleteTarget)}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={deleteCopy.title}
        message={deleteCopy.message}
        confirmLabel={deleting ? 'Deleting…' : deleteCopy.confirm}
        destructive
      />
    </View>
  );
}

function DishCard({ item, colors, styles, busy, canToggle, canManage, selectable, selected, onToggleSelect, onToggleAvailable, onEdit, onDelete }) {
  const pricing = getDisplayPricing(item);
  const imgUri = resolveMediaUrl(item.imageUrl);
  const meta = FOOD_TYPE_META[item.foodType] ?? FOOD_TYPE_META.veg;
  const dotColor = colors[meta.color] || colors.success;
  const available = item.isAvailable !== false;
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const groups = Array.isArray(item.customizationGroups) ? item.customizationGroups : [];
  const priceText = (min, max) => `₹${min}${pricing.hasRange ? `–₹${max}` : ''}`;

  return (
    <Pressable
      disabled={!selectable}
      onPress={onToggleSelect}
      style={[styles.card, !available && { opacity: 0.72 }, selected && { borderColor: colors.accent, borderWidth: 2 }]}
    >
      {selectable ? (
        <View style={{ justifyContent: 'center' }}>
          <Checkbox checked={selected} onChange={onToggleSelect} label="" />
        </View>
      ) : null}
      {imgUri ? (
        <Image source={{ uri: imgUri }} style={styles.img} />
      ) : (
        <View style={styles.imgPlaceholder}>
          <Ionicons name="restaurant-outline" size={22} color={colors.textMuted} />
        </View>
      )}
      <View style={styles.info}>
        <View style={styles.topRow}>
          <View style={styles.nameWrap}>
            <View style={[styles.dot, { backgroundColor: dotColor }]} />
            <Text numberOfLines={1} style={styles.name}>{item.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {pricing.activeOffer ? (
              <>
                <Text style={styles.strike}>{priceText(pricing.minBase, pricing.maxBase)}</Text>
                <Text style={[styles.price, { color: colors.success }]}>{priceText(pricing.minFinal, pricing.maxFinal)}</Text>
              </>
            ) : (
              <Text style={styles.price}>{priceText(pricing.minBase, pricing.maxBase)}</Text>
            )}
          </View>
        </View>
        {item.category ? <Text style={styles.category}>{item.category}{item.prepTimeMinutes ? ` · ${item.prepTimeMinutes} min` : ''}</Text> : null}
        {item.description ? <Text numberOfLines={2} style={styles.desc}>{item.description}</Text> : null}
        {variants.length > 0 || groups.length > 0 ? (
          <Text numberOfLines={1} style={styles.desc}>
            {[variants.length > 0 ? `${variants.length} sizes` : '', groups.length > 0 ? `${groups.length} add-on ${groups.length === 1 ? 'group' : 'groups'}` : ''].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        <View style={styles.cardFooter}>
          <View style={styles.badges}>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: available, disabled: !canToggle || busy }}
              accessibilityLabel={`${item.name} availability`}
              disabled={!canToggle || busy || selectable}
              onPress={onToggleAvailable}
              style={[styles.badge, { backgroundColor: available ? colors.successSoft : colors.surfaceMuted }]}
            >
              <Text style={[styles.badgeText, { color: available ? colors.success : colors.textMuted }]}>{busy ? 'Saving…' : available ? 'In stock' : 'Unavailable'}</Text>
            </Pressable>
            {item.isCombo ? (
              <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                <Text style={[styles.badgeText, { color: colors.accent }]}>Combo Deal</Text>
              </View>
            ) : null}
            {pricing.activeOffer && pricing.offerTag ? (
              <View style={[styles.badge, { backgroundColor: colors.successSoft }]}>
                <Text style={[styles.badgeText, { color: colors.success }]}>{pricing.offerTag}</Text>
              </View>
            ) : null}
          </View>
          {canManage && !selectable ? (
            <View style={styles.itemActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${item.name}`} onPress={onEdit} style={styles.iconBtn}>
                <Ionicons name="create-outline" size={15} color={colors.accent} />
                <Text style={styles.iconBtnText}>Edit</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${item.name}`} hitSlop={6} onPress={onDelete} style={styles.iconBtnDanger}>
                <Ionicons name="trash-outline" size={15} color={colors.danger} />
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 12 },
    headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginBottom: 10 },
    mutedText: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
    emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
    catBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
    },
    catBarText: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '700' },
    dealsCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 14,
    },
    dealsIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    dealsTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    selectBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
      padding: 10,
    },
    selectCount: { flex: 1, color: colors.text, fontSize: 12, fontWeight: '700', textAlign: 'center' },
    list: { gap: 10 },
    card: {
      flexDirection: 'row',
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    img: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.surfaceMuted },
    imgPlaceholder: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
    info: { flex: 1, minWidth: 0, gap: 4 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    nameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    name: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
    price: { color: colors.text, fontSize: 13, fontWeight: '800' },
    strike: { color: colors.textMuted, fontSize: 11, textDecorationLine: 'line-through' },
    category: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    desc: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
    cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4, flexWrap: 'wrap' },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, flexShrink: 1 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    itemActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: colors.accentSoft },
    iconBtnText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    iconBtnDanger: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: colors.dangerSoft },
  });
}
