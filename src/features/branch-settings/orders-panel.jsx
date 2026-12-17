import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SectionCard } from '../../components/section-card';
import { Chip, ChipRow, Field, Input } from '../../components/ui/controls';
import { ToggleRow } from '../../components/ui/form-fields';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { NOTIFICATION_EVENTS, PAYMENT_MODES, ROLE_OPTIONS } from './branch-settings-model';

const toggleIn = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function OrdersPanel({ branch, settings, onChange }) {
  const { colors } = useTheme();

  const togglePayment = (id) => {
    const next = toggleIn(settings.paymentModes, id);
    if (next.length === 0) return; // at least one payment option stays on
    onChange({ paymentModes: next, paymentMode: next[0] });
  };

  return (
    <>
      <SectionCard title="Ordering & payment">
        <View style={{ gap: 10 }}>
          <ToggleRow label="Customers can order from the QR menu" value={settings.orderingEnabled} onChange={(orderingEnabled) => onChange({ orderingEnabled })} />
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 4 }}>Payment methods customers can use (at least one):</Text>
          {PAYMENT_MODES.map((mode) => {
            const active = settings.paymentModes.includes(mode.id);
            return (
              <Pressable
                key={mode.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                onPress={() => togglePayment(mode.id)}
                style={{ flexDirection: 'row', gap: 10, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: active ? colors.accent : colors.border, backgroundColor: active ? colors.accentSoft : colors.surfaceMuted }}
              >
                <Ionicons name={active ? 'checkbox' : 'square-outline'} size={20} color={active ? colors.accent : colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{mode.title}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 2 }}>{mode.desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </SectionCard>

      {settings.paymentModes.includes('manual_upi') ? (
        <SectionCard title="UPI details">
          <View style={{ gap: 14 }}>
            <Field label="Merchant UPI ID *" hint="Used for GPay, PhonePe, and Paytm links.">
              <Input value={settings.upiId} onChangeText={(upiId) => onChange({ upiId })} placeholder="e.g. restaurant@okaxis" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
            </Field>
            <Field label="Merchant display name">
              <Input value={settings.upiMerchantName} onChangeText={(upiMerchantName) => onChange({ upiMerchantName })} placeholder={branch.name} />
            </Field>
            <Field label="Merchant mobile (optional)">
              <Input value={settings.merchantPhone} onChangeText={(merchantPhone) => onChange({ merchantPhone })} placeholder="+91 98765 43210" keyboardType="phone-pad" />
            </Field>
          </View>
        </SectionCard>
      ) : null}

      <SectionCard title="Who gets notified">
        <View style={{ gap: 18 }}>
          {NOTIFICATION_EVENTS.map((event) => {
            const roles = settings.notifications[event.key];
            return (
              <Field key={event.key} label={event.title} hint={event.hint}>
                <ChipRow scroll={false}>
                  {ROLE_OPTIONS.map((role) => (
                    <Chip
                      key={role.id}
                      label={role.label}
                      icon={roles.includes(role.id) ? 'checkmark' : undefined}
                      active={roles.includes(role.id)}
                      onPress={() => onChange({ notifications: { ...settings.notifications, [event.key]: toggleIn(roles, role.id) } })}
                    />
                  ))}
                </ChipRow>
              </Field>
            );
          })}
        </View>
      </SectionCard>
    </>
  );
}
