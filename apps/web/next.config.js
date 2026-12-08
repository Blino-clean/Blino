/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@blino/api', '@blino/types'],

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // Zapobiega clickjacking (osadzaniu strony w iframe)
          { key: 'X-Frame-Options', value: 'DENY' },
          // Zapobiega MIME sniffing
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // Wymusza HTTPS przez 2 lata (włącza się po wdrożeniu SSL)
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          // Kontroluje ile informacji o referrerze wysyła przeglądarka
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Blokuje dostęp do kamerki, mikrofonu, lokalizacji
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
          // Podstawowy CSP — zapobiega XSS; self + Vercel + Supabase
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // unsafe-inline potrzebny dla Next.js hydration
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "font-src 'self' https://fonts.gstatic.com",
              "img-src 'self' data: blob: https:",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://secure.przelewy24.pl https://sandbox.przelewy24.pl",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
