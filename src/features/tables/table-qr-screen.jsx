import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { AppModal, DialogButton } from '../../components/ui/AppModal';
import { Spinner } from '../../components/ui/Spinner';
import { tablesApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';

const CUSTOMER_WEB_URL = (
  process.env.EXPO_PUBLIC_CUSTOMER_URL ||
  process.env.EXPO_CUSTOMER_URL ||
  'https://customer.eatwana.in'
).replace(/\/$/, '');

function buildTableMenuUrl(table) {
  return `${CUSTOMER_WEB_URL}/m/${table.qrToken}`;
}

function buildQrImageUrl(data, size = 300) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=12&data=${encodeURIComponent(data)}`;
}

export function TableQrScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  const [tables, setTables] = useState([]);
  const [branch, setBranch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [previewTable, setPreviewTable] = useState(null);

  const loadTables = useCallback(async () => {
    setError('');
    try {
      const res = await tablesApi.getOverview();
      setTables(Array.isArray(res?.tables) ? res.tables : []);
      setBranch(res?.branch ?? null);
    } catch (err) {
      setError(err?.message || "Couldn't load table QR codes.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => loadTables(), 0);
    return () => clearTimeout(t);
  }, [loadTables]);

  const takeawayTable = tables.find((t) => t.orderType === 'takeaway') ?? null;
  const dineInTables = tables.filter((t) => t.orderType !== 'takeaway');
  const styles = makeStyles(colors);

  return (
    <View>
      <PageHeader
        eyebrow="FLOOR · QR CODES"
        title="Table QR Codes"
        description="Tap any QR code to open it full-screen for guests to scan."
        action={
          <View style={styles.headerActions}>
            <Pressable onPress={() => router.navigate('/table-status')} style={styles.secondaryBtn}>
              <MaterialCommunityIcons name="table-furniture" size={15} color={colors.text} />
              <Text style={styles.secondaryBtnText}>Table Status</Text>
            </Pressable>
            <Pressable onPress={loadTables} style={styles.secondaryBtn}>
              <Ionicons name="refresh-outline" size={15} color={colors.text} />
            </Pressable>
          </View>
        }
      />

      {loading && tables.length === 0 ? (
        <SectionCard>
          <Spinner size="large" label="Loading QR codes…" />
        </SectionCard>
      ) : error && tables.length === 0 ? (
        <SectionCard title="Couldn't load QR codes">
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadTables} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Retry</Text>
          </Pressable>
        </SectionCard>
      ) : (
        <View style={styles.sections}>
          {takeawayTable && (
            <SectionCard title="Takeaway Counter QR">
              <Pressable
                onPress={() => setPreviewTable(takeawayTable)}
                style={styles.qrRowCard}
              >
                <View style={styles.qrBox}>
                  <Image
                    source={{ uri: buildQrImageUrl(buildTableMenuUrl(takeawayTable), 180) }}
                    style={styles.qrThumb}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.qrTitle}>Takeaway Menu QR</Text>
                  <Text style={styles.qrMeta}>
                    {branch?.name || 'Main Branch'} · Tap to enlarge for scanning
                  </Text>
                </View>
                <Ionicons name="expand-outline" size={18} color={colors.accent} />
              </Pressable>
            </SectionCard>
          )}

          <SectionCard title={`Dine-in Tables (${dineInTables.length})`}>
            {dineInTables.length === 0 ? (
              <Text style={styles.emptyText}>No tables found in this branch.</Text>
            ) : (
              <View style={styles.qrGrid}>
                {dineInTables.map((table) => (
                  <Pressable
                    key={table.id}
                    onPress={() => setPreviewTable(table)}
                    style={styles.qrCard}
                  >
                    <View style={styles.qrBox}>
                      <Image
                        source={{ uri: buildQrImageUrl(buildTableMenuUrl(table), 180) }}
                        style={styles.qrThumb}
                      />
                    </View>
                    <Text style={styles.qrTitle}>Table {table.tableNumber}</Text>
                    <Text style={styles.qrMeta}>
                      {table.area || 'Main Hall'} · {table.capacity} seats
                    </Text>
                    <Text style={styles.tapHint}>Tap to enlarge</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </SectionCard>
        </View>
      )}

      {/* Big-Screen QR Modal */}
      <AppModal
        visible={Boolean(previewTable)}
        onClose={() => setPreviewTable(null)}
        title={
          previewTable?.orderType === 'takeaway'
            ? 'Takeaway Menu QR'
            : `Table ${previewTable?.tableNumber || ''} QR`
        }
        description={`${branch?.name || 'Restaurant'} · Scan with phone camera to open menu`}
        actions={<DialogButton title="Close" onPress={() => setPreviewTable(null)} />}
      >
        {previewTable ? (
          <View style={styles.bigQrWrap}>
            <View style={styles.bigQrBox}>
              <Image
                source={{ uri: buildQrImageUrl(buildTableMenuUrl(previewTable), 480) }}
                style={styles.bigQrImg}
                resizeMode="contain"
              />
            </View>
          </View>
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
      paddingHorizontal: 11,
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
    errorText: { color: colors.danger, fontSize: 12, fontWeight: '700', marginBottom: 10 },
    emptyText: { color: colors.textMuted, fontSize: 12, textAlign: 'center', paddingVertical: 14 },
    qrRowCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 10,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    qrGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    qrCard: {
      flexGrow: 1,
      flexBasis: '46%',
      alignItems: 'center',
      gap: 6,
      padding: 12,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
    },
    qrBox: {
      width: 96,
      height: 96,
      borderRadius: 10,
      backgroundColor: '#FFFFFF',
      padding: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qrThumb: { width: '100%', height: '100%' },
    qrTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
    qrMeta: { color: colors.textMuted, fontSize: 11, textAlign: 'center' },
    tapHint: { color: colors.accent, fontSize: 11, fontWeight: '700' },
    bigQrWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
    bigQrBox: {
      width: 260,
      height: 260,
      borderRadius: 18,
      backgroundColor: '#FFFFFF',
      padding: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bigQrImg: { width: '100%', height: '100%' },
  });
}
