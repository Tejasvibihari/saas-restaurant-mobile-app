import { WebOnlyScreen } from '../../components/web-only-screen';

export default function ReportsRoute() {
  return (
    <WebOnlyScreen
      title="Reports"
      eyebrow="MANAGE"
      description="Daily sales, popular items, and revenue summaries."
      webPath="/reports"
    />
  );
}
