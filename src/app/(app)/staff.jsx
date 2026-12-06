import { WebOnlyScreen } from '../../components/web-only-screen';

export default function StaffRoute() {
  return (
    <WebOnlyScreen
      title="Branches & Staff"
      eyebrow="MANAGE"
      description="Manage branches, 1-to-1 managers, team roles, and permissions."
      webPath="/staff"
    />
  );
}
