import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../features/auth/AuthProvider';
import { menuApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');

const FOOD_TYPES = [
  { id: 'veg', label: 'Veg' },
  { id: 'non_veg', label: 'Non-Veg' },
  { id: 'egg', label: 'Egg' },
];

function resolveMediaUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const val = raw.trim();
  if ((val.startsWith('/uploads/') || val.startsWith('/food/')) && BASE_URL) {
    return `${BASE_URL}${val}`;
  }
  return val;
}

function getOfferPrice(price, discount) {
  if (!discount?.enabled || !discount.value) return price;
  const now = Date.now();
  if (discount.startsAt && now < new Date(discount.startsAt).getTime()) return price;
  if (discount.endsAt && now > new Date(discount.endsAt).getTime()) return price;
  if (discount.type === 'percentage') {
    return Math.max(0, Math.round(price * (1 - discount.value / 100)));
  }
  return Math.max(0, price - discount.value);
}

function getDisplayPrice(item) {
  const variants = Array.isArray(item.variants) ? item.variants : [];
  const base =
    variants.length > 0
      ? (variants.find((v) => v.isDefault) ?? variants[0]).price
      : item.price ?? 0;
  return getOfferPrice(base, item.discount);
}

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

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
  const [search, setSearch] = useState('');

  // Dish modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemName, setItemName] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState('');
  const [itemFoodType, setItemFoodType] = useState('veg');
  const [itemDescription, setItemDescription] = useState('');
  const [itemAvailable, setItemAvailable] = useState(true);
  const [itemError, setItemError] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catError, setCatError] = useState('');
  const [savingCat, setSavingCat] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'item' | 'category', id, name }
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

  const loadMenu = useCallback(async () => {
    setError('');
    try {
      const branchArg = isOwner && selectedBranchId ? selectedBranchId : undefined;
      const [catRes, itemRes] = await Promise.all([
        menuApi.categories(branchArg),
        menuApi.items(branchArg),
      ]);
      setCategories(Array.isArray(catRes?.categories) ? catRes.categories : []);
      setItems(Array.isArray(itemRes?.items) ? itemRes.items : []);
      if (!selectedBranchId && catRes?.branchId) {
        setSelectedBranchId(String(catRes.branchId));
      }
    } catch (err) {
      setError(err?.message || "Couldn't load menu.");
    } finally {
      setLoading(false);
    }
  }, [isOwner, selectedBranchId]);

  useEffect(() => {
    const t = setTimeout(() => loadMenu(), 0);
    return () => clearTimeout(t);
  }, [loadMenu]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (foodFilter !== 'all' && item.foodType !== foodFilter) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, foodFilter, search]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) ?? null,
    [categories, selectedCategoryId],
  );

  const openNewItem = () => {
    setEditingItem(null);
    setItemName('');
    setItemPrice('');
    setItemCategoryId(selectedCategoryId !== 'all' ? selectedCategoryId : categories[0]?.id ?? '');
    setItemFoodType('veg');
    setItemDescription('');
    setItemAvailable(true);
    setItemError('');
    setItemModalOpen(true);
  };

  const openEditItem = (item) => {
    setEditingItem(item);
    setItemName(item.name || '');
    setItemPrice(String(item.price ?? 0));
    setItemCategoryId(item.categoryId || '');
    setItemFoodType(item.foodType || 'veg');
    setItemDescription(item.description || '');
    setItemAvailable(item.isAvailable !== false);
    setItemError('');
    setItemModalOpen(true);
  };

  const handleSaveItem = async () => {
    setItemError('');
    const trimmedName = itemName.trim();
    if (!trimmedName) {
      setItemError('Dish name is required.');
      return;
    }
    const parsedPrice = Number(itemPrice);
    if (itemPrice.trim() === '' || Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setItemError('Enter a valid price (0 or greater).');
      return;
    }
    setSavingItem(true);
    try {
      const payload = {
        name: trimmedName,
        price: parsedPrice,
        foodType: itemFoodType,
        description: itemDescription.trim(),
        isAvailable: itemAvailable,
        ...(itemCategoryId ? { categoryId: itemCategoryId } : {}),
        ...(isOwner && selectedBranchId ? { branchId: selectedBranchId } : {}),
      };
      if (editingItem) {
        await menuApi.updateItem(editingItem.id, payload);
        setFeedback(`Updated "${trimmedName}".`);
      } else {
        await menuApi.createItem(payload);
        setFeedback(`Added "${trimmedName}" to menu.`);
      }
      setItemModalOpen(false);
      await loadMenu();
    } catch (err) {
      setItemError(err?.message || "Couldn't save dish.");
    } finally {
      setSavingItem(false);
    }
  };

  const handleToggleAvailability = async (item) => {
    if (!canToggleAvailability) return;
    const next = item.isAvailable === false;
    setBusyId(item.id);
    setFeedback('');
    try {
      await menuApi.updateItem(item.id, { isAvailable: next });
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, isAvailable: next } : it)),
      );
    } catch (err) {
      setError(err?.message || "Couldn't update dish availability.");
    } finally {
      setBusyId('');
    }
  };

  const openNewCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatDescription('');
    setCatError('');
    setCatModalOpen(true);
  };

  const openEditCategory = (cat) => {
    setEditingCat(cat);
    setCatName(cat.name || '');
    setCatDescription(cat.description || '');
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
      const payload = {
        name: trimmed,
        description: catDescription.trim(),
        ...(isOwner && selectedBranchId ? { branchId: selectedBranchId } : {}),
      };
      if (editingCat) {
        await menuApi.updateCategory(editingCat.id, payload);
        setFeedback(`Updated category "${trimmed}".`);
      } else {
        await menuApi.createCategory(payload);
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
        setFeedback(`Deleted "${deleteTarget.name}".`);
      } else {
        await menuApi.deleteCategory(deleteTarget.id);
        if (selectedCategoryId === deleteTarget.id) setSelectedCategoryId('all');
        setFeedback(`Deleted category "${deleteTarget.name}".`);
      }
      setDeleteTarget(null);
      setCatModalOpen(false);
      await loadMenu();
    } catch (err) {
      setError(err?.message || "Couldn't delete item.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const styles = makeStyles(colors);

  return (
    <View>
      <PageHeader
        eyebrow="CATALOG · MENU"
        title="Menu"
        description={
          canManageMenu
            ? 'Add, edit, and manage dishes, categories, pricing, and availability.'
            : 'Browse categories, dishes, pricing, and live availability.'
        }
        action={
          <View style={styles.headerActions}>
            {canManageMenu && (
              <>
                <Pressable onPress={openNewCategory} style={styles.secondaryBtn}>
                  <Ionicons name="folder-open-outline" size={15} color={colors.text} />
                  <Text style={styles.secondaryBtnText}>+ Category</Text>
                </Pressable>
                <Pressable onPress={openNewItem} style={styles.addBtn}>
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                  <Text style={styles.addBtnText}>Add Dish</Text>
                </Pressable>
              </>
            )}
            <Pressable onPress={loadMenu} style={styles.refreshBtn}>
              <Ionicons name="refresh-outline" size={16} color={colors.text} />
              <Text style={styles.refreshText}>Refresh</Text>
            </Pressable>
          </View>
        }
      />

      {feedback ? (
        <View style={styles.feedbackBanner}>
          <Text style={styles.feedbackText}>{feedback}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            hitSlop={10}
            onPress={() => setFeedback('')}
          >
            <Ionicons name="close" size={16} color={colors.accent} />
          </Pressable>
        </View>
      ) : null}

      {isOwner && branches.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chipRow, { marginBottom: 10 }]}>
          {branches.map((b) => {
            const id = String(b.id || b._id);
            const active = selectedBranchId === id;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  setSelectedBranchId(id);
                  setSelectedCategoryId('all');
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {b.name}
                  {b.isMainBranch ? ' (Main)' : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {loading && items.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading menu…" />
        </SectionCard>
      ) : error && items.length === 0 ? (
        <SectionCard title="Couldn't load menu">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadMenu} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search dishes, categories, or descriptions…"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {[
              { id: 'all', label: 'All types' },
              ...FOOD_TYPES,
            ].map((ft) => {
              const active = foodFilter === ft.id;
              return (
                <Pressable
                  key={ft.id}
                  onPress={() => setFoodFilter(ft.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{ft.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedCategoryId('all')}
              style={[styles.chip, selectedCategoryId === 'all' && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedCategoryId === 'all' && styles.chipTextActive]}>
                All items ({items.length})
              </Text>
            </Pressable>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat.name} ({cat.itemCount ?? 0})
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {canManageMenu && selectedCategoryObj ? (
            <View style={styles.catBar}>
              <Text style={styles.catBarText}>Category: {selectedCategoryObj.name}</Text>
              <Pressable onPress={() => openEditCategory(selectedCategoryObj)} style={styles.catEditBtn}>
                <Ionicons name="create-outline" size={14} color={colors.accent} />
                <Text style={styles.catEditText}>Edit Category</Text>
              </Pressable>
            </View>
          ) : null}

          {filteredItems.length === 0 ? (
            <SectionCard>
              <Text style={styles.emptyText}>No dishes match these filters.</Text>
            </SectionCard>
          ) : (
            <View style={styles.list}>
              {filteredItems.map((item) => {
                const imgUri = resolveMediaUrl(item.imageUrl);
                const price = getDisplayPrice(item);
                const dotColor =
                  item.foodType === 'non_veg'
                    ? colors.danger
                    : item.foodType === 'egg'
                      ? colors.warning
                      : colors.success;
                const available = item.isAvailable !== false;
                const isBusy = busyId === item.id;

                return (
                  <View key={item.id} style={[styles.card, !available && { opacity: 0.72 }]}>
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
                          <Text numberOfLines={1} style={styles.name}>
                            {item.name}
                          </Text>
                        </View>
                        <Text style={styles.price}>{formatCurrency(price)}</Text>
                      </View>
                      {item.category ? <Text style={styles.category}>{item.category}</Text> : null}
                      {item.description ? (
                        <Text numberOfLines={2} style={styles.desc}>
                          {item.description}
                        </Text>
                      ) : null}
                      <View style={styles.cardFooter}>
                        <View style={styles.badges}>
                          <Pressable
                            disabled={!canToggleAvailability || isBusy}
                            onPress={() => handleToggleAvailability(item)}
                            style={[
                              styles.badge,
                              { backgroundColor: available ? colors.successSoft : colors.surfaceMuted },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeText,
                                { color: available ? colors.success : colors.textMuted },
                              ]}
                            >
                              {isBusy ? 'Saving…' : available ? 'In stock' : 'Unavailable'}
                            </Text>
                          </Pressable>
                          {item.isCombo && (
                            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                              <Text style={[styles.badgeText, { color: colors.accent }]}>Combo</Text>
                            </View>
                          )}
                        </View>

                        {canManageMenu && (
                          <View style={styles.itemActions}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Edit ${item.name}`}
                              onPress={() => openEditItem(item)}
                              style={styles.iconBtn}
                            >
                              <Ionicons name="create-outline" size={15} color={colors.accent} />
                              <Text style={styles.iconBtnText}>Edit</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Delete ${item.name}`}
                              hitSlop={6}
                              onPress={() =>
                                setDeleteTarget({ type: 'item', id: item.id, name: item.name })
                              }
                              style={styles.iconBtnDanger}
                            >
                              <Ionicons name="trash-outline" size={15} color={colors.danger} />
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Add / Edit Dish Modal */}
      <AppModal
        visible={itemModalOpen}
        onClose={() => !savingItem && setItemModalOpen(false)}
        title={editingItem ? 'Edit Dish' : 'Add New Dish'}
        description={
          editingItem
            ? 'Update dish details, pricing, category, and stock availability.'
            : 'Add a dish with its price, food type, category, and description.'
        }
        actions={
          <>
            <DialogButton
              title="Cancel"
              variant="secondary"
              onPress={() => !savingItem && setItemModalOpen(false)}
            />
            <DialogButton
              title={savingItem ? 'Saving…' : editingItem ? 'Save Changes' : 'Add Dish'}
              onPress={handleSaveItem}
            />
          </>
        }
      >
        <ScrollView style={{ maxHeight: 380, flexGrow: 0, flexShrink: 1 }} keyboardShouldPersistTaps="handled">
          <View style={styles.modalForm}>
            {itemError ? <Text style={styles.modalError}>{itemError}</Text> : null}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Dish Name *</Text>
              <TextInput
                value={itemName}
                onChangeText={(v) => { setItemName(v); setItemError(''); }}
                placeholder="e.g. Paneer Butter Masala"
                placeholderTextColor={colors.textMuted}
                style={styles.modalInput}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Price (₹) *</Text>
              <TextInput
                value={itemPrice}
                onChangeText={(v) => { setItemPrice(v); setItemError(''); }}
                placeholder="e.g. 240"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                style={styles.modalInput}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Food Type</Text>
              <View style={styles.optionRow}>
                {FOOD_TYPES.map((ft) => {
                  const active = itemFoodType === ft.id;
                  return (
                    <Pressable
                      key={ft.id}
                      onPress={() => setItemFoodType(ft.id)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {ft.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {categories.length > 0 ? (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.optionRow}>
                  {categories.map((cat) => {
                    const active = itemCategoryId === cat.id;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => setItemCategoryId(cat.id)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                value={itemDescription}
                onChangeText={setItemDescription}
                placeholder="Optional short description"
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.modalInput, { minHeight: 72, textAlignVertical: 'top', paddingTop: 10 }]}
              />
            </View>

            <Pressable
              onPress={() => setItemAvailable((v) => !v)}
              style={styles.toggleRow}
            >
              <View>
                <Text style={styles.fieldLabel}>Available in Stock</Text>
                <Text style={styles.toggleHint}>
                  Turn off to temporarily hide or mark out of stock.
                </Text>
              </View>
              <View
                style={[
                  styles.togglePill,
                  { backgroundColor: itemAvailable ? colors.successSoft : colors.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    { color: itemAvailable ? colors.success : colors.textMuted },
                  ]}
                >
                  {itemAvailable ? 'In Stock' : 'Unavailable'}
                </Text>
              </View>
            </Pressable>
          </View>
        </ScrollView>
      </AppModal>

      {/* Add / Edit Category Modal */}
      <AppModal
        visible={catModalOpen}
        onClose={() => !savingCat && setCatModalOpen(false)}
        title={editingCat ? 'Edit Category' : 'Add Category'}
        description="Organize your menu dishes into categories."
        actions={
          <>
            {editingCat ? (
              <DialogButton
                title="Delete"
                variant="destructive"
                onPress={() =>
                  setDeleteTarget({ type: 'category', id: editingCat.id, name: editingCat.name })
                }
              />
            ) : null}
            <DialogButton
              title="Cancel"
              variant="secondary"
              onPress={() => !savingCat && setCatModalOpen(false)}
            />
            <DialogButton
              title={savingCat ? 'Saving…' : editingCat ? 'Save' : 'Create'}
              onPress={handleSaveCategory}
            />
          </>
        }
      >
        <View style={styles.modalForm}>
          {catError ? <Text style={styles.modalError}>{catError}</Text> : null}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Category Name *</Text>
            <TextInput
              value={catName}
              onChangeText={setCatName}
              placeholder="e.g. Starters, Main Course"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Description</Text>
            <TextInput
              value={catDescription}
              onChangeText={setCatDescription}
              placeholder="Optional description"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
          </View>
        </View>
      </AppModal>

      {/* Delete Confirmation Modal */}
      <AppModal
        visible={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.type === 'category' ? 'Category' : 'Dish'}?`}
        description={`Are you sure you want to delete "${deleteTarget?.name || ''}"? This cannot be undone.`}
        actions={
          <>
            <DialogButton
              title="Cancel"
              variant="secondary"
              onPress={() => !deleting && setDeleteTarget(null)}
            />
            <DialogButton
              title={deleting ? 'Deleting…' : 'Delete'}
              variant="destructive"
              onPress={handleConfirmDelete}
            />
          </>
        }
      />
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 12 },
    headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    secondaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    refreshText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    feedbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.accentSoft,
      borderRadius: radius.sm,
      paddingHorizontal: 12,
      paddingVertical: 9,
      marginBottom: 10,
    },
    feedbackText: { color: colors.accent, fontSize: 12, fontWeight: '700', flex: 1 },
    primaryBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginBottom: 6 },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 16 },
    searchInput: {
      height: 44,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: 14,
      color: colors.text,
      fontSize: 13,
    },
    chipRow: { gap: 8, paddingVertical: 2 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    chipActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
    chipText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
    chipTextActive: { color: colors.accent, fontWeight: '700' },
    catBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
    },
    catBarText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    catEditBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    catEditText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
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
    imgPlaceholder: {
      width: 72,
      height: 72,
      borderRadius: 12,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: { flex: 1, minWidth: 0, gap: 4 },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    nameWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    name: { color: colors.text, fontSize: 14, fontWeight: '700', flex: 1 },
    price: { color: colors.text, fontSize: 13, fontWeight: '800' },
    category: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
    desc: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginTop: 4,
      flexWrap: 'wrap',
    },
    badges: { flexDirection: 'row', gap: 6 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    itemActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    iconBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: radius.sm,
      backgroundColor: colors.accentSoft,
    },
    iconBtnText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    iconBtnDanger: {
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: radius.sm,
      backgroundColor: colors.dangerSoft,
    },
    modalForm: { gap: 12 },
    modalError: {
      color: colors.danger,
      backgroundColor: colors.dangerSoft,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: radius.sm,
      fontSize: 12,
      fontWeight: '600',
    },
    field: { gap: 6 },
    fieldLabel: { color: colors.text, fontSize: 12, fontWeight: '700' },
    modalInput: {
      minHeight: 42,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 13,
    },
    optionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    toggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 6,
    },
    toggleHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    togglePill: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  });
}
