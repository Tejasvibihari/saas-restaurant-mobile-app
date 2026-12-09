import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { useAuth } from '../../features/auth/AuthProvider';
import { inventoryApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

function formatCurrency(val) {
  const n = Number(val) || 0;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

const FRIENDLY_UNITS = [
  { id: 'pkt', label: 'Packets / Bottles' },
  { id: 'pcs', label: 'Pieces' },
  { id: 'kg', label: 'Kilograms (kg)' },
  { id: 'g', label: 'Grams (g)' },
  { id: 'l', label: 'Liters (l)' },
  { id: 'ml', label: 'Milliliters (ml)' },
  { id: 'box', label: 'Boxes' },
];

const ACTIVITY_LABELS = {
  restock: 'Bought / Added',
  order_restore: 'Returned (Cancelled)',
  usage: 'Used in Kitchen',
  order_deduction: 'Auto-Used by Order',
  wastage: 'Spoiled / Wasted',
  adjustment: 'Count Corrected',
};

function inferStockDefaults(name = '', category = '') {
  const n = String(name).toLowerCase();
  const c = String(category).toLowerCase();
  if (/\b(water|bottle|coke|pepsi|sprite|fanta|soda|juice|drink)\b/.test(n)) {
    const is2L = /\b2\s*l\b/.test(n);
    const is1L = /\b1\s*l\b/.test(n);
    return {
      unit: 'pkt',
      hasPackSize: true,
      packSize: is2L ? '2' : is1L ? '1' : '500',
      packUnit: is2L || is1L ? 'l' : 'ml',
    };
  }
  if (/\b(milk|oil|vinegar|syrup|sauce)\b/.test(n)) {
    return { unit: 'l', hasPackSize: false, packSize: '1', packUnit: '' };
  }
  if (/\b(paneer|cheese|butter|ghee|rice|flour|sugar|chicken|mutton|tomato|potato|onion)\b/.test(n)) {
    return { unit: 'kg', hasPackSize: false, packSize: '1', packUnit: '' };
  }
  if (c.includes('beverage') || c.includes('drink')) {
    return { unit: 'pkt', hasPackSize: true, packSize: '500', packUnit: 'ml' };
  }
  if (c.includes('dairy')) return { unit: 'l', hasPackSize: false, packSize: '1', packUnit: '' };
  if (c.includes('vegetable') || c.includes('meat') || c.includes('grain') || c.includes('spice')) {
    return { unit: 'kg', hasPackSize: false, packSize: '1', packUnit: '' };
  }
  return null;
}

export function InventoryScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();

  const isOwner = user?.userType === 'admin' || (!user?.userType && user?.role === 'admin');
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const canUpdate =
    isOwner || user?.userType === 'branch_manager' || perms.includes('*') || perms.includes('inventory.update');

  const [branchId, setBranchId] = useState('');
  const [tab, setTab] = useState('items'); // items | expenses | history
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [overview, setOverview] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [expensesData, setExpensesData] = useState({
    summary: { pendingTotal: 0, settledTotal: 0 },
    staff: [],
    expenses: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // 3-Step Add/Edit Stock Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemStep, setItemStep] = useState(1);
  const [hasPackSize, setHasPackSize] = useState(false);
  const [unitManual, setUnitManual] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Beverages');
  const [itemUnit, setItemUnit] = useState('pkt');
  const [itemPackSize, setItemPackSize] = useState('500');
  const [itemPackUnit, setItemPackUnit] = useState('ml');
  const [itemStock, setItemStock] = useState('0');
  const [itemMinStock, setItemMinStock] = useState('10');
  const [itemCost, setItemCost] = useState('0');
  const [itemErr, setItemErr] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  // + Bought / - Used Modal
  const [adjustTarget, setAdjustTarget] = useState(null); // { item, type }
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustErr, setAdjustErr] = useState('');
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Staff Cash / Expense Modal
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [expStaffId, setExpStaffId] = useState('');
  const [expStaffName, setExpStaffName] = useState('');
  const [expStaffRole, setExpStaffRole] = useState('');
  const [expCategory, setExpCategory] = useState('Personal Expense');
  const [expAmount, setExpAmount] = useState('');
  const [expNote, setExpNote] = useState('');
  const [expErr, setExpErr] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const targetBranch = isOwner && branchId ? branchId : undefined;
      const [ov, tx, exp] = await Promise.all([
        inventoryApi.overview({
          branchId: targetBranch,
          search: search.trim() || undefined,
          lowStockOnly,
        }),
        inventoryApi.transactions(targetBranch),
        inventoryApi.expenses(targetBranch),
      ]);
      setOverview(ov);
      setTransactions(Array.isArray(tx?.transactions) ? tx.transactions : []);
      if (exp) setExpensesData(exp);
      if (!branchId && ov?.branch?.id) setBranchId(ov.branch.id);
    } catch (err) {
      setError(err?.message || "Couldn't load stock.");
    } finally {
      setLoading(false);
    }
  }, [branchId, isOwner, lowStockOnly, search]);

  useEffect(() => {
    const t = setTimeout(() => loadData(), 0);
    return () => clearTimeout(t);
  }, [loadData]);

  const applySmartDefaults = (name, category) => {
    if (editingItem || unitManual) return;
    const s = inferStockDefaults(name, category);
    if (!s) return;
    setItemUnit(s.unit);
    setHasPackSize(s.hasPackSize);
    setItemPackSize(s.packSize);
    setItemPackUnit(s.packUnit);
  };

  const openCreate = () => {
    setEditingItem(null);
    setItemStep(1);
    setUnitManual(false);
    setHasPackSize(true);
    setItemName('');
    setItemCategory('Beverages');
    setItemUnit('pkt');
    setItemPackSize('500');
    setItemPackUnit('ml');
    setItemStock('0');
    setItemMinStock('10');
    setItemCost('0');
    setItemErr('');
    setItemModalOpen(true);
  };

  const openEdit = (item) => {
    setEditingItem(item);
    setItemStep(1);
    setUnitManual(true);
    setHasPackSize(Boolean(item.packUnit));
    setItemName(item.name || '');
    setItemCategory(item.category || 'Other');
    setItemUnit(item.unit || 'pkt');
    setItemPackSize(String(item.packSize ?? 1));
    setItemPackUnit(item.packUnit || 'ml');
    setItemStock(String(item.currentStock ?? 0));
    setItemMinStock(String(item.minStock ?? 5));
    setItemCost(String(item.costPerUnit ?? 0));
    setItemErr('');
    setItemModalOpen(true);
  };

  const saveItem = async () => {
    setItemErr('');
    if (!itemName.trim()) {
      setItemErr('Please enter an item name.');
      return;
    }
    setSavingItem(true);
    try {
      const payload = {
        name: itemName.trim(),
        category: itemCategory.trim() || 'Other',
        unit: itemUnit,
        packSize: hasPackSize ? Number(itemPackSize) || 1 : 1,
        packUnit: hasPackSize ? itemPackUnit : '',
        currentStock: Number(itemStock) || 0,
        minStock: Number(itemMinStock) || 0,
        costPerUnit: Number(itemCost) || 0,
        ...(isOwner && branchId ? { branchId } : {}),
      };
      if (editingItem) {
        await inventoryApi.updateItem(editingItem.id, payload);
      } else {
        await inventoryApi.createItem(payload);
      }
      setItemModalOpen(false);
      await loadData();
    } catch (err) {
      setItemErr(err?.message || "Couldn't save item.");
    } finally {
      setSavingItem(false);
    }
  };

  const submitAdjust = async () => {
    if (!adjustTarget) return;
    const qty = Number(adjustQty);
    if (Number.isNaN(qty) || qty <= 0) {
      setAdjustErr('Enter a quantity greater than 0.');
      return;
    }
    setSavingAdjust(true);
    setAdjustErr('');
    try {
      await inventoryApi.adjustItem(adjustTarget.item.id, {
        type: adjustTarget.type,
        quantity: qty,
        note: adjustNote.trim(),
      });
      setAdjustTarget(null);
      await loadData();
    } catch (err) {
      setAdjustErr(err?.message || "Couldn't update stock.");
    } finally {
      setSavingAdjust(false);
    }
  };

  const saveExpense = async () => {
    setExpErr('');
    const amt = Number(expAmount);
    if (!expStaffName.trim()) {
      setExpErr('Please enter staff name.');
      return;
    }
    if (Number.isNaN(amt) || amt <= 0) {
      setExpErr('Enter a valid amount greater than ₹0.');
      return;
    }
    setSavingExp(true);
    try {
      await inventoryApi.createExpense({
        staffId: expStaffId || undefined,
        staffName: expStaffName.trim(),
        staffRole: expStaffRole.trim(),
        category: expCategory.trim() || 'Personal Expense',
        amount: amt,
        note: expNote.trim(),
        ...(isOwner && branchId ? { branchId } : {}),
      });
      setExpModalOpen(false);
      await loadData();
    } catch (err) {
      setExpErr(err?.message || "Couldn't save expense.");
    } finally {
      setSavingExp(false);
    }
  };

  const summary = overview?.summary ?? {};
  const branches = overview?.branches ?? [];
  const items = overview?.items ?? [];
  const styles = makeStyles(colors);

  return (
    <View style={styles.root}>
      <PageHeader
        eyebrow="STOCK & CASH"
        title="Stock & Staff Cash"
        description="Track ingredients, bottles, low-stock alerts, and cash given to staff."
        action={
          canUpdate ? (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => {
                  setExpStaffId('');
                  setExpStaffName('');
                  setExpStaffRole('');
                  setExpCategory('Personal Expense');
                  setExpAmount('');
                  setExpNote('');
                  setExpErr('');
                  setExpModalOpen(true);
                }}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>+ Staff Cash</Text>
              </Pressable>
              <Pressable onPress={openCreate} style={styles.addBtn}>
                <Ionicons name="add" size={16} color="#FFFFFF" />
                <Text style={styles.addBtnText}>Add Stock</Text>
              </Pressable>
            </View>
          ) : null
        }
      />

      {isOwner && branches.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {branches.map((b) => {
            const active = branchId === b.id;
            return (
              <Pressable
                key={b.id}
                onPress={() => setBranchId(b.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{b.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Summary Row */}
      <View style={styles.kpiRow}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Items in Stock</Text>
          <Text style={styles.kpiVal}>{summary.totalItems ?? 0}</Text>
        </View>
        <Pressable
          onPress={() => {
            setTab('items');
            setLowStockOnly((v) => !v);
          }}
          style={styles.kpiCard}
        >
          <Text style={styles.kpiLabel}>Running Low</Text>
          <Text style={[styles.kpiVal, { color: colors.warning }]}>
            {(summary.lowStockCount ?? 0) + (summary.outOfStockCount ?? 0)}
          </Text>
        </Pressable>
        <Pressable onPress={() => setTab('expenses')} style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Staff Cash Pending</Text>
          <Text style={[styles.kpiVal, { color: colors.accent }]}>
            {formatCurrency(expensesData.summary?.pendingTotal)}
          </Text>
        </Pressable>
      </View>

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {[
          { id: 'items', label: `My Stock (${items.length})` },
          { id: 'expenses', label: `Staff Cash (${expensesData.expenses?.length ?? 0})` },
          { id: 'history', label: `History (${transactions.length})` },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <Pressable
              key={t.id}
              onPress={() => setTab(t.id)}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading && !overview ? (
        <SectionCard>
          <Spinner size="large" label="Loading stock…" />
        </SectionCard>
      ) : error && !overview ? (
        <SectionCard title="Couldn't load stock">
          <Text style={styles.errorText}>{error}</Text>
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {tab === 'items' && (
            <View style={styles.sections}>
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search item name…"
                placeholderTextColor={colors.textMuted}
                style={styles.searchInput}
              />

              {items.length === 0 ? (
                <SectionCard>
                  <Text style={styles.emptyText}>No stock items yet. Tap &ldquo;+ Add Stock&rdquo; to start.</Text>
                </SectionCard>
              ) : (
                items.map((item) => {
                  const toneColor = item.isOutOfStock
                    ? colors.danger
                    : item.isLowStock
                      ? colors.warning
                      : colors.success;
                  const toneBg = item.isOutOfStock
                    ? colors.dangerSoft
                    : item.isLowStock
                      ? colors.warningSoft
                      : colors.successSoft;
                  return (
                    <View key={item.id} style={styles.card}>
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>{item.name}</Text>
                          <Text style={styles.itemCat}>{item.category}</Text>
                        </View>
                        <View style={[styles.badge, { backgroundColor: toneBg }]}>
                          <Text style={[styles.badgeText, { color: toneColor }]}>
                            {item.isOutOfStock ? 'Empty' : item.isLowStock ? 'Low' : 'In Stock'}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.stockBox}>
                        <Text style={styles.stockQty}>
                          {item.currentStock} {item.unit}
                        </Text>
                        <Text style={styles.stockMeta}>
                          {item.packUnit && Number(item.packSize) > 0
                            ? `${item.packSize} ${item.packUnit} each (${item.totalContent} ${item.packUnit}) · `
                            : ''}
                          Warn below {item.minStock} {item.unit}
                        </Text>
                      </View>

                      {canUpdate && (
                        <View style={styles.cardActions}>
                          <Pressable
                            onPress={() => {
                              setAdjustQty('');
                              setAdjustNote('');
                              setAdjustErr('');
                              setAdjustTarget({ item, type: 'restock' });
                            }}
                            style={styles.buyBtn}
                          >
                            <Text style={styles.buyBtnText}>+ Bought</Text>
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              setAdjustQty('');
                              setAdjustNote('');
                              setAdjustErr('');
                              setAdjustTarget({ item, type: 'usage' });
                            }}
                            style={styles.useBtn}
                          >
                            <Text style={styles.useBtnText}>- Used</Text>
                          </Pressable>
                          <Pressable onPress={() => openEdit(item)} style={styles.editBtn}>
                            <Text style={styles.editBtnText}>Edit</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          )}

          {tab === 'expenses' && (
            <View style={styles.sections}>
              {(expensesData.expenses ?? []).length === 0 ? (
                <SectionCard>
                  <Text style={styles.emptyText}>No staff cash or personal expenses recorded.</Text>
                </SectionCard>
              ) : (
                expensesData.expenses.map((exp) => (
                  <View key={exp.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>
                          {exp.staffName} {exp.staffRole ? `(${exp.staffRole})` : ''}
                        </Text>
                        <Text style={styles.itemCat}>{exp.category}</Text>
                      </View>
                      <Text style={styles.stockQty}>{formatCurrency(exp.amount)}</Text>
                    </View>
                    {exp.note ? <Text style={styles.stockMeta}>{exp.note}</Text> : null}
                    <View style={styles.cardActions}>
                      <View
                        style={[
                          styles.badge,
                          {
                            backgroundColor:
                              exp.status === 'settled' ? colors.successSoft : colors.warningSoft,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: exp.status === 'settled' ? colors.success : colors.warning },
                          ]}
                        >
                          {exp.status === 'settled' ? 'Settled' : 'Pending'}
                        </Text>
                      </View>
                      {canUpdate && (
                        <Pressable
                          onPress={async () => {
                            await inventoryApi.settleExpense(exp.id);
                            loadData();
                          }}
                          style={styles.editBtn}
                        >
                          <Text style={styles.editBtnText}>
                            {exp.status === 'settled' ? 'Undo' : 'Mark Settled'}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                ))
              )}
            </View>
          )}

          {tab === 'history' && (
            <View style={styles.sections}>
              {transactions.length === 0 ? (
                <SectionCard>
                  <Text style={styles.emptyText}>No stock history yet.</Text>
                </SectionCard>
              ) : (
                transactions.map((tx) => (
                  <View key={tx.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{tx.itemName}</Text>
                        <Text style={styles.itemCat}>
                          {ACTIVITY_LABELS[tx.type] || tx.type} · {tx.note || tx.performedByName}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.stockQty,
                          { color: tx.quantityDelta >= 0 ? colors.success : colors.danger },
                        ]}
                      >
                        {tx.quantityDelta >= 0 ? `+${tx.quantityDelta}` : tx.quantityDelta} {tx.unit}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      )}

      {/* 3-Step Add / Edit Stock Modal */}
      <AppModal
        visible={itemModalOpen}
        onClose={() => !savingItem && setItemModalOpen(false)}
        title={editingItem ? 'Edit Stock Item' : 'Add New Stock Item'}
        description={`Question ${itemStep} of 3`}
        actions={
          <>
            {itemStep > 1 ? (
              <DialogButton
                title="← Back"
                variant="secondary"
                onPress={() => {
                  setItemErr('');
                  setItemStep((s) => Math.max(1, s - 1));
                }}
              />
            ) : (
              <DialogButton
                title="Cancel"
                variant="secondary"
                onPress={() => setItemModalOpen(false)}
              />
            )}
            {itemStep < 3 ? (
              <DialogButton
                title="Next →"
                onPress={() => {
                  setItemErr('');
                  if (itemStep === 1 && !itemName.trim()) {
                    setItemErr('Please enter an item name.');
                    return;
                  }
                  setItemStep((s) => Math.min(3, s + 1));
                }}
              />
            ) : (
              <DialogButton
                title={savingItem ? 'Saving…' : 'Save Stock'}
                onPress={saveItem}
              />
            )}
          </>
        }
      >
        <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
          <View style={styles.modalForm}>
            {itemErr ? <Text style={styles.errorText}>{itemErr}</Text> : null}

            {itemStep === 1 && (
              <>
                <Text style={styles.stepTitle}>1. What item do you want to track?</Text>
                <Text style={styles.fieldLabel}>Item Name *</Text>
                <TextInput
                  value={itemName}
                  onChangeText={(v) => {
                    setItemName(v);
                    applySmartDefaults(v, itemCategory);
                  }}
                  placeholder="e.g. Water 500ml, Paneer, Milk"
                  placeholderTextColor={colors.textMuted}
                  style={styles.modalInput}
                />
                <Text style={styles.fieldLabel}>Category (type your own or use default)</Text>
                <TextInput
                  value={itemCategory}
                  onChangeText={(v) => {
                    setItemCategory(v);
                    applySmartDefaults(itemName, v);
                  }}
                  placeholder="e.g. Beverages, Dairy"
                  placeholderTextColor={colors.textMuted}
                  style={styles.modalInput}
                />
              </>
            )}

            {itemStep === 2 && (
              <>
                <Text style={styles.stepTitle}>2. How do you count &ldquo;{itemName || 'this item'}&rdquo;?</Text>
                <View style={styles.optionWrap}>
                  {FRIENDLY_UNITS.map((u) => {
                    const active = itemUnit === u.id;
                    return (
                      <Pressable
                        key={u.id}
                        onPress={() => {
                          setUnitManual(true);
                          setItemUnit(u.id);
                        }}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>{u.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => setHasPackSize((v) => !v)}
                  style={styles.packToggle}
                >
                  <Text style={styles.fieldLabel}>
                    Fixed size per {itemUnit}? ({hasPackSize ? 'Yes' : 'No'})
                  </Text>
                </Pressable>

                {hasPackSize && (
                  <View style={styles.optionWrap}>
                    {[
                      { label: '500 ml', size: '500', unit: 'ml' },
                      { label: '1 Liter', size: '1', unit: 'l' },
                      { label: '2 Liter', size: '2', unit: 'l' },
                    ].map((p) => (
                      <Pressable
                        key={p.label}
                        onPress={() => {
                          setItemPackSize(p.size);
                          setItemPackUnit(p.unit);
                        }}
                        style={[
                          styles.chip,
                          itemPackSize === p.size && itemPackUnit === p.unit && styles.chipActive,
                        ]}
                      >
                        <Text style={styles.chipText}>{p.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}

            {itemStep === 3 && (
              <>
                <Text style={styles.stepTitle}>3. How much stock do you have right now?</Text>
                {!editingItem && (
                  <>
                    <Text style={styles.fieldLabel}>Stock Right Now ({itemUnit})</Text>
                    <TextInput
                      value={itemStock}
                      onChangeText={setItemStock}
                      keyboardType="decimal-pad"
                      style={styles.modalInput}
                    />
                  </>
                )}
                <Text style={styles.fieldLabel}>Warn me when below ({itemUnit})</Text>
                <TextInput
                  value={itemMinStock}
                  onChangeText={setItemMinStock}
                  keyboardType="decimal-pad"
                  style={styles.modalInput}
                />
                <Text style={styles.fieldLabel}>Cost per 1 {itemUnit} (₹, optional)</Text>
                <TextInput
                  value={itemCost}
                  onChangeText={setItemCost}
                  keyboardType="decimal-pad"
                  style={styles.modalInput}
                />
              </>
            )}
          </View>
        </ScrollView>
      </AppModal>

      {/* + Bought / - Used Modal */}
      <AppModal
        visible={Boolean(adjustTarget)}
        onClose={() => !savingAdjust && setAdjustTarget(null)}
        title={adjustTarget?.type === 'restock' ? 'Add Bought Stock' : 'Remove Used / Wasted'}
        description={`${adjustTarget?.item?.name || ''} (Current: ${adjustTarget?.item?.currentStock ?? 0} ${adjustTarget?.item?.unit || ''})`}
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => setAdjustTarget(null)} />
            <DialogButton title={savingAdjust ? 'Saving…' : 'Save'} onPress={submitAdjust} />
          </>
        }
      >
        <View style={styles.modalForm}>
          {adjustErr ? <Text style={styles.errorText}>{adjustErr}</Text> : null}
          {adjustTarget?.type !== 'restock' && (
            <View style={styles.optionWrap}>
              {[
                { id: 'usage', label: 'Used in Kitchen' },
                { id: 'wastage', label: 'Spoiled / Wasted' },
              ].map((o) => (
                <Pressable
                  key={o.id}
                  onPress={() => setAdjustTarget((p) => (p ? { ...p, type: o.id } : p))}
                  style={[styles.chip, adjustTarget?.type === o.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, adjustTarget?.type === o.id && styles.chipTextActive]}>
                    {o.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={styles.fieldLabel}>Quantity ({adjustTarget?.item?.unit}) *</Text>
          <TextInput
            value={adjustQty}
            onChangeText={setAdjustQty}
            keyboardType="decimal-pad"
            placeholder="e.g. 10"
            placeholderTextColor={colors.textMuted}
            style={styles.modalInput}
          />
          <Text style={styles.fieldLabel}>Note (optional)</Text>
          <TextInput
            value={adjustNote}
            onChangeText={setAdjustNote}
            placeholder="e.g. Morning delivery"
            placeholderTextColor={colors.textMuted}
            style={styles.modalInput}
          />
        </View>
      </AppModal>

      {/* Staff Cash Modal */}
      <AppModal
        visible={expModalOpen}
        onClose={() => !savingExp && setExpModalOpen(false)}
        title="Give Staff Cash / Record Expense"
        actions={
          <>
            <DialogButton title="Cancel" variant="secondary" onPress={() => setExpModalOpen(false)} />
            <DialogButton title={savingExp ? 'Saving…' : 'Save'} onPress={saveExpense} />
          </>
        }
      >
        <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
          <View style={styles.modalForm}>
            {expErr ? <Text style={styles.errorText}>{expErr}</Text> : null}
            {(expensesData.staff ?? []).length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {expensesData.staff.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => {
                      setExpStaffId(s.id);
                      setExpStaffName(s.name);
                      setExpStaffRole(s.role);
                    }}
                    style={[styles.chip, expStaffId === s.id && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, expStaffId === s.id && styles.chipTextActive]}>
                      {s.name} ({s.role})
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}
            <Text style={styles.fieldLabel}>Staff Name *</Text>
            <TextInput
              value={expStaffName}
              onChangeText={setExpStaffName}
              placeholder="e.g. Rahul Kumar"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
            <Text style={styles.fieldLabel}>Reason / Category</Text>
            <TextInput
              value={expCategory}
              onChangeText={setExpCategory}
              placeholder="e.g. Personal Expense"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
            <Text style={styles.fieldLabel}>Amount (₹) *</Text>
            <TextInput
              value={expAmount}
              onChangeText={setExpAmount}
              keyboardType="decimal-pad"
              placeholder="100"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
            <Text style={styles.fieldLabel}>Note (optional)</Text>
            <TextInput
              value={expNote}
              onChangeText={setExpNote}
              placeholder="e.g. Urgent personal advance"
              placeholderTextColor={colors.textMuted}
              style={styles.modalInput}
            />
          </View>
        </ScrollView>
      </AppModal>
    </View>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    root: { gap: 12 },
    sections: { gap: 10 },
    headerActions: { flexDirection: 'row', gap: 8 },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
      backgroundColor: colors.accent,
    },
    addBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
    secondaryBtn: {
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    kpiRow: { flexDirection: 'row', gap: 8 },
    kpiCard: {
      flex: 1,
      padding: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    kpiLabel: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
    kpiVal: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 2 },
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
    searchInput: {
      height: 42,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      color: colors.text,
      fontSize: 13,
    },
    card: {
      gap: 8,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 12,
    },
    cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    itemName: { color: colors.text, fontSize: 14, fontWeight: '700' },
    itemCat: { color: colors.textMuted, fontSize: 11, marginTop: 1 },
    badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 4 },
    badgeText: { fontSize: 10, fontWeight: '800' },
    stockBox: { backgroundColor: colors.surfaceMuted, borderRadius: radius.sm, padding: 10 },
    stockQty: { color: colors.text, fontSize: 16, fontWeight: '800' },
    stockMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
    cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
    buyBtn: { backgroundColor: colors.accent, paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.sm },
    buyBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
    useBtn: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 11, paddingVertical: 7, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border },
    useBtnText: { color: colors.text, fontSize: 11, fontWeight: '700' },
    editBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.sm, backgroundColor: colors.accentSoft },
    editBtnText: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 16 },
    modalForm: { gap: 10 },
    stepTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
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
    optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    packToggle: {
      padding: 10,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
  });
}
