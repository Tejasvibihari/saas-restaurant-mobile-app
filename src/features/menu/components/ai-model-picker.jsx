import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Input, Panel } from '../../../components/ui/controls';
import { useTheme } from '../../../theme/ThemeProvider';
import { radius } from '../../../theme/tokens';

const FALLBACK_MODELS = [
  { id: 'gemini', label: 'Gemini', premium: false, available: true, requiresPin: false },
  { id: 'openai', label: 'ChatGPT (OpenAI)', premium: true, available: false, requiresPin: true },
];

const DESCRIPTIONS = {
  gemini: 'Fast and included. Works well for most menus.',
  openai: 'Premium model for hard-to-read menus. Needs a PIN.',
};

/**
 * Choose which AI reads the menu. Gemini is the default; ChatGPT is premium
 * and asks for the PIN set by the Super Admin before it can be selected.
 */
export function AiModelPicker({ models, value, onChange, unlocked, onUnlock, pinLength = 6, disabled = false }) {
  const { colors } = useTheme();
  const list = models?.length ? models : FALLBACK_MODELS;
  const [pinFor, setPinFor] = useState(null);
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);

  const choose = (model) => {
    if (disabled || model.id === value || !model.available) return;
    if (model.requiresPin && !unlocked) {
      setPinFor(model.id);
      setPin('');
      setPinError('');
      return;
    }
    setPinFor(null);
    onChange(model.id);
  };

  const submitPin = async () => {
    if (pin.length !== pinLength) {
      setPinError(`Enter all ${pinLength} digits.`);
      return;
    }
    setChecking(true);
    setPinError('');
    try {
      await onUnlock(pin);
      onChange(pinFor);
      setPinFor(null);
      setPin('');
    } catch (err) {
      setPinError(err?.message || 'Incorrect PIN.');
      setPin('');
    } finally {
      setChecking(false);
    }
  };

  const pinModel = list.find((m) => m.id === pinFor);

  return (
    <Panel title="AI model" subtitle="Choose which AI reads your menu.">
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        {list.map((model) => {
          const selected = model.id === value;
          const locked = model.requiresPin && !unlocked;
          const unavailable = !model.available;
          return (
            <Pressable
              key={model.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: disabled || unavailable }}
              disabled={disabled || unavailable}
              onPress={() => choose(model)}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 10,
                borderRadius: radius.sm,
                borderWidth: 1,
                borderColor: selected ? colors.accent : colors.border,
                backgroundColor: selected ? colors.accentSoft : colors.surfaceMuted,
                padding: 10,
                opacity: disabled || unavailable ? 0.55 : 1,
              }}
            >
              <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
                <Ionicons name={model.id === 'openai' ? 'planet-outline' : 'sparkles'} size={18} color={model.id === 'openai' ? colors.text : colors.accent} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '700' }}>{model.label}</Text>
                  {model.id === 'gemini' ? (
                    <Text style={{ color: colors.textMuted, fontSize: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: 6 }}>Default</Text>
                  ) : null}
                  {model.premium ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: radius.pill, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: locked ? colors.warningSoft : colors.successSoft }}>
                      <Ionicons name={locked ? 'lock-closed' : 'checkmark'} size={10} color={locked ? colors.warning : colors.success} />
                      <Text style={{ color: locked ? colors.warning : colors.success, fontSize: 10, fontWeight: '700' }}>{locked ? 'Locked' : 'Unlocked'}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  {unavailable
                    ? model.configured === false
                      ? 'Not set up on the server yet.'
                      : 'Not enabled for your account yet.'
                    : DESCRIPTIONS[model.id] ?? ''}
                </Text>
              </View>
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? colors.accent : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>

      {pinModel ? (
        <View style={{ gap: 10, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.surface, padding: 12 }}>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
            <Ionicons name="lock-closed-outline" size={18} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>Enter PIN to unlock {pinModel.label}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11 }}>Ask your platform administrator for the {pinLength}-digit PIN.</Text>
            </View>
          </View>
          <Input
            value={pin}
            onChangeText={(t) => {
              setPin(t.replace(/\D/g, '').slice(0, pinLength));
              if (pinError) setPinError('');
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={pinLength}
            autoFocus
            invalid={Boolean(pinError)}
            placeholder={'•'.repeat(pinLength)}
            accessibilityLabel="Premium AI PIN"
            style={{ letterSpacing: 6, textAlign: 'center', fontSize: 18 }}
          />
          {pinError ? <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>{pinError}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn size="sm" title="Unlock" loading={checking} disabled={pin.length !== pinLength} onPress={submitPin} />
            <Btn
              size="sm"
              variant="ghost"
              title="Cancel"
              disabled={checking}
              onPress={() => {
                setPinFor(null);
                setPin('');
                setPinError('');
              }}
            />
          </View>
        </View>
      ) : null}
    </Panel>
  );
}
