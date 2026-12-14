import { Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const CUSTOMER_BASE = (
  process.env.EXPO_PUBLIC_CUSTOMER_URL ||
  process.env.EXPO_CUSTOMER_URL ||
  'https://customer.billsettle.tech'
).replace(/\/$/, '');

/** Same customer link the web admin encodes in its QR codes. */
export function buildTableMenuUrl(table) {
  const params = new URLSearchParams({
    branch: String(table.branchId ?? ''),
    type: table.orderType,
    table: String(table.tableNumber ?? ''),
    token: table.qrToken,
  });
  return `${CUSTOMER_BASE}/menu?${params.toString()}`;
}

export function buildQrImageUrl(data, size = 300) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=12&data=${encodeURIComponent(data)}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** One printable card per table, same layout as the web's PNG QR card. */
function cardHtml(table, branchName, restaurantName) {
  const isTakeaway = table.orderType === 'takeaway';
  return `
  <section class="card">
    <div class="bar"></div>
    <h1>${escapeHtml(restaurantName || 'Restaurant Menu')}</h1>
    <p class="branch">${escapeHtml(branchName || 'Main Branch')}</p>
    <span class="pill ${isTakeaway ? 'take' : ''}">${isTakeaway ? 'TAKEAWAY' : 'DINE-IN'}</span>
    <img src="${buildQrImageUrl(buildTableMenuUrl(table), 600)}" />
    <h2>${isTakeaway ? 'TAKEAWAY' : `TABLE ${escapeHtml(table.tableNumber)}`}</h2>
    ${!isTakeaway && table.area ? `<p class="area">${escapeHtml(table.area)}</p>` : ''}
    <p class="cta">Scan to view menu &amp; order</p>
  </section>`;
}

export function buildQrSheetHtml(tables, branchName, restaurantName) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
  <style>
    @page { margin: 12mm; }
    body { font-family: -apple-system, Roboto, 'Segoe UI', sans-serif; margin: 0; color: #1d1d1f; }
    .card { page-break-after: always; break-after: page; text-align: center; padding: 0 0 24px; border: 1px solid #e5e5e7; border-radius: 16px; overflow: hidden; max-width: 440px; margin: 0 auto; }
    .card:last-child { page-break-after: auto; break-after: auto; }
    .bar { height: 14px; background: #165823; }
    h1 { font-size: 26px; margin: 26px 16px 4px; }
    .branch { color: #6b6b70; font-size: 16px; margin: 0 0 12px; }
    .pill { display: inline-block; background: #f2f4f7; font-weight: 700; font-size: 13px; padding: 6px 22px; letter-spacing: 1px; }
    .pill.take { background: #eef6ee; color: #165823; }
    img { display: block; width: 300px; height: 300px; margin: 16px auto 8px; }
    h2 { font-size: 34px; margin: 6px 0 0; }
    .area { color: #6b6b70; font-size: 16px; margin: 4px 0 0; }
    .cta { color: #165823; font-weight: 600; font-size: 16px; margin: 16px 0 0; }
  </style></head><body>
  ${tables.map((t) => cardHtml(t, branchName, restaurantName)).join('\n')}
  </body></html>`;
}

/**
 * Builds a printable PDF of QR cards and opens the share sheet so it can be
 * saved to Files/Drive, sent on WhatsApp, or printed.
 */
export async function shareQrCardsPdf(tables, branchName, restaurantName, title = 'QR codes') {
  if (!Array.isArray(tables) || tables.length === 0) return;
  const { uri } = await Print.printToFileAsync({ html: buildQrSheetHtml(tables, branchName, restaurantName) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: title, UTI: 'com.adobe.pdf' });
  } else {
    await Print.printAsync({ uri });
  }
}

/** Sends QR cards straight to a printer (system print dialog). */
export async function printQrCards(tables, branchName, restaurantName) {
  if (!Array.isArray(tables) || tables.length === 0) return;
  await Print.printAsync({ html: buildQrSheetHtml(tables, branchName, restaurantName) });
}

/** Share the customer menu link as text (web: "Copy link"). */
export async function shareMenuLink(table, branchName) {
  const url = buildTableMenuUrl(table);
  const label = table.orderType === 'takeaway' ? 'Takeaway menu' : `Table ${table.tableNumber} menu`;
  await Share.share({ message: `${label}${branchName ? ` · ${branchName}` : ''}: ${url}`, url });
}
