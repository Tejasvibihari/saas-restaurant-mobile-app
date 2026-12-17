import { Text, View } from 'react-native';
import { Field, Input, Notice, SectionTitle, SelectField } from '../../components/ui/controls';
import { ChangedDot, ColorField, ImageField, Segmented, ToggleRow } from '../../components/ui/form-fields';
import { useTheme } from '../../theme/ThemeProvider';

const options = (pairs) => Object.entries(pairs).map(([value, label]) => ({ value, label }));

const THEMES = options({ light: 'Light', dark: 'Dark', system: 'System' });
const CUISINE_THEMES = options({ north_indian: 'North Indian', south_indian: 'South Indian', chinese: 'Chinese', italian: 'Italian', multi_cuisine: 'Multi-cuisine', custom: 'Custom' });
const WAVE_MODES = options({ random: 'Random', solid: 'Solid', gradient: 'Gradient' });
const COLOR_PRESETS = ['#165823', '#8ab4ff', '#39d98a', '#f5b942', '#ff5d65', '#a78bfa', '#f472b6'];
const CURRENCIES = options({ INR: 'INR (₹)', USD: 'USD ($)', EUR: 'EUR (€)', GBP: 'GBP (£)', AED: 'AED' });
const DATE_FORMATS = options({ 'DD/MM/YYYY': 'DD/MM/YYYY', 'MM/DD/YYYY': 'MM/DD/YYYY', 'YYYY-MM-DD': 'YYYY-MM-DD' });
const LANGUAGES = options({ en: 'English', hi: 'Hindi' });
const TIME_FORMATS = options({ '12h': '12-hour', '24h': '24-hour' });
const RECEIPT_NAMES = options({ both: 'Both', restaurant: 'Restaurant', branch: 'Branch' });

/* Fields bound to one settings path. `form` is { values, errors, changed, set }. */

function BoundField({ form, path, label, hint, children }) {
  const { colors } = useTheme();
  const error = form.errors[path];
  return (
    <Field label={label} hint={error ? undefined : hint} right={form.changed.has(path) ? <ChangedDot /> : null}>
      {children}
      {error ? <Text style={{ color: colors.danger, fontSize: 11, fontWeight: '600' }}>{error}</Text> : null}
    </Field>
  );
}

function TextRow({ form, path, label, hint, ...input }) {
  return (
    <BoundField form={form} path={path} label={label} hint={hint}>
      <Input accessibilityLabel={label} value={form.values[path]} onChangeText={(v) => form.set(path, v)} {...input} />
    </BoundField>
  );
}

function NumberRow({ form, path, label, hint }) {
  return (
    <BoundField form={form} path={path} label={label} hint={hint}>
      <Input accessibilityLabel={label} value={form.values[path]} onChangeText={(v) => form.set(path, v.replace(/[^\d.]/g, ''))} keyboardType="decimal-pad" invalid={Boolean(form.errors[path])} />
    </BoundField>
  );
}

function SwitchRow({ form, path, ...props }) {
  return <ToggleRow value={form.values[path]} onChange={(v) => form.set(path, v)} changed={form.changed.has(path)} {...props} />;
}

function SegmentRow({ form, path, label, hint, options: list }) {
  return (
    <BoundField form={form} path={path} label={label} hint={hint}>
      <Segmented value={form.values[path]} onChange={(v) => form.set(path, v)} options={list} />
    </BoundField>
  );
}

function PickRow({ form, path, label, options: list }) {
  return (
    <BoundField form={form} path={path} label={label}>
      <SelectField title={label} value={form.values[path]} onChange={(v) => form.set(path, v)} options={list} placeholder={String(form.values[path] || 'Select')} />
    </BoundField>
  );
}

function ColorRow({ form, path, ...props }) {
  return <ColorField value={form.values[path]} onChange={(v) => form.set(path, v)} changed={form.changed.has(path)} {...props} />;
}

function LogoRow({ form, path, ...props }) {
  return <ImageField value={form.values[path]} onChange={(v) => form.set(path, v)} changed={form.changed.has(path)} {...props} />;
}

function Group({ title, children }) {
  return (
    <View style={{ gap: 12 }}>
      {title ? <SectionTitle>{title}</SectionTitle> : null}
      {children}
    </View>
  );
}

/* ---- Sections ----------------------------------------------------------- */

