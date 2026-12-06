import { Notification } from 'electron';

export interface NotifyOptions {
  title: string;
  body: string;
  /** Called when the notification (or its action button, where supported) is clicked. */
  onClick?: () => void;
  actionLabel?: string;
}

/** Shared native notification helper used by the `notify` bridge and the main process. */
export function notify({ title, body, onClick, actionLabel }: NotifyOptions): void {
  if (!Notification.isSupported()) return;
  const notification = new Notification({
    title: title.slice(0, 120),
    body: body.slice(0, 400),
    ...(onClick && actionLabel ? { actions: [{ type: 'button' as const, text: actionLabel }] } : {}),
  });
  if (onClick) {
    notification.on('click', onClick);
    notification.on('action', onClick);
  }
  notification.show();
}
