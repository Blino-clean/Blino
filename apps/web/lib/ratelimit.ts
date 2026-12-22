/** Limit zapytań na adres IP (Upstash). Bez konfiguracji albo przy awarii Upstash nie blokuje ruchu. */
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextRequest, NextResponse } from 'next/server';

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const redis = url && token ? new Redis({ url, token }) : null;
const limiters = new Map<string, Ratelimit>();

/** Zwraca odpowiedź 429, gdy przekroczono limit na minutę; w innym razie null. */
export async function rateLimit(req: NextRequest, name: string, perMinute: number): Promise<NextResponse | null> {
  if (!redis) return null;
  let limiter = limiters.get(name);
  if (!limiter) {
    limiter = new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(perMinute, '1 m'), prefix: `rl:${name}` });
    limiters.set(name, limiter);
  }
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? req.headers.get('x-real-ip') ?? 'anonymous';
  try {
    const { success } = await limiter.limit(ip);
    return success ? null : NextResponse.json({ error: 'Za dużo prób. Spróbuj ponownie za chwilę.' }, { status: 429 });
  } catch (e) {
    console.error('[ratelimit]', e);
    return null;
  }
}
