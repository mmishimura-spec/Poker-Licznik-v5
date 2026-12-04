import assert from 'node:assert/strict';
import { test } from 'node:test';
import { acceptsOrigin, environmentForMode, environments } from '../../app/environment';

test('TEST and PROD have distinct database namespaces, origins and absolute root scopes', () => {
  const { TEST, PROD } = environments;
  assert.notEqual(TEST.databaseName, PROD.databaseName);
  assert.notEqual(TEST.origin, PROD.origin);
  assert.notEqual(TEST.serviceWorkerScope, PROD.serviceWorkerScope);
  for (const deployment of [TEST, PROD]) {
    const scope = new URL(deployment.serviceWorkerScope);
    assert.equal(scope.origin, deployment.origin);
    assert.equal(scope.pathname, '/');
  }
  assert.equal(environmentForMode('test'), TEST);
  assert.equal(environmentForMode('production'), PROD);
});

test('mode and origin checks fail closed for unknown or crossed inputs', () => {
  assert.throws(() => environmentForMode('development'), /Unsupported build mode/);
  assert.throws(() => environmentForMode('staging'), /Unsupported build mode/);
  assert.ok(acceptsOrigin('TEST', environments.TEST.origin));
  assert.ok(acceptsOrigin('PROD', environments.PROD.origin));
  assert.equal(acceptsOrigin('TEST', environments.PROD.origin), false);
  assert.equal(acceptsOrigin('PROD', environments.TEST.origin), false);
  assert.equal(acceptsOrigin('TEST', environments.TEST.origin + '.invalid'), false);
  assert.equal(acceptsOrigin('TEST', 'http://localhost:5174'), false);
});
