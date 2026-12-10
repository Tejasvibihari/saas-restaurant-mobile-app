import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useFloatingBar } from '../../components/layout/app-shell';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../auth/AuthProvider';
import { ordersApi } from '../../services/api';
import { notifyOrderUpdates } from '../../services/notifications/order-notifications';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/$/, '');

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

// Unsaved carts per table for this app session, so leaving Take Order (back, drawer,
// tabs) and coming back to the same table doesn't silently throw the order away.
const cartDrafts = new Map();
const draftKey = (branchId, tableId) => `${branchId || 'default'}:${tableId}`;

// Returns an error message for an invalid optional mobile number, or '' when it's fine.
function validatePhone(raw) {
  const value = raw.trim();
  if (!value) return '';
  if (!/^\+?[\d\s-]+$/.test(value)) return 'Mobile number can only contain digits, spaces, - and a leading +.';
  const digits = value.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return 'Enter a full mobile number (10 digits, optionally with country code).';
  return '';
}

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export function TakeOrderScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useTheme();

  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canApplyDiscount =
    user?.userType === 'admin' ||
    user?.userType === 'branch_manager' ||
    (!user?.userType && user?.role === 'admin') ||
    user?.role === 'cashier' ||
    perms.includes('*') ||
    perms.includes('billing.collect');

  const [branchId, setBranchId] = useState('');
  const [context, setContext] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedTable, setSelectedTable] = useState(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [optionItem, setOptionItem] = useState(null);
  const [optionVariant, setOptionVariant] = useState('');
  const [optionCustomizations, setOptionCustomizations] = useState({});
  const [optionNotes, setOptionNotes] = useState('');
  const [cartOpen, setCartOpen] = useState(false);

  const loadContext = useCallback(async (targetBranchId = branchId) => {
    setLoading(true);
    setError('');
    try {
      const res = await ordersApi.posContext(targetBranchId || undefined);
      setContext(res);
      if (!targetBranchId && res?.selectedBranch?.id) {
        setBranchId(res.selectedBranch.id);
      }
    } catch (err) {
      setError(err?.message || "Couldn't load tables and menu.");
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    const t = setTimeout(() => loadContext(), 0);
    return () => clearTimeout(t);
  }, [loadContext]);

  const branches = context?.branches ?? [];
  const availableTables = context?.availableTables ?? [];
  const occupiedTables = context?.occupiedTables ?? [];
  const categories = context?.categories ?? [];
  const items = useMemo(() => context?.items ?? [], [context]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== 'all' && item.categoryId !== selectedCategoryId) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.category} ${item.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, search]);

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.unitPrice * entry.quantity, 0),
    [cart],
  );
  const totalCartItems = useMemo(
    () => cart.reduce((sum, entry) => sum + entry.quantity, 0),
    [cart],
  );
  const manualDiscountAmount = useMemo(() => {
    const val = Number(discountValue) || 0;
    if (!canApplyDiscount || val <= 0) return 0;
    return discountType === 'percentage'
      ? Math.round((cartSubtotal * Math.min(100, val)) / 100)
      : Math.min(cartSubtotal, val);
  }, [canApplyDiscount, discountType, discountValue, cartSubtotal]);

  const discountError = useMemo(() => {
    if (!canApplyDiscount || !discountValue.trim()) return '';
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val < 0) return 'Enter a valid discount.';
    if (discountType === 'percentage' && val > 100) return 'Percentage discount cannot exceed 100%.';
    if (discountType === 'flat' && val > cartSubtotal) return 'Flat discount cannot exceed the items subtotal.';
    return '';
  }, [canApplyDiscount, discountType, discountValue, cartSubtotal]);
  const phoneError = useMemo(() => validatePhone(customerPhone), [customerPhone]);

  const openTable = (table, defaults = {}) => {
    const draft = cartDrafts.get(draftKey(branchId, table.id));
    setSelectedTable(table);
    setCart(draft?.cart ?? []);
    setCustomerName(draft?.customerName ?? defaults.customerName ?? '');
    setCustomerPhone(draft?.customerPhone ?? defaults.customerPhone ?? '');
    setCustomerNote(draft?.customerNote ?? '');
    setDiscountType(draft?.discountType ?? 'percentage');
    setDiscountValue(draft?.discountValue ?? '');
    setSubmitError('');
  };

  // Keep the selected table's draft in step with the cart and guest details.
  useEffect(() => {
    if (!selectedTable) return;
    const key = draftKey(branchId, selectedTable.id);
    if (cart.length === 0) {
      cartDrafts.delete(key);
      return;
    }
    cartDrafts.set(key, { cart, customerName, customerPhone, customerNote, discountType, discountValue });
  }, [branchId, selectedTable, cart, customerName, customerPhone, customerNote, discountType, discountValue]);

  const qtyByItemId = useMemo(() => {
    const map = new Map();
    for (const c of cart) {
      map.set(c.menuItemId, (map.get(c.menuItemId) || 0) + c.quantity);
    }
    return map;
  }, [cart]);

  const decrementDish = useCallback((menuItemId) => {
    setCart((prev) => {
      const idx = [...prev].reverse().findIndex((c) => c.menuItemId === menuItemId);
      if (idx < 0) return prev;
      const targetIdx = prev.length - 1 - idx;
      return prev
        .map((c, i) => (i === targetIdx ? { ...c, quantity: c.quantity - 1 } : c))
        .filter((c) => c.quantity > 0);
    });
  }, []);

  const openItemPicker = (item) => {
    const variants = Array.isArray(item.variants) ? item.variants : [];
    const groups = Array.isArray(item.customizationGroups) ? item.customizationGroups : [];

    if (variants.length === 0 && groups.length === 0) {
      const unitPrice = getDisplayPrice(item);
      setCart((prev) => {
        const key = `${item.id}::`;
        const idx = prev.findIndex((c) => c.key === key);
        if (idx >= 0) {
          return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
        }
        return [
          ...prev,
          {
            key,
            menuItemId: item.id,
            name: item.name,
            variantName: '',
            customizations: [],
            unitPrice,
            quantity: 1,
            notes: '',
          },
        ];
      });
      return;
    }

    const defVariant = variants.find((v) => v.isDefault) ?? variants[0];
    const initCustom = {};
    for (const g of groups) {
      initCustom[g.name] = (g.options ?? []).filter((o) => o.isDefault).map((o) => o.name);
    }
    setOptionItem(item);
    setOptionVariant(defVariant?.name || '');
    setOptionCustomizations(initCustom);
    setOptionNotes('');
  };

  const confirmOptionItem = () => {
    if (!optionItem) return;
    const variants = Array.isArray(optionItem.variants) ? optionItem.variants : [];
    const chosenVar = variants.find((v) => v.name === optionVariant) ?? variants[0];
    const base = chosenVar ? chosenVar.price : optionItem.price ?? 0;
    const discounted = getOfferPrice(base, optionItem.discount);

    let extra = 0;
    const customizations = [];
    for (const group of optionItem.customizationGroups ?? []) {
      const chosen = optionCustomizations[group.name] ?? [];
      if (group.required && chosen.length === 0) {
        setSubmitError(`Please select "${group.name}" for ${optionItem.name}.`);
        return;
      }
      if (chosen.length > 0) {
        for (const optName of chosen) {
          const opt = (group.options ?? []).find((o) => o.name === optName);
          if (opt) extra += Number(opt.price) || 0;
        }
        customizations.push({ groupName: group.name, optionNames: chosen });
      }
    }

    const unitPrice = discounted + extra;
    const key = `${optionItem.id}:${chosenVar?.name || ''}:${JSON.stringify(customizations)}:${optionNotes.trim()}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.key === key);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          key,
          menuItemId: optionItem.id,
          name: optionItem.name,
          variantName: chosenVar?.name || '',
          customizations,
          unitPrice,
          quantity: 1,
          notes: optionNotes.trim(),
        },
      ];
    });
    setOptionItem(null);
    setSubmitError('');
  };

  const updateCartQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  };

  const handlePlaceOrder = async () => {
    if (!selectedTable || cart.length === 0) return;
    if (phoneError || discountError) {
      setSubmitError(phoneError || discountError);
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      await ordersApi.createManual({
        branchId,
        tableId: selectedTable.id,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerNote: customerNote.trim(),
        ...(canApplyDiscount && Number(discountValue) > 0
          ? { discountType, discountValue: Number(discountValue) }
          : {}),
        items: cart.map((c) => ({
          menuItemId: c.menuItemId,
          variantName: c.variantName,
          customizations: c.customizations,
          quantity: c.quantity,
          notes: c.notes,
        })),
      });
      cartDrafts.delete(draftKey(branchId, selectedTable.id));
      setCart([]);
      notifyOrderUpdates();
      setCartOpen(false);
      router.navigate('/orders');
    } catch (err) {
      setSubmitError(err?.message || "Couldn't place order.");
    } finally {
      setSubmitting(false);
    }
  };

  const styles = makeStyles(colors);

  const renderFloatingCartBar = useMemo(() => {
    if (!selectedTable || totalCartItems === 0) return null;
    const bar = () => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="View order cart"
        onPress={() => setCartOpen(true)}
        style={styles.floatingBar}
      >
        <View style={styles.floatingLeft}>
          <View style={styles.floatingBadge}>
            <Text style={styles.floatingBadgeText}>{totalCartItems}</Text>
          </View>
          <View>
            <Text style={styles.floatingTitle}>
              {totalCartItems} {totalCartItems === 1 ? 'item' : 'items'} added · {formatCurrency(cartSubtotal)}
            </Text>
            <Text style={styles.floatingSub}>
              Table {selectedTable.tableNumber} · Tap to view cart &amp; place order
            </Text>
          </View>
        </View>
        <View style={styles.floatingAction}>
          <Text style={styles.floatingActionText}>View Cart</Text>
          <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
        </View>
      </Pressable>
    );
    return bar;
  }, [selectedTable, totalCartItems, cartSubtotal, styles]);

  useFloatingBar(renderFloatingCartBar);

  return (
    <View>
      <PageHeader
        eyebrow="WAITER · POS ORDER"
        title="Take Order"
        description={
          selectedTable
            ? `Table ${selectedTable.tableNumber}${selectedTable.activeOrder ? ` · Adding to ${selectedTable.activeOrder.orderNumber}` : ' · New dine-in order'}`
            : 'Choose an available table below (or an occupied table at the bottom to add items).'
        }
        action={
          <View style={styles.headerActions}>
            {selectedTable ? (
              <Pressable
                onPress={() => {
                  // The cart stays saved as this table's draft and comes back when it's reopened.
                  setSelectedTable(null);
                  setCart([]);
                  setSubmitError('');
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>Change Table</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => loadContext()} style={styles.secondaryBtn}>
              <Ionicons name="refresh-outline" size={15} color={colors.text} />
              <Text style={styles.secondaryBtnText}>Refresh</Text>
            </Pressable>
          </View>
        }
      />

      {branches.length > 1 && !selectedTable && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow} style={styles.chipScroll}>
          {branches.map((b) => {
            const active = branchId === b.id;
            return (
              <Pressable
                key={b.id}
                onPress={() => {
                  setBranchId(b.id);
                  loadContext(b.id);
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
      )}

      {loading && !context ? (
        <SectionCard>
          <Spinner size="large" label="Loading tables and menu…" />
        </SectionCard>
      ) : error && !context ? (
        <SectionCard title="Unable to load">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => loadContext()} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : !selectedTable ? (
        <View style={styles.sections}>
          {/* Available Tables */}
          <SectionCard title={`Available Tables (${availableTables.length})`}>
            <Text style={styles.subCaption}>
              Tables with no active running order. Tap to start taking an order.
            </Text>
            {availableTables.length === 0 ? (
              <Text style={styles.emptyText}>
                All tables currently have active orders. Tap an occupied table below to add items.
              </Text>
            ) : (
              <View style={styles.tableGrid}>
                {availableTables.map((table) => (
                  <Pressable
                    key={table.id}
                    onPress={() => {
                      openTable(table);
                    }}
                    style={styles.tableCard}
                  >
                    <View style={styles.tableTop}>
                      <Text style={styles.tableTitle}>Table {table.tableNumber}</Text>
                      <View style={[styles.dot, { backgroundColor: colors.success }]} />
                    </View>
                    <Text style={styles.tableMeta}>
                      {table.area} · {table.capacity} seats
                    </Text>
                    <Text style={styles.tableAction}>Tap to order →</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </SectionCard>

          {/* Occupied Tables at the Bottom */}
          {occupiedTables.length > 0 && (
            <SectionCard title={`Occupied Tables (${occupiedTables.length})`}>
              <Text style={styles.subCaption}>
                Tables with active orders running. Tap to add more items.
              </Text>
              <View style={styles.tableGrid}>
                {occupiedTables.map((table) => (
                  <Pressable
                    key={table.id}
                    onPress={() => {
                      openTable(table, {
                        customerName: table.activeOrder?.customerName || '',
                        customerPhone: table.activeOrder?.customerPhone || '',
                      });
                    }}
                    style={[styles.tableCard, styles.occupiedCard]}
                  >
                    <View style={styles.tableTop}>
                      <Text style={styles.tableTitle}>Table {table.tableNumber}</Text>
                      <View style={[styles.badge, { backgroundColor: colors.warningSoft }]}>
                        <Text style={[styles.badgeText, { color: colors.warning }]}>
                          {table.activeOrder?.status}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.occupiedOrder}>{table.activeOrder?.orderNumber}</Text>
                    <Text style={styles.tableMeta}>
                      {table.activeOrder?.itemCount} items ·{' '}
                      {formatCurrency(table.activeOrder?.totalAmount)}
                    </Text>
                    <Text style={styles.tableAction}>+ Add items →</Text>
                  </Pressable>
                ))}
              </View>
            </SectionCard>
          )}
        </View>
      ) : (
        <View style={styles.sections}>
          {/* Search & Category Filters */}
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search dishes…"
            placeholderTextColor={colors.textMuted}
            style={styles.searchInput}
          />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              onPress={() => setSelectedCategoryId('all')}
              style={[styles.chip, selectedCategoryId === 'all' && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedCategoryId === 'all' && styles.chipTextActive]}>
                Most Frequent &amp; All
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
                    {cat.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Menu Items (sorted by most frequent first) */}
          <View style={styles.menuList}>
            {filteredItems.map((item) => {
              const price = getDisplayPrice(item);
              const imgUri = resolveMediaUrl(item.imageUrl);
              const dishQty = qtyByItemId.get(item.id) || 0;
              return (
                <View key={item.id} style={styles.dishCard}>
                  {imgUri ? (
                    <Image source={{ uri: imgUri }} style={styles.dishImg} />
                  ) : (
                    <View style={styles.dishImgPlaceholder}>
                      <Ionicons name="restaurant-outline" size={20} color={colors.textMuted} />
                    </View>
                  )}
                  <View style={styles.dishInfo}>
                    <Text numberOfLines={1} style={styles.dishName}>
                      {item.name}
                    </Text>
                    <View style={styles.dishMetaRow}>
                      <Text style={styles.dishPrice}>{formatCurrency(price)}</Text>
                      {item.orderCount > 0 && (
                        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                          <Text style={[styles.badgeText, { color: colors.accent }]}>
                            Popular · {item.orderCount}×
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  {dishQty > 0 ? (
                    <View style={styles.dishStepper}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease ${item.name}`}
                        onPress={() => decrementDish(item.id)}
                        style={styles.dishStepBtn}
                      >
                        <Text style={styles.dishStepText}>-</Text>
                      </Pressable>
                      <Text style={styles.dishQtyText}>{dishQty}</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Increase ${item.name}`}
                        onPress={() => openItemPicker(item)}
                        style={styles.dishStepBtn}
                      >
                        <Text style={styles.dishStepText}>+</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable onPress={() => openItemPicker(item)} style={styles.addBtn}>
                      <Text style={styles.addBtnText}>+ Add</Text>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {/* Floating Cart Modal */}
      <Modal
        visible={cartOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCartOpen(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.cartModalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCartOpen(false)} />
          <View style={styles.cartModalCard}>
            <View style={styles.cartModalHeader}>
              <View>
                <Text style={styles.cartModalTitle}>
                  Table {selectedTable?.tableNumber} Order
                </Text>
                <Text style={styles.cartModalSub}>
                  {selectedTable?.activeOrder
                    ? `Adding to ${selectedTable.activeOrder.orderNumber}`
                    : `${totalCartItems} ${totalCartItems === 1 ? 'item' : 'items'} in cart`}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close cart"
                onPress={() => setCartOpen(false)}
                style={styles.closeCartBtn}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>

            <ScrollView style={styles.cartModalScroll} keyboardShouldPersistTaps="handled">
              <View style={styles.cartFields}>
                <Text style={styles.optionalHeading}>Guest Details (Optional)</Text>
                <TextInput
                  value={customerName}
                  onChangeText={(v) => { setCustomerName(v); setSubmitError(''); }}
                  placeholder="Customer name (optional)"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
                <TextInput
                  value={customerPhone}
                  onChangeText={(v) => { setCustomerPhone(v); setSubmitError(''); }}
                  placeholder="Mobile number (optional)"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
                {phoneError ? <Text style={styles.errorText}>{phoneError}</Text> : null}
                <TextInput
                  value={customerNote}
                  onChangeText={(v) => { setCustomerNote(v); setSubmitError(''); }}
                  placeholder="Kitchen note (optional)"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />
              </View>

              {canApplyDiscount && (
                <View style={styles.cartFields}>
                  <Text style={styles.optionalHeading}>Manual Discount (Optional)</Text>
                  <View style={styles.optionWrap}>
                    <Pressable
                      onPress={() => { setDiscountType('percentage'); setSubmitError(''); }}
                      style={[styles.chip, discountType === 'percentage' && styles.chipActive, { flex: 1, alignItems: 'center' }]}
                    >
                      <Text style={[styles.chipText, discountType === 'percentage' && styles.chipTextActive]}>
                        % Percent
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => { setDiscountType('flat'); setSubmitError(''); }}
                      style={[styles.chip, discountType === 'flat' && styles.chipActive, { flex: 1, alignItems: 'center' }]}
                    >
                      <Text style={[styles.chipText, discountType === 'flat' && styles.chipTextActive]}>
                        ₹ Flat
                      </Text>
                    </Pressable>
                  </View>
                  <TextInput
                    value={discountValue}
                    onChangeText={(v) => { setDiscountValue(v); setSubmitError(''); }}
                    placeholder={discountType === 'percentage' ? 'Discount %' : 'Discount ₹'}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    style={styles.input}
                  />
                  {discountError ? <Text style={styles.errorText}>{discountError}</Text> : null}
                </View>
              )}

              {cart.length === 0 ? (
                <Text style={styles.emptyText}>No items in cart.</Text>
              ) : (
                <View style={styles.cartList}>
                  {cart.map((c) => (
                    <View key={c.key} style={styles.cartRow}>
                      <View style={styles.cartCopy}>
                        <Text numberOfLines={1} style={styles.cartTitle}>
                          {c.name}
                          {c.variantName ? ` (${c.variantName})` : ''}
                        </Text>
                        <Text style={styles.cartSub}>{formatCurrency(c.unitPrice)} each</Text>
                      </View>
                      <View style={styles.stepper}>
                        <Pressable onPress={() => updateCartQty(c.key, -1)} style={styles.stepBtn}>
                          <Text style={styles.stepText}>-</Text>
                        </Pressable>
                        <Text style={styles.qtyText}>{c.quantity}</Text>
                        <Pressable onPress={() => updateCartQty(c.key, 1)} style={styles.stepBtn}>
                          <Text style={styles.stepText}>+</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>

            {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

            <View style={styles.cartFooter}>
              {manualDiscountAmount > 0 && (
                <View style={styles.subtotalRow}>
                  <Text style={[styles.subtotalLabel, { color: colors.success }]}>Manual Discount</Text>
                  <Text style={[styles.subtotalValue, { color: colors.success, fontSize: 13 }]}>
                    -{formatCurrency(manualDiscountAmount)}
                  </Text>
                </View>
              )}
              <View style={styles.subtotalRow}>
                <Text style={styles.subtotalLabel}>{manualDiscountAmount > 0 ? 'Total' : 'Items Subtotal'}</Text>
                <Text style={styles.subtotalValue}>
                  {formatCurrency(Math.max(0, cartSubtotal - manualDiscountAmount))}
                </Text>
              </View>
              <Pressable
                disabled={cart.length === 0 || submitting}
                onPress={handlePlaceOrder}
                style={[styles.placeBtn, (cart.length === 0 || submitting) && styles.btnDisabled]}
              >
                <Text style={styles.placeBtnText}>
                  {submitting
                    ? 'Placing Order…'
                    : selectedTable?.activeOrder
                      ? 'Add Items to Order'
                      : 'Place Order'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Variant / Customization Modal */}
      <AppModal
        visible={Boolean(optionItem)}
        onClose={() => setOptionItem(null)}
        title={optionItem?.name || 'Customize Dish'}
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => setOptionItem(null)} />
            <DialogButton title="Add to Order" onPress={confirmOptionItem} />
          </>
        }
      >
        {optionItem ? (
          <ScrollView style={{ maxHeight: 320 }}>
            <View style={{ gap: 14 }}>
              {(optionItem.variants ?? []).length > 0 && (
                <View style={{ gap: 8 }}>
                  <Text style={styles.modalLabel}>Choose Size / Variant</Text>
                  <View style={styles.optionWrap}>
                    {optionItem.variants
                      .filter((v) => v.isAvailable !== false)
                      .map((v) => {
                        const active = optionVariant === v.name;
                        return (
                          <Pressable
                            key={v.name}
                            onPress={() => setOptionVariant(v.name)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {v.name} · {formatCurrency(getOfferPrice(v.price, optionItem.discount))}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                </View>
              )}

              {(optionItem.customizationGroups ?? []).map((group) => {
                const selected = optionCustomizations[group.name] ?? [];
                return (
                  <View key={group.name} style={{ gap: 8 }}>
                    <Text style={styles.modalLabel}>
                      {group.name} {group.required ? '*' : ''}
                    </Text>
                    <View style={styles.optionWrap}>
                      {(group.options ?? [])
                        .filter((o) => o.isAvailable !== false)
                        .map((opt) => {
                          const active = selected.includes(opt.name);
                          return (
                            <Pressable
                              key={opt.name}
                              onPress={() => {
                                setOptionCustomizations((prev) => {
                                  const cur = prev[group.name] ?? [];
                                  if (group.selectionType === 'single') {
                                    return { ...prev, [group.name]: [opt.name] };
                                  }
                                  return {
                                    ...prev,
                                    [group.name]: cur.includes(opt.name)
                                      ? cur.filter((x) => x !== opt.name)
                                      : [...cur, opt.name],
                                  };
                                });
                              }}
                              style={[styles.chip, active && styles.chipActive]}
                            >
                              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                {opt.name}
                                {opt.price > 0 ? ` (+₹${opt.price})` : ''}
                              </Text>
                            </Pressable>
                          );
                        })}
                    </View>
                  </View>
                );
              })}

              <TextInput
                value={optionNotes}
                onChangeText={setOptionNotes}
                placeholder="Special dish note (optional)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
            </View>
          </ScrollView>
        ) : null}
      </AppModal>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 16 },
    headerActions: { flexDirection: 'row', gap: 8 },
    secondaryBtn: {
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
    secondaryBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    primaryBtn: {
      alignSelf: 'flex-start',
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    chipScroll: { marginBottom: 12 },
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
    subCaption: { color: colors.textMuted, fontSize: 12, marginBottom: 12 },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 14 },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginTop: 8 },
    tableGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    tableCard: {
      flexGrow: 1,
      flexBasis: '46%',
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      padding: 13,
      gap: 4,
    },
    occupiedCard: { borderColor: colors.warning, backgroundColor: colors.warningSoft },
    tableTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    tableTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    dot: { width: 9, height: 9, borderRadius: 5 },
    tableMeta: { color: colors.textMuted, fontSize: 11 },
    occupiedOrder: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
    tableAction: { color: colors.accent, fontSize: 11, fontWeight: '700', marginTop: 4 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 10, fontWeight: '800', textTransform: 'capitalize' },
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
    menuList: { gap: 10 },
    dishCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 10,
    },
    dishImg: { width: 56, height: 56, borderRadius: 10, backgroundColor: colors.surfaceMuted },
    dishImgPlaceholder: {
      width: 56,
      height: 56,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dishInfo: { flex: 1, minWidth: 0, gap: 4 },
    dishName: { color: colors.text, fontSize: 13, fontWeight: '700' },
    dishMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    dishPrice: { color: colors.text, fontSize: 13, fontWeight: '800' },
    addBtn: {
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    dishStepper: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
      paddingHorizontal: 6,
      paddingVertical: 4,
    },
    dishStepBtn: {
      width: 26,
      height: 26,
      borderRadius: 7,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dishStepText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', lineHeight: 18 },
    dishQtyText: { color: colors.accent, fontSize: 13, fontWeight: '800', minWidth: 18, textAlign: 'center' },
    floatingBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      backgroundColor: colors.accent,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 11,
      shadowColor: '#000',
      shadowOpacity: 0.22,
      shadowRadius: 8,
      elevation: 5,
    },
    floatingLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
    floatingBadge: {
      minWidth: 28,
      height: 28,
      borderRadius: 9,
      backgroundColor: 'rgba(255,255,255,0.22)',
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
    },
    floatingBadgeText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    floatingTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
    floatingSub: { color: 'rgba(255,255,255,0.85)', fontSize: 11, marginTop: 1 },
    floatingAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    floatingActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    cartModalOverlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.overlay,
    },
    cartModalCard: {
      maxHeight: '85%',
      backgroundColor: colors.elevated,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderTopWidth: 1,
      borderColor: colors.border,
      padding: 18,
    },
    cartModalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 12,
      marginBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    cartModalTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
    cartModalSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
    closeCartBtn: {
      width: 34,
      height: 34,
      borderRadius: 10,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cartModalScroll: { maxHeight: 360, flexGrow: 0, flexShrink: 1 },
    cartFields: { gap: 8, marginBottom: 12 },
    optionalHeading: { color: colors.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
    input: {
      height: 40,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 12,
    },
    cartList: { gap: 8 },
    cartRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      padding: 10,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
    },
    cartCopy: { flex: 1, minWidth: 0 },
    cartTitle: { color: colors.text, fontSize: 12, fontWeight: '700' },
    cartSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    stepBtn: {
      width: 28,
      height: 28,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stepText: { color: colors.text, fontSize: 14, fontWeight: '800' },
    qtyText: { color: colors.text, fontSize: 13, fontWeight: '800', minWidth: 18, textAlign: 'center' },
    cartFooter: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 12, paddingTop: 12, gap: 10 },
    subtotalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    subtotalLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
    subtotalValue: { color: colors.text, fontSize: 16, fontWeight: '800' },
    placeBtn: {
      minHeight: 46,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    btnDisabled: { opacity: 0.5 },
    modalLabel: { color: colors.text, fontSize: 12, fontWeight: '700' },
    optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  });
}
