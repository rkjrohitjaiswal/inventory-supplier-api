# Inventory & Supplier API

An Express.js and MongoDB REST API for non-profit organizations to manage products, suppliers, storage locations, multi-location inventory, purchase-order lifecycles, and automated low-stock alerts.

## 1. Project Overview & Objectives

Non-profit and relief organizations frequently manage critical supplies across multiple distribution centers. This API provides a secure, auditable backend to:
- Track products, suppliers, and storage locations with role-based access control (RBAC).
- Maintain accurate per-location inventory with atomic, non-negative stock updates.
- Enforce a structured purchase-order approval and receipt workflow that credits inventory without double-counting.
- Detect low-stock and out-of-stock conditions automatically via real-time hooks and a scheduled `node-cron` background worker.

## 2. Main Features

- **Authentication & RBAC**: JWT access tokens, bcrypt password hashing (cost 12), rate-limited auth endpoints, and `admin` / `manager` / `staff` role policies.
- **Resource Management**: Paginated, searchable CRUD APIs for Products, Suppliers, and Locations with safe deactivation and referential-integrity delete guards.
- **Inventory & Aggregation**: Unique `{ product, location }` inventory records, atomic `add`/`remove`/`adjust` operations, `$facet` stock summaries, and per-location low-stock detection.
- **Purchase-Order Lifecycle**: Server-generated order numbers, server-calculated totals, conditional state transitions (`draft → pending_approval → approved → shipped → received` / `cancelled`), and transactional/idempotent stock receipt.
- **Automated Low-Stock Alerts**: Partial-unique-indexed `StockAlert` records, `critical` (`0`) vs `low` (`> 0` and `<= minimumStockLevel`) severity, automatic resolution on restock, and a `node-cron` background scheduler.

## 3. Technology Stack

- **Runtime & Framework**: Node.js (>=20), Express 5 (`express`)
- **Database & ODM**: MongoDB, Mongoose 8 (`mongoose`)
- **Security**: `helmet`, `cors`, `hpp`, `express-mongo-sanitize`, `express-rate-limit`, `bcrypt`, `jsonwebtoken`, `express-validator`
- **Scheduling**: `node-cron`
- **Testing**: Jest, Supertest, `mongodb-memory-server`

## 4. Architecture Diagram

```mermaid
flowchart LR
  Client["Client / Postman"] --> Express["Express 5 App (Helmet, CORS, HPP, Sanitize)"]
  Express --> Auth["JWT Auth & RBAC Middleware"]
  Auth --> Routes["v1 REST Routes"]
  Routes --> Controllers["Controllers & Validators"]
  Controllers --> Services["stockAlertService"]
  Scheduler["node-cron Scheduler"] --> Services
  Controllers --> MongoDB[("MongoDB / Mongoose")]
  Services --> MongoDB
```

