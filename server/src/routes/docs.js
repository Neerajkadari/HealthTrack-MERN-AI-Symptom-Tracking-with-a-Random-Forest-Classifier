/**
 * routes/docs.js
 * -----------------------------------------------------------------------------
 * Purpose: serve the API documentation from the app itself, so the deployed site
 * has the same Swagger and ReDoc pages the original FastAPI version had.
 *
 *   GET /openapi.json   the specification, hand-written in src/docs/openapi.json
 *   GET /docs           Swagger UI: browse the routes and try them in the browser
 *   GET /redoc          ReDoc: the same spec as one readable page
 *
 * Why hand-written: FastAPI generates its spec from Python type hints. Express has
 * no types to read, so the spec is a file in the repository. Keeping it beside the
 * routes means it can be reviewed in the same pull request as the code it
 * describes; docs/TEST-REPORT.md notes that it is checked by a test.
 *
 * Both UIs are served from this app's own node_modules, not a CDN, so the pages
 * work offline and cannot break when someone else's CDN does.
 */

const express = require('express');
const path = require('path');

const spec = require('../docs/openapi.json');

const router = express.Router();

// The two static asset folders, resolved once at startup.
const SWAGGER_ASSETS = path.dirname(require.resolve('swagger-ui-dist/package.json'));
const REDOC_ASSETS = path.join(path.dirname(require.resolve('redoc/package.json')), 'bundles');

/** GET /openapi.json - the specification itself. */
router.get('/openapi.json', (req, res) => {
  res.json(spec);
});

/** The Swagger UI page. It reads /openapi.json, so the two can never disagree. */
const SWAGGER_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>HealthTrack API docs</title>
    <link rel="stylesheet" href="/docs-assets/swagger-ui.css" />
    <style>body { margin: 0; } .topbar { display: none; }</style>
  </head>
  <body>
    <div id="swagger"></div>
    <script src="/docs-assets/swagger-ui-bundle.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: '/openapi.json',
        dom_id: '#swagger',
        deepLinking: true,
        docExpansion: 'list',
        defaultModelsExpandDepth: 0,
        tryItOutEnabled: true,
        persistAuthorization: true,
      });
    </script>
  </body>
</html>`;

/**
 * The ReDoc page: the same spec as one scrolling document.
 *
 * ReDoc 3 ships its bundle as an ES module and is started from JavaScript rather
 * than by a <redoc> tag, so the page imports `init` and points it at the spec.
 * Serving the bundle from this app's own node_modules keeps the page working
 * without a CDN.
 */
const REDOC_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>HealthTrack API reference</title>
    <style>body { margin: 0; padding: 0; }</style>
  </head>
  <body>
    <div id="redoc"></div>
    <script type="module">
      import { init } from '/redoc-assets/redoc.standalone.js';
      init('/openapi.json', { hideDownloadButton: false }, document.getElementById('redoc'));
    </script>
  </body>
</html>`;

router.get('/docs', (req, res) => {
  res.type('html').send(SWAGGER_HTML);
});

router.get('/redoc', (req, res) => {
  res.type('html').send(REDOC_HTML);
});

/** The asset folders. Cached for a day: they only change when the app is redeployed. */
router.use('/docs-assets', express.static(SWAGGER_ASSETS, { maxAge: '1d' }));
router.use('/redoc-assets', express.static(REDOC_ASSETS, { maxAge: '1d' }));

module.exports = router;