function General({ form }) {
  return (
    <>
      <Group title="Restaurant identity">
        <TextRow form={form} path="restaurant.name" label="Restaurant name" placeholder="e.g. Bihari Dhaba" maxLength={120} />
        <TextRow form={form} path="restaurant.cuisine" label="Cuisine" placeholder="e.g. North Indian" maxLength={80} />
        <TextRow form={form} path="restaurant.city" label="City" placeholder="e.g. Patna" maxLength={80} />
        <TextRow form={form} path="restaurant.country" label="Country" placeholder="e.g. India" maxLength={80} />
      </Group>
      <Group title="Region & formats">
        <TextRow form={form} path="general.defaultTimezone" label="Default timezone" hint="For example Asia/Kolkata or UTC." autoCapitalize="none" autoCorrect={false} />
        <PickRow form={form} path="general.defaultCurrency" label="Default currency" options={CURRENCIES} />
        <SegmentRow form={form} path="general.defaultLanguage" label="Language" options={LANGUAGES} />
        <PickRow form={form} path="general.dateFormat" label="Date format" options={DATE_FORMATS} />
        <SegmentRow form={form} path="general.timeFormat" label="Time format" options={TIME_FORMATS} />
      </Group>
    </>
  );
}

function Billing({ form }) {
  return (
    <Group>
      <TextRow form={form} path="billing.businessTaxId" label="Business tax ID" placeholder="e.g. 22AAAAA0000A1Z5" hint="GSTIN, VAT, or local tax number printed on receipts." autoCapitalize="characters" autoCorrect={false} />
      <TextRow form={form} path="billing.invoicePrefix" label="Invoice prefix" placeholder="INV" autoCapitalize="characters" autoCorrect={false} />
      <SegmentRow form={form} path="billing.receiptNameDisplay" label="Name on thermal receipt" options={RECEIPT_NAMES} hint="Printed at the top of every bill." />
      <TextRow form={form} path="billing.receiptFooter" label="Receipt footer note" placeholder="Thank you for dining with us!" multiline />
    </Group>
  );
}

function Operations({ form }) {
  return (
    <Group>
      <NumberRow form={form} path="operations.defaultTaxRate" label="Default tax rate (%)" />
      <NumberRow form={form} path="operations.serviceChargePercent" label="Service charge (%)" />
      <NumberRow form={form} path="operations.deliveryCharge" label="Delivery charge" />
      <NumberRow form={form} path="operations.freeDeliveryThreshold" label="Charge delivery below order" hint="Orders below this subtotal are charged delivery (0 = all delivery orders)." />
      <NumberRow form={form} path="operations.defaultPrepTimeMinutes" label="Default prep time (mins)" />
      <SwitchRow form={form} path="operations.autoAcceptOrders" label="Auto-accept incoming orders" hint="Skip manual confirmation in kitchen queues." />
      <SwitchRow form={form} path="operations.taxInclusivePricing" label="Tax-inclusive menu prices" hint="Menu prices already include tax." />
      <SwitchRow form={form} path="operations.allowTableReservations" label="Allow table reservations" />
    </Group>
  );
}

function Notifications({ form, platformChannels, whatsappTemplate }) {
  const { colors } = useTheme();
  const locked = (key) => platformChannels?.[key] === false;
  return (
    <>
      <Group title="Channels">
        <SwitchRow form={form} path="notifications.pushEnabled" label="Push notifications" locked={locked('pushEnabled')} />
        <SwitchRow form={form} path="notifications.soundEnabled" label="Alert sound" locked={locked('soundEnabled')} />
        <SwitchRow form={form} path="notifications.whatsappEnabled" label="WhatsApp alerts" locked={locked('whatsappEnabled')} />
        <SwitchRow form={form} path="notifications.emailEnabled" label="Email alerts" locked={locked('emailEnabled')} />
      </Group>
      <Group title="Alert me about">
        <SwitchRow form={form} path="notifications.events.newOrder" label="New order received" />
        <SwitchRow form={form} path="notifications.events.orderCancelled" label="Order cancelled" />
        <SwitchRow form={form} path="notifications.events.lowInventory" label="Low inventory" />
        <SwitchRow form={form} path="notifications.events.dailySummary" label="Daily sales summary" />
        <SwitchRow form={form} path="notifications.events.staffAlert" label="Staff updates" />
        <SwitchRow form={form} path="notifications.events.securityAlert" label="Security alerts" />
      </Group>
      <Group title="Customers">
        <SwitchRow form={form} path="notifications.customerAlertsEnabled" label="Send customers order updates" hint="Uses WhatsApp when it is on and the customer gave a number." />
      </Group>
      <Group title="WhatsApp Business API">
        {locked('whatsappEnabled') ? (
          <Notice tone="warning">WhatsApp notifications are currently disabled by the platform Super Admin.</Notice>
        ) : (
          <>
            <TextRow form={form} path="notifications.whatsapp.phoneNumberId" label="Phone Number ID" placeholder="e.g. 123456789012345" keyboardType="number-pad" />
            <TextRow form={form} path="notifications.whatsapp.businessAccountId" label="Business Account ID" placeholder="e.g. 987654321098765" keyboardType="number-pad" />
            <TextRow form={form} path="notifications.whatsapp.accessToken" label="Access token" placeholder="EAAG..." secureTextEntry autoCapitalize="none" autoCorrect={false} />
            <TextRow form={form} path="notifications.whatsapp.recipientPhone" label="Admin alert phone" placeholder="919876543210" hint="Include the country code without +" keyboardType="phone-pad" />
            {whatsappTemplate ? (
              <Text style={{ color: colors.textMuted, fontSize: 11, lineHeight: 16 }}>
                Platform templates: {whatsappTemplate.orderAlertTemplateName}, {whatsappTemplate.customerAlertTemplateName} ({whatsappTemplate.languageCode})
              </Text>
            ) : null}
          </>
        )}
      </Group>
    </>
  );
}

