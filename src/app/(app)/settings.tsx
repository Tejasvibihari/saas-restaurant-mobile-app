import { ManagementScreen } from '@/components/management-screen';

export default function SettingsRoute() {
  return <ManagementScreen title="Settings" eyebrow="WORKSPACE" description="Configure restaurant details, preferences, and integrations." metric="Open" metricLabel="Restaurant settings" />;
}
