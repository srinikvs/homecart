// Push notification planning behind a provider interface. The real Expo provider sends
// over HTTPS; tests use FakePushProvider. Preferences are always respected.

export type NotificationEvent = 'item_added' | 'item_purchased' | 'reminder_run';

export type NotificationPrefs = {
  enabled: boolean;
  item_added: boolean;
  item_purchased: boolean;
  reminder_run: boolean;
};

export const DEFAULT_PREFS: NotificationPrefs = {
  enabled: true,
  item_added: true,
  item_purchased: true,
  reminder_run: true,
};

export type Recipient = { userId: string; tokens: readonly string[]; prefs: NotificationPrefs | null };

export type PushMessage = { to: string; title: string; body: string; data: Record<string, string> };

export interface PushProvider {
  send(messages: readonly PushMessage[]): Promise<{ sent: number }>;
}

export function wantsEvent(prefs: NotificationPrefs | null, event: NotificationEvent): boolean {
  const p = prefs ?? DEFAULT_PREFS;
  return p.enabled && p[event];
}

export function composeMessage(event: NotificationEvent, actorName: string, itemName: string, listName: string) {
  switch (event) {
    case 'item_added':
      return { title: listName, body: `${actorName} added ${itemName}` };
    case 'item_purchased':
      return { title: listName, body: `${actorName} marked ${itemName} as purchased` };
    case 'reminder_run':
      return { title: listName, body: `Reminder: ${itemName} was added to the list` };
  }
}

/** Messages for recipients who opted in. The actor is never notified about their own action. */
export function planPush(
  event: NotificationEvent,
  recipients: readonly Recipient[],
  ctx: { actorId: string | null; actorName: string; itemName: string; listName: string; listId: string },
): PushMessage[] {
  const { title, body } = composeMessage(event, ctx.actorName, ctx.itemName, ctx.listName);
  return recipients
    .filter((r) => r.userId !== ctx.actorId && wantsEvent(r.prefs, event))
    .flatMap((r) => r.tokens.map((to) => ({ to, title, body, data: { event, listId: ctx.listId } })));
}

export async function dispatchPush(provider: PushProvider, messages: readonly PushMessage[]): Promise<number> {
  if (messages.length === 0) return 0;
  const { sent } = await provider.send(messages);
  return sent;
}

export class FakePushProvider implements PushProvider {
  readonly sentMessages: PushMessage[] = [];
  async send(messages: readonly PushMessage[]) {
    this.sentMessages.push(...messages);
    return { sent: messages.length };
  }
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_BATCH_SIZE = 100;

/** Real delivery through the Expo push service. Needs an EAS build to receive on device. */
export class ExpoPushProvider implements PushProvider {
  private readonly fetchImpl: typeof fetch;
  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }
  async send(messages: readonly PushMessage[]) {
    let sent = 0;
    for (let i = 0; i < messages.length; i += EXPO_BATCH_SIZE) {
      const batch = messages.slice(i, i + EXPO_BATCH_SIZE);
      const res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
      if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);
      sent += batch.length;
    }
    return { sent };
  }
}
