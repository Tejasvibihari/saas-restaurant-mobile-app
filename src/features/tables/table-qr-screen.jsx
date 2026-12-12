import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import * as Location from 'expo-location';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { ConfirmationModal } from '../../components/ui/FeedbackDialogs';
import { Spinner } from '../../components/ui/Spinner';
import { Badge, Btn, Checkbox, Chip, ChipRow, Field, Input, Notice } from '../../components/ui/controls';
import { useAuth } from '../../features/auth/AuthProvider';
import { tablesApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { buildQrImageUrl, buildTableMenuUrl, printQrCards, shareMenuLink, shareQrCardsPdf } from './qr-utils';

const STATUSES = ['available', 'occupied', 'reserved', 'inactive'];
const STATUS_TONES = { available: 'success', occupied: 'warning', reserved: 'accent', inactive: 'neutral' };

function slug(text) {
  return String(text || '').toLowerCase().replace(/\s+/g, '-');
}

export function TableQrScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const canManageTables = user?.userType === 'admin' || user?.userType === 'branch_manager' || (!user?.userType && user?.role === 'admin');

  const [branches, setBranches] = useState([]);
  const [branch, setBranch] = useState(null);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(null); // { tone, text }
  const [busyId, setBusyId] = useState('');
  const [exporting, setExporting] = useState('');

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewTable, setPreviewTable] = useState(null);
  const [form, setForm] = useState({ open: false, initial: null, key: 0 });
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'one' | 'bulk', table?, ids? }
  const [deleting, setDeleting] = useState(false);

  const loadTables = useCallback(
    async (branchIdOverride) => {
      setError('');
      try {
        const targetId = branchIdOverride ?? selectedBranchId;
        const res = await tablesApi.getOverview(targetId || undefined);
        setBranches(Array.isArray(res?.branches) ? res.branches : []);
        setBranch(res?.branch ?? null);
        if (res?.branch?._id && !targetId) setSelectedBranchId(String(res.branch._id));
        setTables(Array.isArray(res?.tables) ? res.tables : []);
      } catch (err) {
        setError(err?.message || "Couldn't load tables.");
      } finally {
        setLoading(false);
      }
    },
    [selectedBranchId],
  );

  useEffect(() => {
    const t = setTimeout(() => loadTables(), 0);
    return () => clearTimeout(t);
  }, [loadTables]);

  const restaurantName = branch?.restaurantName?.trim() || user?.restaurant?.name || 'Restaurant';
  const branchName = branch?.name || 'Main Branch';
  const geo = branch?.geofence ?? {};
  const isGeofenceReady = geo.latitude !== null && geo.latitude !== undefined && geo.longitude !== null && geo.longitude !== undefined;

  const takeawayTable = useMemo(() => tables.find((t) => t.orderType === 'takeaway') ?? null, [tables]);
  const dineInTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      if (t.orderType !== 'dine_in') return false;
      if (!q) return true;
      return `${t.tableNumber} ${t.area ?? ''} ${t.label ?? ''}`.toLowerCase().includes(q);
    });
  }, [tables, search]);

  const allSelected = dineInTables.length > 0 && dineInTables.every((t) => selectedIds.includes(t.id));
  const toggleSelect = (id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const runExport = async (key, list, title) => {
    setExporting(key);
    setMessage(null);
    try {
      await shareQrCardsPdf(list, branchName, restaurantName, title);
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't create the QR PDF." });
    } finally {
      setExporting('');
    }
  };

  const createTakeaway = async () => {
    setBusyId('takeaway');
    setMessage(null);
    try {
      const res = await tablesApi.create({ orderType: 'takeaway', branchId: branch?._id });
      if (res?.table) setTables((prev) => [...prev, res.table]);
      setMessage({ tone: 'success', text: 'Takeaway QR created.' });
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't create the takeaway QR." });
    } finally {
      setBusyId('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'bulk') {
        await tablesApi.bulkDelete(deleteTarget.ids);
        const idSet = new Set(deleteTarget.ids);
        setTables((prev) => prev.filter((t) => !idSet.has(t.id)));
        setSelectedIds([]);
        setMessage({ tone: 'success', text: `Deleted ${deleteTarget.ids.length} ${deleteTarget.ids.length === 1 ? 'table' : 'tables'}.` });
      } else {
        await tablesApi.remove(deleteTarget.table.id);
        setTables((prev) => prev.filter((t) => t.id !== deleteTarget.table.id));
        setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.table.id));
        setMessage({ tone: 'success', text: `Table ${deleteTarget.table.tableNumber} deleted.` });
      }
      setDeleteTarget(null);
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't delete." });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const styles = makeStyles(colors);

  const deleteCopy =
    deleteTarget?.type === 'bulk'
      ? {
          title: `Delete ${deleteTarget.ids.length} selected ${deleteTarget.ids.length === 1 ? 'table' : 'tables'}?`,
          message: 'All selected table QR codes will be permanently removed.',
          confirm: `Delete ${deleteTarget.ids.length}`,
        }
      : { title: `Delete Table ${deleteTarget?.table?.tableNumber ?? ''}?`, message: 'Its QR code will stop working immediately.', confirm: 'Delete table' };

  return (
    <View>
      <PageHeader
        eyebrow="FLOOR · QR CODES"
        title="Tables & QR Codes"
        description="Manage dine-in tables, takeaway QR, and geo-fencing for your branch."
        action={
          <View style={styles.headerActions}>
            <Btn
              size="sm"
              variant="secondary"
              icon="download-outline"
              title="All QRs (PDF)"
              loading={exporting === 'all'}
              disabled={tables.length === 0}
              onPress={() => runExport('all', tables, `${slug(branchName)}-all-qrs`)}
            />
            {canManageTables ? (
              <Btn size="sm" icon="add" title="Add Tables" disabled={!isGeofenceReady} onPress={() => setForm((p) => ({ open: true, initial: null, key: p.key + 1 }))} />
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Table status" onPress={() => router.navigate('/table-status')} style={styles.iconBtn}>
              <MaterialCommunityIcons name="table-furniture" size={16} color={colors.text} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Refresh tables" onPress={() => loadTables()} style={styles.iconBtn}>
              <Ionicons name="refresh-outline" size={16} color={colors.text} />
            </Pressable>
          </View>
        }
      />

      {branches.length > 1 ? (
        <View style={{ marginBottom: 12 }}>
          <ChipRow>
            {branches.map((b) => {
              const id = String(b._id || b.id);
              return (
                <Chip
                  key={id}
                  label={b.name}
                  active={String(branch?._id) === id}
                  onPress={() => {
                    setSelectedBranchId(id);
                    setSelectedIds([]);
                    setLoading(true);
                    loadTables(id);
                  }}
                />
              );
            })}
          </ChipRow>
        </View>
      ) : null}

      {message ? (
        <View style={{ marginBottom: 12 }}>
          <Notice tone={message.tone} onClose={() => setMessage(null)}>{message.text}</Notice>
        </View>
      ) : null}

      {loading && tables.length === 0 && !branch ? (
        <SectionCard>
          <Spinner size="large" label="Loading tables…" />
        </SectionCard>
      ) : error && !branch ? (
        <SectionCard title="Couldn't load tables">
          <Text style={styles.errorText}>{error}</Text>
          <Btn size="sm" title="Try again" onPress={() => loadTables()} style={{ alignSelf: 'flex-start' }} />
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {canManageTables && !isGeofenceReady ? (
            <Notice tone="warning">Geo-fence setup required: set your branch GPS latitude & longitude and tap Save geo-fence below before creating tables or QR codes.</Notice>
          ) : null}

          {canManageTables ? (
            <GeofenceCard
              key={`${branch?._id}-${geo.latitude}-${geo.longitude}-${geo.radiusMeters}`}
              branch={branch}
              onSaved={(next) => {
                if (next) setBranch(next);
              }}
            />
          ) : null}

          <SectionCard title="Counter & Pickup QR">
            <Text style={[styles.mutedText, { marginBottom: 12 }]}>No table number needed. Customers scan to view menu for takeaway.</Text>
            {takeawayTable ? (
              <View style={styles.takeawayRow}>
                <Pressable accessibilityRole="button" accessibilityLabel="Open large takeaway QR" onPress={() => setPreviewTable(takeawayTable)} style={styles.qrBox}>
                  <Image source={{ uri: buildQrImageUrl(buildTableMenuUrl(takeawayTable), 200) }} style={styles.qrThumb} />
                </Pressable>
                <View style={{ flex: 1, gap: 8 }}>
                  <Text style={styles.qrTitle}>Takeaway Menu QR</Text>
                  <Text style={styles.mutedText}>{branchName} · Tap the QR to enlarge</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    <Btn size="sm" variant="secondary" icon="share-outline" title="Share QR" loading={exporting === 'takeaway'} onPress={() => runExport('takeaway', [takeawayTable], 'takeaway-qr')} />
                    <Btn size="sm" variant="ghost" icon="link-outline" title="Share link" onPress={() => shareMenuLink(takeawayTable, branchName).catch(() => {})} />
                  </View>
                </View>
              </View>
            ) : canManageTables ? (
              <Btn size="sm" icon="add" title="Create takeaway QR" loading={busyId === 'takeaway'} disabled={!isGeofenceReady} onPress={createTakeaway} style={{ alignSelf: 'flex-start' }} />
            ) : (
              <Text style={styles.mutedText}>No takeaway QR has been created for this branch yet.</Text>
            )}
          </SectionCard>

          <Input value={search} onChangeText={setSearch} placeholder="Search by table number, area, or label…" />

          {dineInTables.length > 0 ? (
            <View style={styles.bulkBar}>
              <Btn size="sm" variant="secondary" title={allSelected ? 'Unselect all' : `Select all (${dineInTables.length})`} onPress={() => setSelectedIds(allSelected ? [] : dineInTables.map((t) => t.id))} />
              {selectedIds.length > 0 ? (
                <>
                  <Btn
                    size="sm"
                    variant="secondary"
                    icon="download-outline"
                    title={`Export (${selectedIds.length})`}
                    loading={exporting === 'selected'}
                    onPress={() => runExport('selected', dineInTables.filter((t) => selectedIds.includes(t.id)), `${slug(branchName)}-selected-qrs`)}
                  />
                  <Btn size="sm" variant="ghost" icon="print-outline" title="Print" onPress={() => printQrCards(dineInTables.filter((t) => selectedIds.includes(t.id)), branchName, restaurantName).catch(() => {})} />
                  {canManageTables ? (
                    <Btn size="sm" variant="danger" title={`Delete (${selectedIds.length})`} onPress={() => setDeleteTarget({ type: 'bulk', ids: [...selectedIds] })} />
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}

          {dineInTables.length === 0 ? (
            <SectionCard>
              <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
                <Text style={styles.emptyTitle}>{search ? 'No tables match your search' : 'No dine-in tables yet'}</Text>
                <Text style={[styles.mutedText, { textAlign: 'center' }]}>Create single or batch alphanumeric tables (e.g. T-01, A1, VIP-1) to generate scannable QR codes.</Text>
                {canManageTables && !search ? (
                  <Btn size="sm" icon="add" title="Add your first table" disabled={!isGeofenceReady} onPress={() => setForm((p) => ({ open: true, initial: null, key: p.key + 1 }))} />
                ) : null}
              </View>
            </SectionCard>
          ) : (
            <View style={styles.qrGrid}>
              {dineInTables.map((table) => {
                const selected = selectedIds.includes(table.id);
                return (
                  <View key={table.id} style={[styles.qrCard, selected && { borderColor: colors.accent, borderWidth: 2 }]}>
                    <View style={styles.cardTop}>
                      <Checkbox checked={selected} onChange={() => toggleSelect(table.id)} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.qrTitle}>Table {table.tableNumber}</Text>
                        <Text style={styles.qrMeta} numberOfLines={1}>{table.area || 'Main Hall'} · {table.capacity} seats</Text>
                      </View>
                      <Badge label={table.status} tone={STATUS_TONES[table.status] ?? 'neutral'} />
                    </View>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Open large QR code for table ${table.tableNumber}`} onPress={() => setPreviewTable(table)} style={[styles.qrBox, { alignSelf: 'center' }]}>
                      <Image source={{ uri: buildQrImageUrl(buildTableMenuUrl(table), 200) }} style={styles.qrThumb} />
                    </Pressable>
                    <Text style={styles.qrLabel} numberOfLines={1}>{table.label || 'Dine-in QR Menu'}</Text>
                    <View style={styles.cardActions}>
                      <Btn size="sm" variant="secondary" icon="share-outline" title="QR" loading={exporting === table.id} onPress={() => runExport(table.id, [table], `table-${table.tableNumber}-qr`)} />
                      {canManageTables ? (
                        <>
                          <Btn size="sm" variant="soft" icon="create-outline" accessibilityLabel={`Edit table ${table.tableNumber}`} onPress={() => setForm((p) => ({ open: true, initial: table, key: p.key + 1 }))} />
                          <Btn size="sm" variant="dangerSoft" icon="trash-outline" accessibilityLabel={`Delete table ${table.tableNumber}`} loading={busyId === table.id} onPress={() => setDeleteTarget({ type: 'one', table })} />
                        </>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {form.open ? (
        <TableFormModal
          key={form.key}
          initial={form.initial}
          onClose={() => setForm((p) => ({ ...p, open: false }))}
          onCreateSingle={async (payload) => {
            const res = await tablesApi.create({ ...payload, branchId: branch?._id });
            if (res?.table) setTables((prev) => [...prev, res.table]);
            setMessage({ tone: 'success', text: `Table ${payload.tableNumber} created.` });
          }}
          onCreateBulk={async (payload) => {
            const res = await tablesApi.bulkCreate({ ...payload, branchId: branch?._id });
            const created = Array.isArray(res?.tables) ? res.tables : [];
            setTables((prev) => [...prev, ...created]);
            setMessage({ tone: 'success', text: `Created ${created.length} ${created.length === 1 ? 'table' : 'tables'}.` });
          }}
          onUpdate={async (id, payload) => {
            setBusyId(id);
            try {
              const res = await tablesApi.update(id, payload);
              if (res?.table) setTables((prev) => prev.map((t) => (t.id === id ? res.table : t)));
              setMessage({ tone: 'success', text: `Table ${payload.tableNumber} updated.` });
            } finally {
              setBusyId('');
            }
          }}
        />
      ) : null}

      <AppModal
        visible={Boolean(previewTable)}
        onClose={() => setPreviewTable(null)}
        title={previewTable?.orderType === 'takeaway' ? 'Takeaway Menu QR' : `Table ${previewTable?.tableNumber || ''} QR`}
        description={`${restaurantName} · ${branchName} · Scan with phone camera to open menu`}
        actions={
          <>
            <DialogButton title="Share" variant="secondary" onPress={() => previewTable && runExport('preview', [previewTable], 'qr-code')} />
            <DialogButton title="Print" variant="secondary" onPress={() => previewTable && printQrCards([previewTable], branchName, restaurantName).catch(() => {})} />
            <DialogButton title="Close" onPress={() => setPreviewTable(null)} />
          </>
        }
      >
        {previewTable ? (
          <View style={styles.bigQrWrap}>
            <View style={styles.bigQrBox}>
              <Image source={{ uri: buildQrImageUrl(buildTableMenuUrl(previewTable), 520) }} style={styles.bigQrImg} resizeMode="contain" />
            </View>
            <Text style={styles.bigQrCaption}>{previewTable.orderType === 'takeaway' ? 'TAKEAWAY' : `TABLE ${previewTable.tableNumber}`}</Text>
          </View>
        ) : null}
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

function GeofenceCard({ branch, onSaved }) {
  const { colors } = useTheme();
  const geo = branch?.geofence ?? {};
  const isConfigured = geo.latitude !== null && geo.latitude !== undefined && geo.longitude !== null && geo.longitude !== undefined;
  const [latitude, setLatitude] = useState(geo.latitude != null ? String(geo.latitude) : '');
  const [longitude, setLongitude] = useState(geo.longitude != null ? String(geo.longitude) : '');
  const [radiusMeters, setRadiusMeters] = useState(String(geo.radiusMeters ?? 100));
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const detectGps = async () => {
    setLocating(true);
    setMessage(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Location permission is needed to read your GPS position.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setLatitude(pos.coords.latitude.toFixed(6));
      setLongitude(pos.coords.longitude.toFixed(6));
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't read your GPS location." });
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    if (!branch?._id) return;
    const lat = latitude.trim() === '' ? null : Number(latitude);
    const lng = longitude.trim() === '' ? null : Number(longitude);
    if ((lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) || (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180))) {
      setMessage({ tone: 'error', text: 'Enter a valid latitude (-90 to 90) and longitude (-180 to 180).' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await tablesApi.updateGeofence(branch._id, { enabled: true, latitude: lat, longitude: lng, radiusMeters: Number(radiusMeters) || 100 });
      onSaved(res?.branch);
      setMessage({ tone: 'success', text: 'Geo-fence settings saved.' });
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't update geo-fence." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard title="Dine-in Geo-Fencing">
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.text, fontSize: 13, fontWeight: '700' }}>Block remote dine-in orders</Text>
          <Badge label={isConfigured ? `Always Active (${geo.radiusMeters ?? radiusMeters}m)` : 'Setup Required'} tone={isConfigured ? 'success' : 'warning'} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field label="Latitude" style={{ flex: 1 }}>
            <Input small value={latitude} onChangeText={setLatitude} keyboardType="numbers-and-punctuation" placeholder="25.5941" />
          </Field>
          <Field label="Longitude" style={{ flex: 1 }}>
            <Input small value={longitude} onChangeText={setLongitude} keyboardType="numbers-and-punctuation" placeholder="85.1376" />
          </Field>
        </View>
        <Field label="Radius (meters)" hint="Guests must be within this distance of the branch to place dine-in orders.">
          <Input small value={radiusMeters} onChangeText={setRadiusMeters} keyboardType="number-pad" />
        </Field>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Btn size="sm" variant="secondary" icon="locate-outline" title="Use current GPS" loading={locating} onPress={detectGps} />
          <Btn size="sm" title="Save geo-fence" loading={saving} onPress={handleSave} />
        </View>
      </View>
    </SectionCard>
  );
}

function TableFormModal({ initial, onClose, onCreateSingle, onCreateBulk, onUpdate }) {
  const isEdit = Boolean(initial);
  const [mode, setMode] = useState('single');
  const [tableNumber, setTableNumber] = useState(initial?.tableNumber ?? '');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [area, setArea] = useState(initial?.area ?? 'Main Hall');
  const [capacity, setCapacity] = useState(String(initial?.capacity ?? 4));
  const [status, setStatus] = useState(initial?.status ?? 'available');
  const [prefix, setPrefix] = useState('T-');
  const [startNumber, setStartNumber] = useState('1');
  const [count, setCount] = useState('5');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    setError('');
    if (isEdit || mode === 'single') {
      const cleaned = String(tableNumber).trim().toUpperCase();
      if (!cleaned || !/^[A-Za-z0-9][A-Za-z0-9\-_ ]{0,29}$/.test(cleaned)) {
        setError('Enter an alphanumeric table number (e.g. T-01, A1, 10).');
        return;
      }
      setSaving(true);
      try {
        const payload = { orderType: 'dine_in', tableNumber: cleaned, label: label.trim(), area: area.trim() || 'Main Hall', capacity: Number(capacity) || 4, status };
        if (isEdit) await onUpdate(initial.id, payload);
        else await onCreateSingle(payload);
        onClose();
      } catch (err) {
        setError(err?.message || "Couldn't save table.");
      } finally {
        setSaving(false);
      }
      return;
    }
    const n = Number(count) || 5;
    if (n < 1 || n > 50) {
      setError('You can create between 1 and 50 tables at once.');
      return;
    }
    setSaving(true);
    try {
      await onCreateBulk({ prefix: prefix.trim().toUpperCase(), startNumber: Number(startNumber) || 1, count: n, area: area.trim() || 'Main Hall', capacity: Number(capacity) || 4 });
      onClose();
    } catch (err) {
      setError(err?.message || "Couldn't create tables.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppModal
      visible
      onClose={() => !saving && onClose()}
      title={isEdit ? `Edit Table ${initial.tableNumber}` : 'Add Dine-in Tables'}
      actions={
        <>
          <DialogButton title="Cancel" variant="secondary" onPress={() => !saving && onClose()} />
          <DialogButton title={saving ? 'Saving…' : isEdit ? 'Save changes' : mode === 'bulk' ? `Create ${count || 0} tables` : 'Create table'} onPress={handleSubmit} />
        </>
      }
    >
      <ScrollView style={{ maxHeight: 420, flexGrow: 0 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 12 }}>
          {!isEdit ? (
            <ChipRow scroll={false}>
              <Chip label="Single table" active={mode === 'single'} onPress={() => setMode('single')} />
              <Chip label="Batch create" active={mode === 'bulk'} onPress={() => setMode('bulk')} />
            </ChipRow>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {isEdit || mode === 'single' ? (
            <>
              <Field label="Table number (alphanumeric)">
                <Input value={tableNumber} onChangeText={setTableNumber} autoCapitalize="characters" placeholder="e.g. T-01, A1, VIP-2" />
              </Field>
              <Field label="Friendly label (optional)">
                <Input value={label} onChangeText={setLabel} placeholder="e.g. Window Booth" />
              </Field>
            </>
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field label="Prefix" style={{ flex: 1 }}>
                <Input value={prefix} onChangeText={setPrefix} autoCapitalize="characters" placeholder="T-" />
              </Field>
              <Field label="Start #" style={{ flex: 1 }}>
                <Input value={startNumber} onChangeText={setStartNumber} keyboardType="number-pad" />
              </Field>
              <Field label="Count" style={{ flex: 1 }}>
                <Input value={count} onChangeText={setCount} keyboardType="number-pad" />
              </Field>
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Field label="Floor / Area" style={{ flex: 1 }}>
              <Input value={area} onChangeText={setArea} placeholder="Main Hall, Rooftop…" />
            </Field>
            <Field label="Seats" style={{ width: 90 }}>
              <Input value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
            </Field>
          </View>
          {isEdit ? (
            <Field label="Status">
              <ChipRow scroll={false}>
                {STATUSES.map((s) => (
                  <Chip key={s} label={s.charAt(0).toUpperCase() + s.slice(1)} active={status === s} onPress={() => setStatus(s)} />
                ))}
              </ChipRow>
            </Field>
          ) : null}
        </View>
      </ScrollView>
    </AppModal>
  );
}

function makeStyles(colors) {
  return StyleSheet.create({
    sections: { gap: 14 },
    headerActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    iconBtn: { width: 36, height: 34, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginBottom: 10 },
    mutedText: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
    emptyTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
    takeawayRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    bulkBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
    qrGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    qrCard: { flexGrow: 1, flexBasis: '46%', minWidth: 150, gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    cardActions: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
    qrBox: { width: 104, height: 104, borderRadius: 12, backgroundColor: '#FFFFFF', padding: 6, alignItems: 'center', justifyContent: 'center' },
    qrThumb: { width: '100%', height: '100%' },
    qrTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
    qrMeta: { color: colors.textMuted, fontSize: 11 },
    qrLabel: { color: colors.textMuted, fontSize: 11, textAlign: 'center', fontWeight: '600' },
    bigQrWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 10 },
    bigQrBox: { width: 260, height: 260, borderRadius: 18, backgroundColor: '#FFFFFF', padding: 14, alignItems: 'center', justifyContent: 'center' },
    bigQrImg: { width: '100%', height: '100%' },
    bigQrCaption: { color: colors.text, fontSize: 20, fontWeight: '900', letterSpacing: 1 },
  });
}
