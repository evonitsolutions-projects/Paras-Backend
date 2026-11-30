/** sent_sms.type: whole-audience send, one group, or ticked parcels. */
export type SmsType = 'all' | 'group' | 'specific';

export interface SmsLog {
  id: number;
  fromPhone: string;
  toPhone: string;
  groupId: number | null;
  groupName: string;
  parcelId: number | null;
  sms: string;
  /** 'YYYY-MM-DD HH:mm:ss' */
  date: string;
  type: SmsType;
}

export type NewSmsLog = Omit<SmsLog, 'id' | 'groupName'>;

/** One send as listed on the "All SMS" / "Individual SMS" tabs (rows grouped by timestamp). */
export interface SmsBatch {
  date: string;
  sms: string;
  count: number;
}

export interface SmsNumber {
  fromPhone: string;
  toPhone: string;
}

export interface ParcelPhones {
  parcelId: number;
  fromPhone: string;
  toPhone: string;
}

export interface SendResult {
  /** Rows written to sent_sms. */
  sent: number;
  /** Gateway deliveries accepted / failed (both 0 when the gateway is disabled). */
  delivered: number;
  failed: number;
  gatewayEnabled: boolean;
}
