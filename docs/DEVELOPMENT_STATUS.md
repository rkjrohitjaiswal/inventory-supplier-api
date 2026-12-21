# Development Status

## Phase 1 — Repository inspection and backend setup

Status: complete and verified locally (21 December 2026).

- The requested project directory was empty when inspected. Its Git metadata resolves to the parent user directory, so no Git staging or commit was performed.
- Added the Express application baseline, security middleware, environment configuration, health endpoint, error handling, initial test, and dependency manifest.
- Verified with `npm test` after dependency installation.

## Next phase

Phases 1–9 are complete. Remaining external steps: capture submission screenshots per `docs/SCREENSHOT_CHECKLIST.md`, configure a non-production `MONGODB_URI` for live MongoDB Atlas verification, and plan a dedicated Mongoose 9 major-version migration.

## Phase 2 — Database connection and Mongoose models

Status: complete pending a MongoDB Atlas URI for live connection verification.

- Added connection management with safe connection-string logging, connection lifecycle events, retry-safe connection reuse, and graceful disconnect on server shutdown.
- Added User, Product, Supplier, Location, Inventory, and PurchaseOrder models with timestamps, validation, references, and indexes.
- Inventory enforces one document per product/location pair through a compound unique index.
- Purchase order line items are embedded to preserve each ordered quantity and unit-price snapshot, while relation fields use ObjectId references.
- Model validation and schema-index tests run without a database, so they remain isolated from production data.
- Verification: `npm test` passed (2 suites, 9 tests). Live Atlas verification is deferred until a valid non-production `MONGODB_URI` is configured.

## Phase 3 — Authentication and role-based access control

Status: implemented; authentication tests use isolated in-memory MongoDB data.

- Added registration, login, and current-user endpoints under `/api/v1/auth`.
- Passwords use bcrypt hashing; successful responses never include password hashes.
- JWTs use environment configuration. Protected requests verify tokens and load an active user from MongoDB.
- Added reusable `authenticate` and `authorize` middleware. Public registration always produces a staff account.
- Registration and login are rate-limited to 20 attempts per 15 minutes.
- Verification: `npm test` passed (4 suites, 20 tests), including isolated in-memory MongoDB authentication tests.

## Phase 4 — Product, supplier, and location management APIs

Status: complete and verified using isolated in-memory MongoDB test data.

- Added protected CRUD routes for products, suppliers, and locations, with pagination, text search, active-state filtering, and product category filtering.
- Product deletion safely deactivates the product rather than removing its record.
- Supplier deletion is prevented when a purchase order references that supplier. Location deletion is prevented when inventory or a purchase order references the location.
- Applied backend role enforcement: Admin has full CRUD; Manager creates, reads, and updates products/suppliers and reads locations; Staff has read-only resource access.
- Added validation for MongoDB IDs, required fields, SKU uniqueness, non-negative stock thresholds, email, phone, and address values.
- Verification: `npm test` passed (5 suites, 26 tests), including CRUD, pagination, filtering, role, authentication, invalid-input, duplicate-SKU, and reference-deletion checks.

## Phase 5 — Inventory management and MongoDB aggregation

Status: complete and verified using isolated in-memory MongoDB test data.

- Added inventory creation, retrieval, pagination, product/location/stock-status filtering, atomic quantity updates, location/product stock summaries, and per-location low-stock alerts.
- Inventory creation requires active product and location references. The model's unique product/location index prevents duplicate records.
- Stock changes use atomic database-side conditional updates, so concurrent reductions cannot make a quantity negative. Each update records its timestamp and authenticated actor.
- Summary uses a `$facet` aggregation with `$match`, `$group`, `$lookup`, `$unwind`, `$project`, and `$sort` stages to return totals, location summaries, product summaries, and low-stock count without per-record queries.
- Low-stock comparisons remain location-specific: each inventory quantity is compared with its own Product minimum stock threshold.
- Permissions: Admin/Manager can create or modify inventory; Admin/Manager/Staff can read inventory, summaries, and low-stock alerts.
- Verification: `npm test` passed (6 suites, 32 tests), including creation, duplicate prevention, filtering, atomic additions/reductions/adjustments, concurrent reductions, aggregation, low-stock detection, and RBAC tests.

## Phase 6 — Purchase-order lifecycle and inventory receipt

Status: complete and verified using isolated in-memory MongoDB test data.

