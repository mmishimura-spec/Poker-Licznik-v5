export const localTestOrigin = 'http://localhost:5173';
declare const __POKER_TEST_ORIGIN__: string;

function profile(name: 'TEST' | 'PROD', origin: string, databaseName: string) {
  return Object.freeze({
    name,
    origin,
    databaseName,
    serviceWorkerScope: new URL('/', origin).href,
  });
}

export const environments = Object.freeze({
  TEST: profile('TEST', typeof __POKER_TEST_ORIGIN__ === 'undefined' ? localTestOrigin : __POKER_TEST_ORIGIN__,
    'poker-licznik-v5-test'),
  // Reserved placeholder. GAP-012 tracks the selection and verification of real origins.
  PROD: profile('PROD', 'https://poker-licznik-prod.invalid', 'poker-licznik-v5-prod'),
});

export function environmentForMode(mode: string) {
  switch (mode) {
    case 'test': return environments.TEST;
    case 'production': return environments.PROD;
    default: throw new Error(`Unsupported build mode: ${mode}`);
  }
}

export function acceptsOrigin(environment: keyof typeof environments, origin: string): boolean {
  return environments[environment].origin === origin;
}

export function testOriginForBuild(value: string | undefined, vercel: boolean) {
  if (value === undefined && !vercel) return localTestOrigin;
  if (value === undefined) throw new Error('TEST_ORIGIN is required for Vercel TEST builds');

  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.origin !== value || value.includes('*') ||
    url.origin === environments.PROD.origin) {
    throw new Error('TEST_ORIGIN must be one canonical HTTPS origin distinct from PROD');
  }
  return url.origin;
}
