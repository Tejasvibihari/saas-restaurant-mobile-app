import { useEffect, useMemo, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { AppButton, ChoiceChip, FormField, FormMessage } from '../components/auth/auth-primitives';
import { Spinner } from '../components/ui/Spinner';
import { useAuth, needsOnboarding } from '../features/auth/AuthProvider';
import { onboardingApi } from '../services/api';
import { OnboardingChoice } from '../features/onboarding/onboarding-choice';
import { useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/tokens';

const STEPS = [
  { key: 'restaurant', label: 'Restaurant' }, { key: 'branch', label: 'Branch' },
  { key: 'manager', label: 'Manager' }, { key: 'menu', label: 'Menu' },
  { key: 'theme', label: 'Theme' }, { key: 'finish', label: 'Finish' },
];
const TYPES = [
  { value: 'restaurant', label: 'Restaurant', hint: 'Dine-in and takeaway' },
  { value: 'cafe', label: 'Café', hint: 'Coffee, tea, snacks & bakes' },
  { value: 'bakery', label: 'Bakery', hint: 'Breads, cakes & pastries' },
  { value: 'cloud_kitchen', label: 'Cloud kitchen', hint: 'Takeaway only' },
];
const CUISINES = ['North Indian', 'South Indian', 'Chinese', 'Italian', 'Multi-cuisine', 'Mughlai', 'Bihari / Regional', 'Street food', 'Fast food', 'Continental', 'Other'];
const THEMES = [
  { value: 'north_indian', label: 'North Indian', color: '#f0a43a', note: 'Warm saffron & spice' },
  { value: 'south_indian', label: 'South Indian', color: '#2fb8a7', note: 'Banana-leaf teal' },
  { value: 'chinese', label: 'Chinese', color: '#ef4f5a', note: 'Lantern red' },
  { value: 'italian', label: 'Italian', color: '#9acd4f', note: 'Fresh basil green' },
  { value: 'multi_cuisine', label: 'Multi-cuisine', color: '#8ab4ff', note: 'Balanced sky blue' },
  { value: 'custom', label: 'Custom', color: '#a78bfa', note: 'Set your own color' },
];
const MENU_CHOICES = [
  { value: 'manual_items', label: 'Add menu items manually', hint: 'Start with a few dishes or drinks.' },
  { value: 'categories_and_items', label: 'Create categories and add items', hint: 'Group items into Starters, Mains, Beverages…' },
  { value: 'skipped', label: 'Skip for now', hint: 'Build the full menu later from your dashboard.' },
];
const STEP_TITLES = {
  restaurant: ['Create your restaurant', 'Tell us what you run. Customers and staff will see this identity.'],
  branch: ['Create your first branch', 'Every restaurant needs at least one location. You can add more later.'],
  manager: ['Choose a branch manager', 'Decide who will run day-to-day operations at your first branch.'],
  menu: ['Set up your menu', 'Get a quick start. You can update the menu any time.'],
  theme: ['Choose a restaurant theme', 'Pick the starting accent for your customer-facing restaurant pages.'],
  finish: ['Your restaurant is ready', 'Choose the default plan to finish setting up your workspace.'],
};

function startStep(user) {
  const current = user?.onboarding?.currentStep;
  if (current === 'completed') return 'finish';
  return STEPS.some((item) => item.key === current) ? current : 'restaurant';
}

function nextTheme(cuisine = '') {
  const normalized = cuisine.toLowerCase();
  if (normalized.includes('south indian')) return 'south_indian';
  if (normalized.includes('north indian') || normalized.includes('mughlai') || normalized.includes('bihari')) return 'north_indian';
  if (normalized.includes('chinese')) return 'chinese';
  if (normalized.includes('italian')) return 'italian';
  if (normalized.includes('multi')) return 'multi_cuisine';
  return 'custom';
}

export default function OnboardingScreen() {
  const { user, status, applyUser, logout } = useAuth();
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 620;
  const [step, setStep] = useState(() => startStep(user));
  const [restaurant, setRestaurant] = useState(() => ({ name: user?.restaurant?.name || '', category: user?.restaurant?.category || 'restaurant', cuisine: user?.restaurant?.cuisine || '', country: user?.restaurant?.country || 'India', city: user?.restaurant?.city || '' }));
  const [branch, setBranch] = useState({ name: 'Main Branch', address: '', contactNumber: '' });
  const [manager, setManager] = useState({ managerType: 'owner', name: '', identifier: '' });
  const [menuChoice, setMenuChoice] = useState(user?.onboarding?.menuSetupChoice || '');
  const [categories, setCategories] = useState('');
  const [menuItems, setMenuItems] = useState([{ name: '', price: '' }]);
  const [theme, setTheme] = useState(() => nextTheme(user?.restaurant?.cuisine));
  const [customColor, setCustomColor] = useState('#a78bfa');
  const [planName, setPlanName] = useState('Free Trial');
  const [trialDays, setTrialDays] = useState(365);
  const [loadingState, setLoadingState] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [startedInApp, setStartedInApp] = useState(false);

  const stepIndex = STEPS.findIndex((item) => item.key === step);
  const stepTitle = STEP_TITLES[step] || STEP_TITLES.restaurant;
  const selectedTheme = useMemo(() => THEMES.find((item) => item.value === theme) || THEMES[5], [theme]);
  const themeColor = theme === 'custom' ? customColor : selectedTheme.color;
  const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.background }, scroll: { flexGrow: 1, paddingHorizontal: compact ? 18 : 30, paddingTop: compact ? 16 : 26, paddingBottom: 36 }, column: { width: '100%', maxWidth: 920, alignSelf: 'center' }, top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }, brand: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brandMark: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }, brandLetter: { color: colors.accent, fontSize: 20, fontWeight: '800' }, brandText: { color: colors.text, fontSize: 14, fontWeight: '700' }, exitButton: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 11, backgroundColor: colors.surfaceMuted }, exitText: { color: colors.textMuted, fontWeight: '700', fontSize: 12 }, progress: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 18 }, progressItem: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted }, progressActive: { backgroundColor: colors.accentSoft }, progressText: { color: colors.textMuted, fontSize: 10, fontWeight: '700' }, progressActiveText: { color: colors.accent }, card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 22, padding: compact ? 18 : 26 }, stepLabel: { color: colors.accent, fontSize: 10, letterSpacing: 1, fontWeight: '800', marginBottom: 8 }, title: { color: colors.text, fontSize: compact ? 23 : 27, fontWeight: '800', letterSpacing: -0.4 }, subtitle: { color: colors.textMuted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 19 }, section: { gap: 15 }, label: { color: colors.text, fontSize: 12, fontWeight: '700', marginBottom: 8 }, options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, businessGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, businessCard: { width: compact ? '48%' : '48.5%', minHeight: 84, borderWidth: 1, borderRadius: 14, padding: 12, backgroundColor: colors.surfaceMuted }, businessSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft }, businessName: { color: colors.text, fontSize: 12, fontWeight: '700' }, businessHint: { color: colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 4 }, choices: { gap: 9 }, choice: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 13, backgroundColor: colors.surfaceMuted }, choiceSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft }, choiceTitle: { color: colors.text, fontSize: 12, fontWeight: '700' }, choiceHint: { color: colors.textMuted, fontSize: 11, lineHeight: 16, marginTop: 4 }, footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 22 }, back: { minWidth: 90 }, primary: { flex: 1 }, finishSummary: { padding: 14, backgroundColor: colors.surfaceMuted, borderRadius: 14, gap: 7 }, summaryTitle: { color: colors.text, fontWeight: '700', fontSize: 13 }, summaryText: { color: colors.textMuted, fontSize: 11 } });

  useEffect(() => {
    let active = true;
    onboardingApi.getState().then((data) => {
      if (!active) return;
      const saved = data?.branch;
      if (saved) setBranch({ name: saved.name || 'Main Branch', address: typeof saved.address === 'string' ? saved.address : saved.address?.fullAddress || '', contactNumber: saved.contactNumber || '' });
      if (data?.manager) setManager({ managerType: 'assigned', name: data.manager.name || '', identifier: data.manager.identifier?.value || data.manager.email || data.manager.phone || '' });
      setLoadingState(false);
    }).catch((err) => {
      if (active) { setError(err?.message || 'Could not load saved onboarding details.'); setLoadingState(false); }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (step !== 'finish') return undefined;
    let active = true;
    onboardingApi.getPlans().then((data) => {
      if (!active) return;
      if (data?.defaultSubscription?.planName) setPlanName(data.defaultSubscription.planName);
      if (data?.defaultSubscription?.trialDays) setTrialDays(data.defaultSubscription.trialDays);
    }).catch(() => {});
    return () => { active = false; };
  }, [step]);

  const signOut = async () => { await logout(); router.replace('/(auth)/login'); };

  if (status === 'loading') return <View style={[styles.root, { justifyContent: 'center' }]}><Spinner size="large" label="Loading your setup…" /></View>;
  if (status !== 'authenticated') return <Redirect href="/(auth)/login" />;
  if (!needsOnboarding(user)) return <Redirect href="/" />;
  // After sign-up, let the owner choose: finish setup in the app or in the web admin.
  if (!startedInApp) return <OnboardingChoice onContinueInApp={() => setStartedInApp(true)} onSignOut={signOut} />;
  if (loadingState) return <View style={[styles.root, { justifyContent: 'center' }]}><Spinner size="large" label="Loading your setup…" /></View>;

  const update = (setter, key, value) => setter((previous) => ({ ...previous, [key]: value }));
  const saveStep = async () => {
    setError('');
    let operation;
    if (step === 'restaurant') {
      const next = { ...restaurant, name: restaurant.name.trim(), cuisine: (restaurant.cuisine === 'Other' ? restaurant.otherCuisine : restaurant.cuisine).trim(), country: restaurant.country.trim(), city: restaurant.city.trim() };
      if (!next.name || !next.cuisine || !next.country || !next.city) return setError('Complete each restaurant detail before continuing.');
      operation = async () => {
        const result = await onboardingApi.saveRestaurant(next);
        setRestaurant(next);
        return result;
      };
    } else if (step === 'branch') {
      const next = { ...branch, name: branch.name.trim(), address: branch.address.trim(), contactNumber: branch.contactNumber.trim().replace(/[\s\-().]/g, '') };
      if (!next.name || !next.address || !/^\+?\d{7,15}$/.test(next.contactNumber)) return setError('Add the branch name, address, and a valid contact number.');
      const payload = { name: next.name, address: { fullAddress: next.address, city: restaurant.city, country: restaurant.country }, contactNumber: next.contactNumber };
      operation = async () => { const result = await onboardingApi.saveBranch(payload); setBranch(next); return result; };
    } else if (step === 'manager') {
      if (manager.managerType === 'assigned') {
        const cleaned = manager.identifier.trim();
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned);
        const phone = cleaned.replace(/[\s\-().]/g, '');
        const identifier = isEmail ? { type: 'email', value: cleaned.toLowerCase() } : /^\+?\d{7,15}$/.test(phone) ? { type: 'phone', value: phone } : null;
        if (!manager.name.trim() || !identifier) return setError('Enter the manager’s name and a valid email or mobile number.');
        operation = () => onboardingApi.saveManager({ managerType: 'assigned', manager: { name: manager.name.trim(), identifier } });
      } else operation = () => onboardingApi.saveManager({ managerType: 'owner' });
    } else if (step === 'menu') {
      if (!menuChoice) return setError('Choose a menu setup option or skip for now.');
      const itemRows = menuItems.filter((item) => item.name.trim() || item.price.trim());
      if (menuChoice !== 'skipped' && itemRows.some((item) => !item.name.trim() || !Number.isFinite(Number(item.price)) || Number(item.price) < 0)) return setError('Each menu item needs a name and a valid price.');
      const categoryList = menuChoice === 'categories_and_items' ? categories.split(',').map((value) => value.trim()).filter(Boolean) : [];
      const items = menuChoice === 'skipped' ? [] : itemRows.map((item) => ({ name: item.name.trim(), price: Number(item.price), category: menuChoice === 'categories_and_items' ? (categoryList[0] || null) : null }));
      operation = () => onboardingApi.saveMenu({ choice: menuChoice, categories: categoryList, items });
    } else if (step === 'theme') {
      if (!/^#[0-9a-fA-F]{6}$/.test(themeColor)) return setError('Enter a valid six-digit hex color.');
      operation = () => onboardingApi.saveTheme({ cuisineTheme: theme, primaryColor: themeColor });
    } else if (step === 'finish') {
      operation = async () => { const result = await onboardingApi.complete(); applyUser(result.user); router.replace('/'); return result; };
    }

    setLoading(true);
    try {
      const result = await operation();
      if (result?.user) applyUser(result.user);
      if (step !== 'finish') setStep(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)].key);
    } catch (err) { setError(err?.message || 'Could not save this step. Your entries are still here; try again.'); }
    finally { setLoading(false); }
  };

  const renderStep = () => {
    if (step === 'restaurant') return <View style={styles.section}>
      <View><Text style={styles.label}>What type of place is it?</Text><View style={styles.businessGrid}>{TYPES.map((type) => <Pressable key={type.value} accessibilityRole="radio" accessibilityState={{ checked: restaurant.category === type.value }} onPress={() => update(setRestaurant, 'category', type.value)} style={[styles.businessCard, restaurant.category === type.value && styles.businessSelected]}><Text style={styles.businessName}>{type.label}</Text><Text style={styles.businessHint}>{type.hint}</Text></Pressable>)}</View></View>
      <FormField label="Restaurant name" value={restaurant.name} onChangeText={(value) => update(setRestaurant, 'name', value)} placeholder="e.g. Bihari Dhaba" autoCapitalize="words" />
      <View><Text style={styles.label}>Cuisine / category</Text><View style={styles.options}>{CUISINES.map((value) => <ChoiceChip key={value} label={value} selected={restaurant.cuisine === value} onPress={() => update(setRestaurant, 'cuisine', value)} />)}</View></View>
      {restaurant.cuisine === 'Other' && <FormField label="Describe your cuisine" value={restaurant.otherCuisine || ''} onChangeText={(value) => update(setRestaurant, 'otherCuisine', value)} placeholder="e.g. Litti chokha & Bihari thali" autoCapitalize="words" />}
      <FormField label="Country" value={restaurant.country} onChangeText={(value) => update(setRestaurant, 'country', value)} placeholder="India" autoCapitalize="words" />
      <FormField label="City" value={restaurant.city} onChangeText={(value) => update(setRestaurant, 'city', value)} placeholder="Patna" autoCapitalize="words" />
    </View>;
    if (step === 'branch') return <View style={styles.section}><FormField label="Branch name" value={branch.name} onChangeText={(value) => update(setBranch, 'name', value)} placeholder="Main Branch" autoCapitalize="words" /><FormField label="Address" value={branch.address} onChangeText={(value) => update(setBranch, 'address', value)} placeholder={`Street, area, landmark${restaurant.city ? `, ${restaurant.city}` : ''}`} multiline autoCapitalize="words" /><FormField label="Contact number" value={branch.contactNumber} onChangeText={(value) => update(setBranch, 'contactNumber', value)} placeholder="+91 98765 43210" keyboardType="phone-pad" /></View>;
    if (step === 'manager') return <View style={styles.section}><View style={styles.choices}>{[{ value: 'owner', label: 'I will manage this branch', hint: 'You’ll be set as branch manager. No extra account is needed.' }, { value: 'assigned', label: 'Someone else will manage it', hint: 'Invite a manager by email or mobile number.' }].map((option) => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: manager.managerType === option.value }} onPress={() => update(setManager, 'managerType', option.value)} style={[styles.choice, manager.managerType === option.value && styles.choiceSelected]}><Text style={styles.choiceTitle}>{option.label}</Text><Text style={styles.choiceHint}>{option.hint}</Text></Pressable>)}</View>{manager.managerType === 'assigned' && <><FormField label="Manager’s name" value={manager.name} onChangeText={(value) => update(setManager, 'name', value)} placeholder="Full name" autoCapitalize="words" /><FormField label="Email or mobile number" value={manager.identifier} onChangeText={(value) => update(setManager, 'identifier', value)} placeholder="manager@email.com or +91 98765 43210" /></>}</View>;
    if (step === 'menu') return <View style={styles.section}><View style={styles.choices}>{MENU_CHOICES.map((choice) => <Pressable key={choice.value} accessibilityRole="radio" accessibilityState={{ checked: menuChoice === choice.value }} onPress={() => setMenuChoice(choice.value)} style={[styles.choice, menuChoice === choice.value && styles.choiceSelected]}><Text style={styles.choiceTitle}>{choice.label}</Text><Text style={styles.choiceHint}>{choice.hint}</Text></Pressable>)}</View>{menuChoice === 'categories_and_items' && <FormField label="Menu categories" value={categories} onChangeText={setCategories} placeholder="Starters, Mains, Beverages" />}{menuChoice && menuChoice !== 'skipped' && <View style={{ gap: 12 }}><Text style={styles.label}>Starter items (optional)</Text>{menuItems.map((item, index) => <View key={`item-${index}`} style={{ gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceMuted }}><FormField label={`Item ${index + 1}`} value={item.name} onChangeText={(value) => setMenuItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, name: value } : row))} placeholder="Dish or drink" autoCapitalize="words" /><FormField label="Price" value={item.price} onChangeText={(value) => setMenuItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, price: value.replace(/[^\d.]/g, '') } : row))} placeholder="0.00" keyboardType="decimal-pad" /></View>)}{menuItems.length < 20 && <AppButton title="Add another item" variant="secondary" onPress={() => setMenuItems((rows) => [...rows, { name: '', price: '' }])} />}</View>}</View>;
    if (step === 'theme') return <View style={styles.section}><View style={styles.options}>{THEMES.map((preset) => <Pressable key={preset.value} accessibilityRole="radio" accessibilityState={{ checked: theme === preset.value }} onPress={() => setTheme(preset.value)} style={[styles.choice, { width: compact ? '100%' : '48%', borderColor: theme === preset.value ? colors.accent : colors.border }, theme === preset.value && styles.choiceSelected]}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}><View style={{ width: 17, height: 17, borderRadius: 9, backgroundColor: preset.color }} /><Text style={styles.choiceTitle}>{preset.label}</Text></View><Text style={styles.choiceHint}>{preset.note}</Text></Pressable>)}</View>{theme === 'custom' && <FormField label="Brand color (hex)" value={customColor} onChangeText={setCustomColor} placeholder="#a78bfa" autoCapitalize="none" />}</View>;
    return <View style={styles.section}><View style={styles.finishSummary}><Text style={styles.summaryTitle}>{restaurant.name || 'Your restaurant'}</Text><Text style={styles.summaryText}>{restaurant.category.replace('_', ' ')} · {restaurant.cuisine || 'Cuisine not set'}</Text><Text style={styles.summaryText}>{branch.name || 'Main Branch'} · {restaurant.city || 'City'}</Text></View><Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 19 }}>Continue with the {planName} and start your {trialDays}-day free trial. You can manage billing from the web admin later.</Text></View>;
  };

  return <KeyboardAvoidingView behavior="padding" style={styles.root}><StatusBar style={isDark ? 'light' : 'dark'} animated /><ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled"><View style={styles.column}>
    <View style={styles.top}><View style={styles.brand}><View style={styles.brandMark}><Text style={styles.brandLetter}>R</Text></View><Text style={styles.brandText}>Restaurant · Admin</Text></View><Pressable onPress={signOut} style={styles.exitButton}><Text style={styles.exitText}>Save & exit</Text></Pressable></View>
    <View style={styles.progress}>{STEPS.map((item, index) => <View key={item.key} style={[styles.progressItem, item.key === step && styles.progressActive]}><Text style={[styles.progressText, item.key === step && styles.progressActiveText]}>{index + 1}</Text><Text style={[styles.progressText, item.key === step && styles.progressActiveText]}>{item.label}</Text></View>)}</View>
    <View style={styles.card}><Text style={styles.stepLabel}>STEP {stepIndex + 1} OF {STEPS.length} · {STEPS[stepIndex]?.label.toUpperCase()}</Text><Text style={styles.title}>{stepTitle[0]}</Text><Text style={styles.subtitle}>{stepTitle[1]}</Text><FormMessage>{error}</FormMessage>{renderStep()}<View style={styles.footer}>{stepIndex > 0 ? <AppButton title="Back" variant="secondary" onPress={() => { setError(''); setStep(STEPS[stepIndex - 1].key); }} style={styles.back} /> : <View style={styles.back} />}<AppButton title={step === 'finish' ? 'Start free trial' : 'Continue'} onPress={saveStep} loading={loading} style={styles.primary} /></View></View>
  </View></ScrollView></KeyboardAvoidingView>;
}
