import type { Env } from '../../config/env.js';

/** Pluggable outbound SMS transport. The default is a no-op: the PHP app only ever logged to sent_sms. */
export interface SmsGateway {
  readonly enabled: boolean;
  send(to: string, message: string): Promise<void>;
}

export const disabledGateway: SmsGateway = {
  enabled: false,
  async send() {
    /* logging only */
  },
};

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number }>;

/**
 * Generic HTTP gateway: POST { authKey, sender, to, message } as JSON to SMS_GATEWAY_URL.
 * Provider specific payloads belong in a different adapter implementing SmsGateway.
 * Enabled only when SMS_ENABLED=true AND SMS_GATEWAY_URL is set.
 */
export function createSmsGateway(env: Pick<Env, 'SMS_ENABLED' | 'SMS_GATEWAY_URL' | 'SMS_AUTH_KEY' | 'SMS_SENDER_ID'>, fetchImpl?: FetchLike): SmsGateway {
  const url = env.SMS_GATEWAY_URL;
  if (!env.SMS_ENABLED || !url) return disabledGateway;
  const doFetch: FetchLike = fetchImpl ?? ((u, init) => fetch(u, init));
  return {
    enabled: true,
    async send(to, message) {
      const res = await doFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ authKey: env.SMS_AUTH_KEY ?? '', sender: env.SMS_SENDER_ID ?? '', to, message }),
      });
      if (!res.ok) throw new Error(`SMS gateway responded ${res.status}`);
    },
  };
}