## 5. Database Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ PURCHASE_ORDER : "creates / approves / receives"
  USER ||--o{ INVENTORY : "lastUpdatedBy"
  PRODUCT ||--o{ INVENTORY : "stocked in"
  LOCATION ||--o{ INVENTORY : "holds"
  SUPPLIER ||--o{ PURCHASE_ORDER : "fulfills"
  LOCATION ||--o{ PURCHASE_ORDER : "receives at"
  PRODUCT ||--o{ STOCK_ALERT : "monitored by"
  LOCATION ||--o{ STOCK_ALERT : "monitored at"
```

Key indexes:
- `User.email` (unique), `Product.SKU` (unique), `PurchaseOrder.orderNumber` (unique)
- `Inventory`: unique compound index `{ product: 1, location: 1 }`
- `StockAlert`: partial unique index `{ product: 1, location: 1 }` where `status: 'active'`

## 6. Folder Structure

```text
postman/
  Inventory-Supplier-API.postman_collection.json
  Inventory-Supplier-API.postman_environment.json
src/
  config/       Runtime and MongoDB connection configuration
  controllers/  Route handlers for auth, resources, inventory, purchase orders, and alerts
  middleware/   Authentication, authorization, error, and 404 handling
  models/       Mongoose schemas and indexes
  routes/       HTTP route definitions
  services/     Shared stock-alert evaluation and node-cron scheduler
  utils/        AppError, JWT, and pagination/sanitization helpers
  validators/   express-validator request rules
  app.js        Express application configuration
  server.js     HTTP server entry point and graceful shutdown
tests/          Jest + Supertest integration and unit test suites
docs/           Development status and screenshot checklist
```

## 7. Installation & Environment Setup

```bash
npm install
Copy-Item .env.example .env
```

Configure `.env`:

| Variable | Purpose | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `PORT` | HTTP server port | `3000` |
| `MONGODB_URI` | MongoDB / Atlas connection string (required in production & server start) | — |
| `JWT_SECRET` | Secret key for signing JWTs (required) | — |
| `JWT_EXPIRES_IN` | JWT expiration window | `1h` |
| `CORS_ORIGIN` | Allowed CORS origin | `*` |
| `STOCK_ALERT_CRON` | Cron expression for background stock checks | `*/15 * * * *` |
| `STOCK_ALERT_SCHEDULER_ENABLED` | Set to `false` to disable background scheduler | `true` |

## 8. Running the Application

```bash
npm run dev    # Development with nodemon
npm start      # Production start
```

Health check: `GET /api/v1/health`.

## 9. Authentication Guide

1. Register a staff account via `POST /api/v1/auth/register` (submitted `role` is ignored; public registration always creates `staff`).
2. Authenticate via `POST /api/v1/auth/login` to receive a signed JWT.
3. Pass `Authorization: Bearer <token>` on all protected requests.
4. Auth routes (`/register` and `/login`) are rate-limited to 20 requests per 15-minute IP window.

## 10. Role-Permission Matrix

| Capability | Admin | Manager | Staff |
| --- | --- | --- | --- |
| Auth (`register`, `login`, `me`) | Yes | Yes | Yes |
| Products (`create`, `update`) | Yes | Yes | No |
| Products (`deactivate`) | Yes | No | No |
| Suppliers (`create`, `update`) | Yes | Yes | No |
| Suppliers (`delete`) | Yes | No | No |
| Locations (`create`, `update`, `delete`) | Yes | No | No |
| Products, Suppliers, Locations (`read`) | Yes | Yes | Yes |
| Inventory (`create`, `quantity` update) | Yes | Yes | No |
| Inventory (`read`, `summary`, `low-stock`) | Yes | Yes | Yes |
| Purchase orders (`create`, `submit`, `ship`, `receive`, `cancel`) | Yes (all) | Yes (own orders) | No |
| Purchase orders (`approve`) | Yes | No | No |
| Purchase orders (`read`) | Yes | Yes | Yes |
| Stock alerts (`list`, `summary`, `detail`) | Yes | Yes | Yes |

## 11. Complete API Documentation

Base URL: `/api/v1`

### Health & Auth
- `GET /health` — Service health check
- `POST /auth/register` — Register staff account
- `POST /auth/login` — Login and receive JWT
- `GET /auth/me` — Current authenticated user profile

### Products, Suppliers & Locations
- `POST /products`, `GET /products`, `GET /products/:id`, `PUT /products/:id`, `DELETE /products/:id` (soft deactivate)
- `POST /suppliers`, `GET /suppliers`, `GET /suppliers/:id`, `PUT /suppliers/:id`, `DELETE /suppliers/:id` (blocked if referenced by a PO)
- `POST /locations`, `GET /locations`, `GET /locations/:id`, `PUT /locations/:id`, `DELETE /locations/:id` (blocked if referenced by Inventory or PO)

### Inventory & Aggregation
- `POST /inventory` — Create unique `{ product, location }` inventory record
- `GET /inventory` — Paginated inventory with `product`, `location`, `stockStatus` (`inStock`/`outOfStock`), and `search` filters
- `GET /inventory/:id` — Inventory record detail
- `PATCH /inventory/:id/quantity` — Atomic `add`, `remove`, or signed `adjust` with database-side `quantity >= 0` guard
- `GET /inventory/summary` — Single `$facet` aggregation returning overall totals, `byLocation`, `byProduct`, and `lowStockProductCount`
- `GET /inventory/low-stock` — Per-location inventory records where `quantity <= product.minimumStockLevel`

### Purchase Orders
- `POST /purchase-orders` — Create draft PO (server-generated `orderNumber` and `totalAmount`)
- `GET /purchase-orders`, `GET /purchase-orders/:id` — List/filter or view PO details
- `PATCH /purchase-orders/:id/submit` — `draft → pending_approval`
- `PATCH /purchase-orders/:id/approve` — `pending_approval → approved` (Admin only)
- `PATCH /purchase-orders/:id/ship` — `approved → shipped`
- `PATCH /purchase-orders/:id/receive` — `shipped → received` and credit inventory
- `PATCH /purchase-orders/:id/cancel` — Cancel `draft`, `pending_approval`, or `approved` PO with `reason`

### Stock Alerts
- `GET /alerts` — Paginated alerts sorted by `triggeredAt` desc; filters: `product`, `location`, `severity`, `status`
- `GET /alerts/summary` — `{ total, active, resolved, criticalActive, lowActive }`
- `GET /alerts/:id` — Alert detail with populated product and location

## 12. Purchase-Order Lifecycle

`draft → pending_approval → approved → shipped → received` (or `cancelled` before shipment). Each transition uses conditional atomic updates against the expected prior status. On receipt, replica-set/Atlas deployments run a MongoDB transaction; standalone deployments use an idempotent `receivedPurchaseOrders` marker per inventory record to prevent double-crediting.

## 13. Inventory Aggregation Explanation

`GET /api/v1/inventory/summary` executes a single `Inventory.aggregate()` pipeline with `$match` followed by `$facet` (`overview`, `byLocation`, `byProduct`, `lowStock`), using `$lookup`, `$unwind`, `$group`, `$project`, and `$sort` so totals and per-location/per-product breakdowns are computed in one database round-trip.

## 14. Automated Low-Stock Alerts

- **Severity**: `critical` when `quantity === 0`; `low` when `0 < quantity <= minimumStockLevel`.
- **Lifecycle**: Created/updated on inventory creation, quantity updates, PO receipt, and scheduled `node-cron` runs; automatically marked `resolved` when stock exceeds `minimumStockLevel` or when a referenced product/location is inactive or deleted.
- **Scheduler**: Starts only in `server.js` after `connectDatabase()`, never runs under Jest (`NODE_ENV === 'test'`), and logs failures without crashing.

## 15. Testing Instructions

```bash
npm test            # Run all Jest + Supertest suites (--runInBand)
npm run test:coverage
```

Current verification: **9 suites, 46 tests passing** against isolated `mongodb-memory-server`.

## 16. Postman Collection Instructions

1. Import `postman/Inventory-Supplier-API.postman_collection.json` and `postman/Inventory-Supplier-API.postman_environment.json`.
2. Select the **Inventory & Supplier API (Local)** environment and set `userEmail` / `userPassword` for a valid local account.
3. Run **Authentication → Login**; the test script automatically saves `authToken` for all subsequent Bearer-authenticated requests.
4. See [SCREENSHOT_CHECKLIST.md](file:///c:/Project/inventory-supplier-api/docs/SCREENSHOT_CHECKLIST.md) for the submission screenshot checklist.

## 17. Security Considerations & Audit Summary

- Active protections: `helmet`, `cors`, `hpp`, `10kb` body limits, in-place `express-mongo-sanitize` for Express 5, explicit field whitelisting (`pick`) against mass assignment, `express-validator` rules, bcrypt (cost 12), and sanitized 500 error responses.
- Dependency audit (`npm audit --omit=dev`): **2 critical** advisories in `mongodb@6.20.0` (under `mongoose@8.24.15`: `GHSA-qmhq-mh7j-xr7c`, `GHSA-77w5-j825-v4qm`, `GHSA-c5cf-gf4q-92vj`). Remediating requires upgrading to `mongoose@9.13.6` (a breaking major-version upgrade), which is deferred pending dedicated migration testing.

## 18. Known Limitations

- Live MongoDB Atlas verification was not performed in this environment because no `.env` or `MONGODB_URI` is configured; automated tests use `mongodb-memory-server`.
- Standalone MongoDB deployments without replica-set support use an idempotent PO receipt fallback rather than multi-document ACID transactions.
- Unresolved `mongodb@6.20.0` driver advisories under `mongoose@8.24.15` remain documented pending a planned Mongoose 9 migration.
