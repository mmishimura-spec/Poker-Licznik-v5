function profile(name: 'TEST' | 'PROD', origin: string, databaseName: string) {
  return Object.freeze({
    name,
    origin,
    databaseName,
    serviceWorkerScope: new URL('/', origin).href,
  });
}

export const environments = Object.freeze({
  TEST: profile('TEST', 'http://localhost:5173', 'poker-licznik-v5-test'),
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
