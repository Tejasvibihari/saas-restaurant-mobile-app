import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppModal, DialogButton } from '../../../components/ui/AppModal';
import { Badge } from '../../../components/ui/controls';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';
import { formatCurrency, formatQty, stockStatus, unitLabel } from '../inventory-config';
import { ItemAvatar, StockBar, toneOf } from './inventory-shared';

const MORE_ACTIONS = [
  { id: 'adjustment', label: 'Correct the count', icon: 'checkmark-done-outline' },
  { id: 'wastage', label: 'Mark as wasted', icon: 'trash-bin-outline' },
  { id: 'link', label: 'Link to menu dishes', icon: 'link-outline' },
  { id: 'history', label: 'See history', icon: 'time-outline' },
  { id: 'edit', label: 'Edit details', icon: 'create-outline' },
  { id: 'delete', label: 'Remove item', icon: 'trash-outline', danger: true },
];

/**
 * One stock item. The two big buttons (Add / Use) cover most daily work;
 * everything else is in the "More" menu so the card stays calm.
 */
export function StockItemCard({ item, canUpdate, onMove, onEdit, onLink, onDelete, onHistory }) {
  const { colors } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const status = stockStatus(item);
  const unit = unitLabel(item.unit);
  const hasDaysLeft = item.daysLeft !== null && item.daysLeft !== undefined && !item.isOutOfStock;

  const run = (id) => {
    setMenuOpen(false);
    if (id === 'adjustment' || id === 'wastage') onMove(id);
    else if (id === 'link') onLink();
    else if (id === 'history') onHistory();
    else if (id === 'edit') onEdit();
    else if (id === 'delete') onDelete();
  };

  return (
    <View style={{ flexGrow: 1, flexBasis: '46%', minWidth: 260, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 14, paddingBottom: 10 }}>
        <ItemAvatar category={item.category} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: colors.text, fontSize: 15, fontWeight: '800' }}>{item.name}</Text>
            <Badge label={status.label} tone={toneOf(status.variant)} />
          </View>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {item.category}
            {item.packUnit && Number(item.packSize) > 0 ? ` · ${item.packSize} ${unitLabel(item.packUnit)} each` : ''}
          </Text>
        </View>
      </View>

      <View style={{ gap: 8, paddingHorizontal: 14, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: colors.text, fontSize: 24, fontWeight: '800' }}>
            {formatQty(item.currentStock)}
            <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600' }}> {unit}</Text>
          </Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: colors.textMuted, fontSize: 11 }}>
              Alert at {formatQty(item.minStock)} {unit}
            </Text>
            {hasDaysLeft ? (
              <Text style={{ color: item.daysLeft <= 3 ? colors.warning : colors.textMuted, fontSize: 11, fontWeight: '700' }}>
                ~{item.daysLeft < 1 ? 'less than 1' : Math.round(item.daysLeft)} day{item.daysLeft >= 1.5 ? 's' : ''} left
              </Text>
            ) : null}
          </View>
        </View>
        <StockBar item={item} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2 }}>
          {item.linkedDishCount > 0 ? (
            <Pressable accessibilityRole="button" disabled={!canUpdate} onPress={onLink}>
              <Badge label={`🔗 Auto-reduces with ${item.linkedDishCount} dish${item.linkedDishCount > 1 ? 'es' : ''}`} tone="accent" />
            </Pressable>
          ) : item.itemType !== 'supply' && canUpdate ? (
            <Pressable accessibilityRole="button" onPress={onLink}>
              <Badge label="🔗 Not linked to menu" tone="neutral" />
            </Pressable>
          ) : null}
          {item.isExpired ? <Badge label="Expired" tone="danger" /> : null}
          {item.isExpiringSoon ? <Badge label="Expires soon" tone="warning" /> : null}
          {item.linkedDishes?.some((d) => d.autoHidden) ? <Badge label="Dish hidden from menu" tone="warning" /> : null}
        </View>
      </View>

      <View style={{ marginTop: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: 1, borderTopColor: colors.border, padding: 10 }}>
        {canUpdate ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Add stock to ${item.name}`}
              onPress={() => onMove('restock')}
              style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 12, backgroundColor: colors.successSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.75 : 1 })}
            >
              <Ionicons name="add" size={16} color={colors.success} />
              <Text style={{ color: colors.success, fontSize: 14, fontWeight: '800' }}>Add</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Use stock of ${item.name}`}
              onPress={() => onMove('usage')}
              style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.75 : 1 })}
            >
              <Ionicons name="remove" size={16} color={colors.text} />
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>Use</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`More actions for ${item.name}`}
              onPress={() => setMenuOpen(true)}
              style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="ellipsis-horizontal" size={18} color={colors.textMuted} />
            </Pressable>
          </>
        ) : (
          <Text style={{ color: colors.textMuted, fontSize: 12 }}>
            {item.costPerUnit > 0 ? `${formatCurrency(item.costPerUnit)} per ${unit}` : 'View only'}
          </Text>
        )}
      </View>

      <AppModal
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={item.name}
        actions={<DialogButton title="Close" variant="secondary" onPress={() => setMenuOpen(false)} />}
      >
        <View style={{ gap: 4 }}>
          {MORE_ACTIONS.map((a) => (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              onPress={() => run(a.id)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 10, borderRadius: 10, backgroundColor: pressed ? colors.surfaceMuted : 'transparent' })}
            >
              <Ionicons name={a.icon} size={18} color={a.danger ? colors.danger : colors.textMuted} />
              <Text style={{ color: a.danger ? colors.danger : colors.text, fontSize: 14, fontWeight: '600' }}>{a.label}</Text>
            </Pressable>
          ))}
        </View>
      </AppModal>
    </View>
  );
}
