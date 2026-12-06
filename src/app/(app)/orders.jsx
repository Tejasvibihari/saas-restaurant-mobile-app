import { ManagementScreen } from '../../components/management-screen';

export default function OrdersRoute() {
  return <ManagementScreen title="Orders" eyebrow="SERVICE" description="Track incoming, in-progress, and completed orders from one place." metric="24" metricLabel="Orders today" />;
}