function Appearance({ form }) {
  const waveMode = form.values['appearance.waveMode'];
  const [start = '#8ab4ff', end = '#a78bfa'] = form.values['appearance.waveGradient.colors'];
  const setStops = (stops) => form.set('appearance.waveGradient.colors', stops);
  return (
    <>
      <Group>
        <SegmentRow form={form} path="appearance.theme" label="Color theme" options={THEMES} />
        <ColorRow form={form} path="appearance.primaryColor" label="Primary accent color" hint="Used for buttons, highlights, and active states." presets={COLOR_PRESETS} />
        <PickRow form={form} path="appearance.cuisineTheme" label="Restaurant theme preset" options={CUISINE_THEMES} />
      </Group>
      <Group title="Logos">
        <LogoRow form={form} path="appearance.squareLogoUrl" label="Square logo (1:1)" hint="App icons, sidebar badge, and receipts." />
        <LogoRow form={form} path="appearance.horizontalLogoUrl" label="Horizontal logo (16:9)" hint="Navbar headers, menus, and banners." aspect={[16, 9]} />
        <LogoRow form={form} path="appearance.iconLogoUrl" label="Icon only (1:1)" hint="Compact mark without text." />
        <LogoRow form={form} path="appearance.faviconUrl" label="Browser favicon (1:1)" hint="Small icon shown in browser tabs." />
      </Group>
      <Group title="Web dashboard only">
        <SwitchRow form={form} path="appearance.sidebarCollapsed" label="Collapse sidebar by default" />
        <SwitchRow form={form} path="appearance.compactMode" label="Compact density" hint="Tighter spacing for tables and lists." />
        <SwitchRow form={form} path="appearance.waveEnabled" label="Click wave effect" hint="Ripple animation on buttons and cards." />
        {form.values['appearance.waveEnabled'] ? (
          <>
            <NumberRow form={form} path="appearance.waveOpacity" label="Wave opacity" hint="0.1 (subtle) to 1.0 (vivid)." />
            <SegmentRow form={form} path="appearance.waveMode" label="Wave color mode" options={WAVE_MODES} />
            {waveMode === 'solid' ? <ColorRow form={form} path="appearance.waveColor" label="Wave color" presets={COLOR_PRESETS} /> : null}
            {waveMode === 'gradient' ? (
              <>
                <ColorField label="Gradient start" value={start} onChange={(hex) => setStops([hex, end])} />
                <ColorField label="Gradient end" value={end} onChange={(hex) => setStops([start, hex])} />
                <NumberRow form={form} path="appearance.waveGradient.angle" label="Gradient angle (degrees)" />
              </>
            ) : null}
          </>
        ) : null}
      </Group>
    </>
  );
}

function Security({ form }) {
  return (
    <Group>
      <SwitchRow form={form} path="security.twoFactorEnabled" label="Two-factor authentication" hint="Require an extra verification step at sign-in." />
      <SwitchRow form={form} path="security.loginAlerts" label="New login alerts" hint="Notify you when your account signs in from a new device." />
      <NumberRow form={form} path="security.sessionTimeoutMinutes" label="Idle session timeout (mins)" hint="Automatically sign out after inactivity." />
    </Group>
  );
}

/** `prefixes` are the settings paths a section owns, used for its "changed" badge. */
export const SETTINGS_SECTIONS = [
  { key: 'general', title: 'General & Region', hint: 'Restaurant name, currency, formats', icon: 'globe-outline', prefixes: ['general.', 'restaurant.'], Component: General },
  { key: 'billing', title: 'Billing & Receipts', hint: 'Tax ID, invoice prefix, receipt text', icon: 'receipt-outline', prefixes: ['billing.'], Component: Billing },
  { key: 'operations', title: 'Operations', hint: 'Tax, charges, prep time', icon: 'options-outline', prefixes: ['operations.'], Component: Operations },
  { key: 'notifications', title: 'Notifications & WhatsApp', hint: 'Channels, alerts, credentials', icon: 'notifications-outline', prefixes: ['notifications.'], Component: Notifications },
  { key: 'appearance', title: 'Appearance & Branding', hint: 'Theme, accent color, logos', icon: 'color-palette-outline', prefixes: ['appearance.'], Component: Appearance },
  { key: 'security', title: 'Security', hint: 'Two-factor, login alerts, timeout', icon: 'shield-checkmark-outline', prefixes: ['security.'], Component: Security },
];
