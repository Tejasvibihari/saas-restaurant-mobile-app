import { AppModal, DialogButton } from './AppModal';

export function AlertModal({ visible, onClose, title = 'Notice', message, actionLabel = 'Got it' }) {
  return <AppModal visible={visible} onClose={onClose} title={title} description={message} actions={<DialogButton title={actionLabel} onPress={onClose} />} />;
}

export function ConfirmationModal({ visible, onCancel, onConfirm, title = 'Are you sure?', message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', destructive = false }) {
  return <AppModal visible={visible} onClose={onCancel} title={title} description={message} dismissOnBackdrop={false} actions={<><DialogButton title={cancelLabel} variant="secondary" onPress={onCancel} /><DialogButton title={confirmLabel} variant={destructive ? 'destructive' : 'primary'} onPress={onConfirm} /></>} />;
}
