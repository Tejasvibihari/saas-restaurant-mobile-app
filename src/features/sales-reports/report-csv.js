import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Same rows and order as the web admin's "Export CSV". */
function buildReportCsv(report, startDate, endDate) {
  const s = report.summary ?? {};
  const quote = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [
    ['Sales Report', `${startDate} to ${endDate}`],
    [],
    ['Summary'],
    ['Paid Revenue', s.paidRevenue ?? 0],
    ['Total Orders', s.totalOrders ?? 0],
    ['Completed Orders', s.completedOrders ?? 0],
    ['Cancelled Orders', s.cancelledOrders ?? 0],
    ['Average Order Value', s.averageOrderValue ?? 0],
    ['Tax Collected', s.taxCollected ?? 0],
    ['Service Charge Collected', s.serviceChargeCollected ?? 0],
    ['Delivery Charge Collected', s.deliveryChargeCollected ?? 0],
    [],
    ['Daily Sales'],
    ['Date', 'Orders', 'Tax', 'Service Charge', 'Paid Revenue'],
    ...(report.dailySales ?? []).map((d) => [d.date, d.orders, d.tax, d.serviceCharge, d.revenue]),
    [],
    ['Top Dishes'],
    ['Dish Name', 'Type', 'Quantity Sold', 'Revenue'],
    ...(report.topDishes ?? []).map((d) => [quote(d.name), d.foodType, d.quantity, d.revenue]),
  ];
  return rows.map((row) => row.join(',')).join('\n');
}

/** Opens the share sheet with the CSV (or downloads it when running on web). */
export async function shareReportCsv(report, startDate, endDate) {
  const csv = buildReportCsv(report, startDate, endDate);
  const name = `sales-report-${startDate}-to-${endDate}.csv`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing isn't available on this device.");
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Sales report', UTI: 'public.comma-separated-values-text' });
}
