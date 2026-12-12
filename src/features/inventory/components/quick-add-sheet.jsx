import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Btn, Chip, ChipRow, FormSheet, Notice } from '../../../components/ui/controls';
import { inventoryApi } from '../../../services/api';
import { useTheme } from '../../../theme/ThemeProvider';
import { QUICK_ADD_TEMPLATES, categoryEmoji, unitLabel } from '../inventory-config';

/** Tap common items to add them all at once. Stock starts at 0; use “Add” later. */
export function QuickAddSheet({ visible, existingNames, branchParam, onClose, onSaved }) {
  if (!visible) return null;
  return <QuickAddBody existingNames={existingNames} branchParam={branchParam} onClose={onClose} onSaved={onSaved} />;
}

function QuickAddBody({ existingNames, branchParam, onClose, onSaved }) {
  const { colors } = useTheme();
  const existing = useMemo(() => new Set((existingNames || []).map((n) => n.trim().toLowerCase())), [existingNames]);
  const [picked, setPicked] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const toggle = (name) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const save = async () => {
    const items = QUICK_ADD_TEMPLATES.flatMap((g) => g.items).filter((i) => picked.has(i.name));
    if (items.length === 0) {
      setError('Tap at least one item.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await inventoryApi.bulkCreate({ ...branchParam, items });
      const created = res?.created?.length ?? 0;
      const skipped = res?.skipped?.length ?? 0;
      onSaved?.(
        `${created} item${created === 1 ? '' : 's'} added${skipped ? ` (${skipped} already existed)` : ''}. Now tap “Add” on each to enter how much you have.`,
      );
    } catch (err) {
      setError(err?.message || "Couldn't add items.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet
      visible
      onClose={onClose}
      dismissible={!saving}
      title="Quick add common items"
      subtitle="Tap everything your restaurant keeps. You can change names and amounts later."
      footer={
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{picked.size} selected</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Cancel" variant="ghost" onPress={onClose} disabled={saving} />
            <Btn title={`Add ${picked.size || ''} item${picked.size === 1 ? '' : 's'}`} onPress={save} loading={saving} disabled={picked.size === 0} />
          </View>
        </View>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {QUICK_ADD_TEMPLATES.map((group) => (
        <View key={group.group} style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>
            {categoryEmoji(group.items[0]?.category)} {group.group}
          </Text>
          <ChipRow scroll={false}>
            {group.items.map((it) => {
              const already = existing.has(it.name.toLowerCase());
              const active = picked.has(it.name);
              return (
                <Chip
                  key={it.name}
                  label={`${it.name} · ${already ? 'added' : unitLabel(it.unit)}`}
                  icon={active ? 'checkmark' : undefined}
                  active={active}
                  disabled={already}
                  onPress={() => toggle(it.name)}
                />
              );
            })}
          </ChipRow>
        </View>
      ))}
    </FormSheet>
  );
}
