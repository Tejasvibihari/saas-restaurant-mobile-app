import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SectionCard } from '../../components/section-card';
import { Btn, Chip, ChipRow, Input, Notice } from '../../components/ui/controls';
import { ColorField } from '../../components/ui/form-fields';
import { tablesApi } from '../../services/api';
import { useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/tokens';
import { AI_STEPS, COLOR_FIELDS, THEME_PRESETS, normalizeTheme } from './branch-settings-model';

export function ThemePanel({ branch, restaurantName, theme, onChange }) {
  const { colors } = useTheme();
  return (
    <>
      <SectionCard title="Customer QR preview">
        <MenuPreview theme={theme} branch={branch} restaurantName={restaurantName} />
      </SectionCard>

      <SectionCard title="Presets">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {THEME_PRESETS.map((preset) => {
            const active = theme.preset === preset.id;
            return (
              <Pressable
                key={preset.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                onPress={() => onChange(normalizeTheme({ ...preset, preset: preset.id }))}
                style={{ flexGrow: 1, flexBasis: '46%', gap: 8, padding: 10, borderRadius: radius.sm, borderWidth: 2, borderColor: active ? colors.accent : colors.border, backgroundColor: colors.surfaceMuted }}
              >
                <View style={{ flexDirection: 'row', gap: 4 }}>
                  {COLOR_FIELDS.map((f) => (
                    <View key={f.key} style={{ flex: 1, height: 24, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(128,128,128,0.35)', backgroundColor: preset[f.key] }} />
                  ))}
                </View>
                <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>{preset.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SectionCard>

      <SectionCard title="Custom colors">
        <View style={{ gap: 14 }}>
          {COLOR_FIELDS.map((f) => (
            <ColorField key={f.key} label={f.label} value={theme[f.key]} onChange={(hex) => onChange({ preset: 'custom', [f.key]: hex })} />
          ))}
        </View>
      </SectionCard>

      <AiThemeCard branch={branch} restaurantName={restaurantName} onUse={onChange} />
    </>
  );
}

function MenuPreview({ theme, branch, restaurantName }) {
  const text = { color: theme.textColor };
  const card = { backgroundColor: theme.surfaceColor, borderRadius: radius.sm, borderWidth: 1, borderColor: 'rgba(128,128,128,0.25)' };
  const pill = { overflow: 'hidden', color: '#FFFFFF', backgroundColor: theme.secondaryColor, borderRadius: 12, fontWeight: '700' };
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: radius.md, backgroundColor: theme.backgroundColor }}>
      <View style={[card, { overflow: 'hidden' }]}>
        <View style={{ height: 6, backgroundColor: theme.primaryColor }} />
        <View style={{ padding: 12, gap: 6 }}>
          <Text style={[text, { fontSize: 11, opacity: 0.7 }]}>{restaurantName || 'Restaurant'}</Text>
          <Text style={[text, { fontSize: 17, fontWeight: '800' }]}>{branch.name}</Text>
          <Text style={[pill, { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, fontSize: 11 }]}>Dine-In · Table T-01</Text>
        </View>
      </View>
      <View style={[card, { flexDirection: 'row', alignItems: 'center', padding: 12 }]}>
        <View style={{ flex: 1 }}>
          <Text style={[text, { fontSize: 13, fontWeight: '700' }]}>Chef&apos;s Special Platter</Text>
          <Text style={[text, { fontSize: 12, opacity: 0.75 }]}>₹280</Text>
        </View>
        <Text style={[pill, { paddingHorizontal: 12, paddingVertical: 6, fontSize: 12 }]}>+ Add</Text>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: theme.primaryColor, borderRadius: radius.sm, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>1 item</Text>
        <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>View Order</Text>
      </View>
    </View>
  );
}

function AiThemeCard({ branch, restaurantName, onUse }) {
  const { colors } = useTheme();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState({ branchName: branch.name || '', cuisine: '', restaurantType: '', emotion: '', foodType: '', themeMode: 'Light Mode', description: '' });
  const [result, setResult] = useState(null); // { themeName, rationale, theme }
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null); // { tone, text }
  const current = AI_STEPS[step];
  const last = step === AI_STEPS.length - 1;
  const answer = (value) => setAnswers((a) => ({ ...a, [current.key]: value }));

  const generate = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const data = await tablesApi.generateThemeAi(answers);
      if (data?.theme) {
        setResult({ themeName: data.themeName || 'AI Custom Theme', rationale: data.rationale || '', theme: normalizeTheme(data.theme) });
      } else {
        setMessage({ tone: 'error', text: "Couldn't generate a theme. Try again." });
      }
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't generate a theme." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SectionCard title="AI theme assistant" action={`${step + 1} of ${AI_STEPS.length}`}>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {AI_STEPS.map((s, i) => (
            <View key={s.key} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.surfaceMuted }} />
          ))}
        </View>
        <View>
          <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{current.title}</Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{current.question}</Text>
        </View>
        {current.options.length ? (
          <ChipRow scroll={false}>
            {current.options.map((opt) => (
              <Chip key={opt} label={opt} active={answers[current.key] === opt} onPress={() => answer(opt)} />
            ))}
          </ChipRow>
        ) : null}
        <Input accessibilityLabel={current.title} value={answers[current.key]} onChangeText={answer} placeholder={current.placeholder} multiline={current.key === 'description'} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn variant="secondary" title="Back" disabled={step === 0} style={{ flex: 1 }} onPress={() => setStep(step - 1)} />
          {last ? (
            <Btn title={result ? 'Regenerate' : 'Generate theme'} loading={loading} style={{ flex: 2 }} onPress={generate} />
          ) : (
            <Btn title="Next" style={{ flex: 2 }} onPress={() => setStep(step + 1)} />
          )}
        </View>
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
        {result ? (
          <View style={{ gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '800' }}>{result.themeName}</Text>
            {result.rationale ? <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>{result.rationale}</Text> : null}
            <MenuPreview theme={result.theme} branch={branch} restaurantName={restaurantName} />
            <Btn
              title="Use This Theme"
              onPress={() => {
                onUse(result.theme);
                setMessage({ tone: 'success', text: 'Applied. Tap Save below to publish it to your QR menu.' });
              }}
            />
          </View>
        ) : null}
      </View>
    </SectionCard>
  );
}
