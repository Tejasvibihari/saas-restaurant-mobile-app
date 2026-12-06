import { WebOnlyScreen } from '../../components/web-only-screen';

export default function BranchSettingsRoute() {
  return (
    <WebOnlyScreen
      title="Branch Settings"
      eyebrow="MANAGE"
      description="Customize customer QR menu theme and splash screen per branch."
      webPath="/branch-settings"
    />
  );
}
