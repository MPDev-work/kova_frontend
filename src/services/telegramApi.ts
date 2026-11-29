import { apiRequest } from './api';

export interface TelegramWebhookSyncResult {
  ok: boolean;
  webhook_url: string;
  bot: { username?: string; first_name?: string } | null;
}

export const telegramApi = {
  syncWebhook: (webhookUrl?: string) =>
    apiRequest<TelegramWebhookSyncResult>('/admin/telegram/sync-webhook', {
      method: 'POST',
      body: JSON.stringify(webhookUrl ? { webhook_url: webhookUrl } : {}),
    }).then((r) => r.data),
};
