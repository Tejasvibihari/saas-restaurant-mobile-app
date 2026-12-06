import { ManagementScreen } from '../../components/management-screen';

export default function TableRoute() {
  return (
    <ManagementScreen
      title="Table"
      eyebrow="FLOOR"
      description="Monitor dining tables, seating availability, and active guest sessions."
      metric="16"
      metricLabel="Active tables"
    />
  );
}
