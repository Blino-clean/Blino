/**
 * Przelewy24 Sandbox integration
 * Docs: https://developers.przelewy24.pl/
 *
 * Sandbox base URL: https://sandbox.przelewy24.pl
 * Production base URL: https://secure.przelewy24.pl
 *
 * Env vars needed:
 *   P24_MERCHANT_ID      – numer merchanta (sandbox: dostaniesz po rejestracji na sandbox.przelewy24.pl)
 *   P24_POS_ID           – zazwyczaj = MERCHANT_ID dla podstawowego konta
 *   P24_CRC_KEY          – klucz CRC (sandbox panel → Moje dane → Klucz CRC)
 *   P24_API_KEY          – klucz API (sandbox panel → Moje dane → Klucz do raportów)
 *   P24_SANDBOX          – "true" dla sandbox, "false" dla produkcji
 *   NEXT_PUBLIC_APP_URL  – np. https://blino.pl (lub ngrok URL do testów webhooka)
 */

import crypto from 'crypto';

const IS_SANDBOX = process.env.P24_SANDBOX !== 'false';
const BASE_URL = IS_SANDBOX
  ? 'https://sandbox.przelewy24.pl'
  : 'https://secure.przelewy24.pl';

const MERCHANT_ID = Number(process.env.P24_MERCHANT_ID ?? 0);
const POS_ID      = Number(process.env.P24_POS_ID ?? process.env.P24_MERCHANT_ID ?? 0);
const CRC_KEY     = process.env.P24_CRC_KEY ?? '';
const API_KEY     = process.env.P24_API_KEY ?? '';

// ─── Types ───────────────────────────────────────────────────────────────────

export type P24RegisterParams = {
  bookingId: string;        // id zlecenia — początek sessionId
  amount: number;           // in grosze (PLN × 100)
  description: string;      // e.g. "Blino — sprzątanie standardowe 3h"
  email: string;            // client email
  clientName: string;       // client full name
  phone?: string;           // optional, +48...
};

export type P24RegisterResult = { ok: boolean; token?: string; redirectUrl?: string; error?: string };
export type P24VerifyResult = { ok: boolean; error?: string };

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** SHA-384 of JSON-stringified object (Przelewy24 v1 sign) */
function sha384(data: object): string {
  return crypto
    .createHash('sha384')
    .update(JSON.stringify(data))
    .digest('hex');
}

/** Basic auth header for REST API calls */
function basicAuth(): string {
  return 'Basic ' + Buffer.from(`${POS_ID}:${API_KEY}`).toString('base64');
}

// ─── 1. Register transaction ──────────────────────────────────────────────────

/**
 * Step 1: register a transaction with P24 and get a token + redirect URL.
 * Call this when the client clicks "Zapłać" in the booking summary.
 */
export async function p24Register(params: P24RegisterParams): Promise<P24RegisterResult> {
  if (!MERCHANT_ID || !CRC_KEY || !API_KEY) return { ok: false, error: 'Brak konfiguracji P24' };
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  // Każda próba płatności dostaje własny numer sesji (klient może przerwać i zacząć od nowa); pierwsze 36 znaków to id zlecenia
  const sessionId = `${params.bookingId}_${Date.now()}`;

  const sign = sha384({
    sessionId,
    merchantId: MERCHANT_ID,
    amount:     params.amount,
    currency:   'PLN',
    crc:        CRC_KEY,
  });

  const body = {
    merchantId:  MERCHANT_ID,
    posId:       POS_ID,
    sessionId,
    amount:      params.amount,
    currency:    'PLN',
    description: params.description,
    email:       params.email,
    client:      params.clientName,
    phone:       params.phone ?? '',
    country:     'PL',
    language:    'pl',
    urlReturn:   `${appUrl}/booking/status?id=${params.bookingId}`,
    urlStatus:   `${appUrl}/api/payment/webhook`,
    sign,
    // Suma kanałów wg dokumentacji P24: 4096 = karty, 8192 = BLIK
    channel: 4096 + 8192,
  };

  try {
    const res = await fetch(`${BASE_URL}/api/v1/transaction/register`, {
      method:  'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization:  basicAuth(),
      },
      body: JSON.stringify(body),
    });

    const json = await res.json();

    if (!res.ok || !json.data?.token) {
      return { ok: false, error: json.error ?? `HTTP ${res.status}` };
    }

    const token = json.data.token as string;
    const redirectUrl = `${BASE_URL}/trnRequest/${token}`;

    return { ok: true, token, redirectUrl };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

// ─── 2. Verify transaction (called from webhook) ───────────────────────────────

/**
 * Step 2: after P24 calls our webhook, we verify the payment is genuine.
 * Returns ok:true if P24 confirms the amount matches and payment is complete.
 */
export async function p24Verify(params: {
  sessionId:  string;   // id zlecenia + znacznik próby
  orderId:    number;   // p24OrderId from webhook
  amount:     number;   // amount in grosze from webhook
}): Promise<P24VerifyResult> {
  const sign = sha384({
    sessionId:  params.sessionId,
    orderId:    params.orderId,
    amount:     params.amount,
    currency:   'PLN',
    crc:        CRC_KEY,
  });

  const body = {
    merchantId: MERCHANT_ID,
    posId:      POS_ID,
    sessionId:  params.sessionId,
    amount:     params.amount,
    currency:   'PLN',
    orderId:    params.orderId,
    sign,
  };

  try {
    const res = await fetch(`${BASE_URL}/api/v1/transaction/verify`, {
      method:  'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization:  basicAuth(),
      },
      body: JSON.stringify(body),
    });

    const json = await res.json();

    if (!res.ok || json.data?.status !== 'success') {
      return { ok: false, error: json.error ?? `HTTP ${res.status}` };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

// ─── 3. Validate incoming webhook signature ───────────────────────────────────

/**
 * Validates that an incoming webhook POST came from P24 (not a fake request).
 * P24 sends: merchantId, posId, sessionId, amount, originAmount, currency,
 *            orderId, methodId, statement, sign
 */
export function p24ValidateWebhookSign(payload: {
  merchantId:    number;
  posId:         number;
  sessionId:     string;
  amount:        number;
  originAmount:  number;
  currency:      string;
  orderId:       number;
  methodId:      number;
  statement:     string;
  sign:          string;
}): boolean {
  if (!CRC_KEY) return false; // bez klucza podpis dałoby się podrobić
  const expected = sha384({
    merchantId:   payload.merchantId,
    posId:        payload.posId,
    sessionId:    payload.sessionId,
    amount:       payload.amount,
    originAmount: payload.originAmount,
    currency:     payload.currency,
    orderId:      payload.orderId,
    methodId:     payload.methodId,
    statement:    payload.statement,
    crc:          CRC_KEY,
  });
  return expected === payload.sign;
}
