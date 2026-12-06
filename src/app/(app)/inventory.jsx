import { WebOnlyScreen } from '../../components/web-only-screen';

export default function InventoryRoute() {
  return (
    <WebOnlyScreen
      title="Inventory"
      eyebrow="STOCK CONTROL"
      description="Manage ingredients, stock levels, suppliers, and low-stock alerts."
      webPath="/inventory"
    />
  );
}
