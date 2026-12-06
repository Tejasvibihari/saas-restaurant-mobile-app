import { ManagementScreen } from '../../components/management-screen';

export default function InventoryRoute() {
  return <ManagementScreen title="Inventory" eyebrow="STOCK CONTROL" description="Monitor ingredients and spot items that need attention." metric="6" metricLabel="Items running low" />;
}