- Added draft creation, listing, detail, submit, approve, ship, receive, and cancel endpoints.
- Order numbers are generated server-side; active supplier/location/product checks and line-item validation occur before creation; totals are calculated server-side.
- Lifecycle transitions are conditional and enforce `draft → pending_approval → approved → shipped → received`. Admin approval is the stated business rule; Managers may operate only on their own orders.
- Audit fields now capture status history, approval, shipment, receipt, cancellation actors/timestamps, and cancellation reason.
- Receipt updates inventory records or creates them if missing. Transactions run when MongoDB supports them. The standalone fallback uses per-inventory receipt markers to avoid duplicate credits during a retry; it is idempotent but does not claim transaction-grade rollback.
- Verification: `npm test` passed (7 suites, 38 tests), including multi-item creation, generated order numbers, total calculation, invalid references/line values, filtering, RBAC, invalid transitions, approval/shipping, receipt inventory updates, duplicate receipt prevention, and cancellation.

## Phase 7 — Automated low-stock alerts

Status: complete and verified using isolated in-memory MongoDB test data.

- Added `StockAlert` with a partial unique product/location index for active alerts, alert lifecycle timestamps, severity, and resolution status.
- Added a shared alert service used by inventory creation, quantity changes, purchase-order receipt, manual checks, and scheduled checks. It evaluates each product/location inventory record independently.
- Severity rules: zero is `critical`; positive quantities at or below the product threshold are `low`; quantities above threshold resolve active alerts.
- Added authenticated alert list, detail, and summary APIs with pagination and product/location/severity/status filters. Admin, Manager, and Staff have read access under the existing inventory-view policy.
- Added a singleton node-cron scheduler controlled by `STOCK_ALERT_CRON` and `STOCK_ALERT_SCHEDULER_ENABLED`; it starts only with the server after database connection, logs failures safely, and never starts during Jest.
- Verification: `npm test` passed (8 suites, 43 tests), including alert creation, critical/low severity, sufficient stock, updates, resolution, multi-location behavior, concurrent generation, filters, alert API authorization, purchase-order receipt resolution, deleted-reference handling, and scheduler suppression.

## Phase 8 — Complete system testing, security audit, and bug fixes

Status: complete and verified against isolated in-memory MongoDB (21 December 2026); live MongoDB Atlas verification deferred because no `MONGODB_URI` is configured.

- **Security fixes**:
  - Wired `express-mongo-sanitize` in `src/app.js` using in-place sanitization on `req.body`, `req.params`, and `req.query` (Express 5-compatible).
  - Eliminated mass-assignment risk in `inventoryController.create` and resource controllers (`productController`, `supplierController`, `locationController`) using explicit field whitelisting (`pick`).
- **Bug fixes**:
  - Fixed `getPagination` in `src/utils/query.js` where `page=0` or `limit=0` fell back to defaults (`1`/`20`) via `||` instead of returning `400`.
- **Dependency audit (`npm audit` / `npm audit --omit=dev`)**:
  - Production dependencies have 2 critical advisories in `mongodb@6.20.0` (under `mongoose@8.24.15`): `GHSA-qmhq-mh7j-xr7c`, `GHSA-77w5-j825-v4qm`, and `GHSA-c5cf-gf4q-92vj`. Upgrading requires `mongoose@9.13.6` (major breaking change), so it is documented rather than forced.
  - Dev dependencies have 19 moderate advisories in `glob`/`minimatch` (`jest`, `nodemon`).
- **GitHub setup**:
  - Verified no parent `.git` existed; initialized Git (`main`) in `c:\Project\inventory-supplier-api` with `origin` set to `https://github.com/rkjrohitjaiswal/inventory-supplier-api.git` and `.env` excluded in `.gitignore`.
- **Verification**: `npm test` passed (9 suites, 46 tests), adding `tests/securityAndAudit.test.js` for NoSQL operator sanitization, mass-assignment prevention, pagination bounds, oversized payloads, and unknown-route handling.

## Phase 9 — Final submission preparation

Status: complete (21 December 2026); ready for submission pending manual screenshot capture and external Atlas verification.

- Added Postman Collection v2.1 (`postman/Inventory-Supplier-API.postman_collection.json`) and environment template (`postman/Inventory-Supplier-API.postman_environment.json`) covering all endpoints, example success/error responses, JWT auto-capture, and test assertions.
- Updated `README.md` with architecture and database Mermaid diagrams, complete API documentation, role-permission matrix, security audit summary, and known limitations.
- Added `docs/SCREENSHOT_CHECKLIST.md` for final submission screenshot capture.
- Final verification: `npm test` passed (9 suites, 46 tests); `npm audit --omit=dev` confirmed 2 critical `mongodb@6.20.0` advisories under `mongoose@8.24.15` (deferred Mongoose 9 breaking upgrade). Live MongoDB Atlas verification remains pending a configured `MONGODB_URI`.
