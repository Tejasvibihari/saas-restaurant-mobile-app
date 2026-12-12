import { Platform } from 'react-native';
import { ForceUpdateScreen } from './force-update-screen';
import { OptionalUpdateModal } from './optional-update-modal';
import { useAppUpdate } from './use-app-update';

function NativeUpdateGate({ children }) {
  const { update, mode, dismiss, recheck } = useAppUpdate();
  if (mode === 'force') return <ForceUpdateScreen update={update} onResume={recheck} />;
  return (
    <>
      {children}
      {mode === 'optional' && <OptionalUpdateModal update={update} onLater={dismiss} />}
    </>
  );
}

/** Sits above auth and navigation so the check also runs on the login screen. */
export function AppUpdateGate({ children }) {
  if (Platform.OS === 'web') return children;
  return <NativeUpdateGate>{children}</NativeUpdateGate>;
}
