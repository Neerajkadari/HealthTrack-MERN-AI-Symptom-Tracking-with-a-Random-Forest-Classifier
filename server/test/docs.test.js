/**
 * test/docs.test.js
 * -----------------------------------------------------------------------------
 * Purpose: keep the hand-written OpenAPI spec honest.
 *
 * A spec that drifts from the routes is worse than no spec, because it teaches
 * the wrong thing. This test walks the real Express router, collects every
 * method+path pair it serves, and compares them with the paths in
 * src/docs/openapi.json in both directions: nothing documented that does not
 * exist, and nothing served that is not documented.
 *
 * It also checks that the three documentation pages answer.
 */

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { startTestApp, stopTestApp } = require('./helpers');

let app;

before(async () => {
  app = await startTestApp();
});
after(async () => {
  await stopTestApp();
});

/**
 * Walk the Express router tree and collect "METHOD /path" for every route.
 * Routers mounted with app.use('/prefix', router) contribute their prefix.
 */
function collectRoutes(stack, prefix = '') {
  const found = [];
  for (const layer of stack) {
    if (layer.route) {
      const path = (prefix + layer.route.path).replace(/\/$/, '') || '/';
      for (const method of Object.keys(layer.route.methods)) {
        if (method === '_all') continue;
        found.push(`${method.toUpperCase()} ${path}`);
      }
    } else if (layer.name === 'router' && layer.handle?.stack) {
      // Recover the mount path from the layer's regular expression.
      const source = layer.regexp?.source || '';
      const match = /^\^\\\/(.*?)\\\/\?\(\?=\\\/\|\$\)/.exec(source) || /^\^\\\/(.*?)\\\//.exec(source);
      const segment = match && match[1] ? `/${match[1].replace(/\\\//g, '/')}` : '';
      found.push(...collectRoutes(layer.handle.stack, prefix + segment));
    }
  }
  return found;
}

/** Turn "/api/doctor/patients/:patientCode" into the OpenAPI shape "/api/doctor/patients/{patientCode}". */
function toOpenApiPath(path) {
  return path.replace(/:([A-Za-z0-9_]+)/g, '{$1}');
}

describe('the API documentation', () => {
  test('the spec documents every route the app serves, and nothing else', () => {
    const served = collectRoutes(app._router.stack)
      // The documentation pages and their assets are not part of the API itself.
      // The documentation pages and their assets are not part of the API itself.
      .filter((entry) => !/\/\?\(\?=|\/docs|\/redoc|\/openapi\.json/.test(entry))
      .map((entry) => {
        const [method, path] = entry.split(' ');
        return `${method} ${toOpenApiPath(path)}`;
      });

    const spec = require('../src/docs/openapi.json');
    const documented = [];
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const method of Object.keys(operations)) {
        documented.push(`${method.toUpperCase()} ${path}`);
      }
    }

    // Both directions, so a new route without a spec entry fails the test too.
    const missingFromSpec = served.filter((entry) => !documented.includes(entry));
    const missingFromApp = documented.filter((entry) => !served.includes(entry));

    assert.deepEqual(missingFromSpec, [], `routes served but not documented: ${missingFromSpec.join(', ')}`);
    assert.deepEqual(missingFromApp, [], `documented but not served: ${missingFromApp.join(', ')}`);
    assert.ok(documented.length >= 20);
  });

  test('the spec describes the request bodies that matter', () => {
    const spec = require('../src/docs/openapi.json');
    assert.ok(spec.paths['/api/auth/login'].post.requestBody);
    assert.ok(spec.paths['/api/auth/register'].post.requestBody);
    assert.ok(spec.paths['/api/patients/me/symptoms'].post.requestBody);
    assert.ok(spec.paths['/api/admin/accounts'].post.requestBody);
    assert.equal(spec.components.securitySchemes.bearerAuth.scheme, 'bearer');
  });

  test('/openapi.json, /docs and /redoc all answer', async () => {
    const spec = await request(app).get('/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.body.openapi, '3.0.3');

    const docs = await request(app).get('/docs');
    assert.equal(docs.status, 200);
    assert.match(docs.text, /SwaggerUIBundle/);
    assert.match(docs.text, /\/openapi\.json/);

    const redoc = await request(app).get('/redoc');
    assert.equal(redoc.status, 200);
    assert.match(redoc.text, /redoc/);

    // The assets are served by this app, not a CDN.
    const asset = await request(app).get('/docs-assets/swagger-ui-bundle.js');
    assert.equal(asset.status, 200);
  });
});
