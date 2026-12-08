/**
 * Rate limiting helper using Upstash Redis + @upstash/ratelimit
 * Limits:
 *   payment/create   → 5 req/min per IP
 *   payment/confirm  → 10 req/min per IP
 *   email            → 10 req/min per IP
 */
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextRequest, NextResponse } from 'next/server';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

export const paymentRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(5, '1 m'),
  prefix: 'rl:payment',
});

export const paymentConfirmRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '1 m'),
  prefix: 'rl:payment-confirm',
});

export const emailRatelimit = new Ratelimit({
  redis,
  limiter: Ratelimit.slidingWindow(10, '1 m'),
  prefix: 'rl:email',
});

export function getIp(req: NextRequest): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'anonymous'
  );
}

export function tooManyRequests(): NextResponse {
  return NextResponse.json(
    { error: 'Too many requests. Please try again in a moment.' },
    { status: 429 }
  );
}
