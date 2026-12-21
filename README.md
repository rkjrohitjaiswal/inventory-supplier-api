# Inventory & Supplier API

An Express and MongoDB REST API for non-profit organizations to manage products, suppliers, locations, inventory, and purchase orders.

## Current status

Phases 1–8 are complete and verified: authentication and RBAC, Product/Supplier/Location management, Inventory management and aggregation, Purchase-order lifecycle, Automated Low-Stock Alert System, and Phase 8 system testing, security audit, and bug fixes.

## Requirements

- Node.js 20 or later
- MongoDB Atlas (required from Phase 2)

## Setup

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

The development health check is available at `GET /api/v1/health`. A valid `MONGODB_URI` is required when starting the server; `app.js` remains database-independent for HTTP tests.

## Database architecture

The server opens MongoDB only from `src/server.js`, using `MONGODB_URI`. It logs connection state without printing passwords, reuses an existing connection, and closes the database connection during `SIGINT`/`SIGTERM` shutdown.

`User`, `Product`, `Supplier`, and `Location` are independent collections. `Inventory` references a Product and Location, with a unique compound index so exactly one inventory document represents each product/location pair. `PurchaseOrder` references Supplier, Location, and User records. Its line items are embedded because quantity and unit price are an order-time snapshot; each item references its Product for product identity and later population.

Indexes: User email and Product SKU are unique; Product category, Supplier email, and PurchaseOrder status are indexed for common lookups; PurchaseOrder order number is unique; and Inventory uses the unique `{ product, location }` compound index. Mongoose creates the indexes when connected to the configured database.

## Authentication and authorization

Authentication uses bcrypt password hashes and signed JWT access tokens. Set a long, random `JWT_SECRET` and a suitable `JWT_EXPIRES_IN` value (such as `1h`) in `.env`. Every protected request verifies the token, then loads the current active user from MongoDB.

## Role-permission matrix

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

Public registration always creates a `staff` account and ignores any submitted `role`, preventing privilege escalation. Protected administration endpoints for privileged role assignment belong to a later phase.

```http
POST /api/v1/auth/register
Content-Type: application/json

{ "name": "Nora Volunteer", "email": "nora@example.org", "password": "a-strong-password" }
```

Registration and login return an access token and safe user data. Use it with `Authorization: Bearer <token>` for `GET /api/v1/auth/me`. Password hashes are never returned. Registration and login are rate-limited to 20 attempts per 15-minute IP window.

## Resource APIs

All endpoints below require `Authorization: Bearer <token>`. List responses accept `page` (default `1`), `limit` (default `20`, maximum `100`), `search`, and optional `isActive=true|false` filters. Product lists also accept `category`.

| Resource | Endpoints | Permissions |
| --- | --- | --- |
| Products | `POST/GET /api/v1/products`, `GET/PUT/DELETE /api/v1/products/:id` | Admin: all; Manager: create/read/update; Staff: read |
| Suppliers | `POST/GET /api/v1/suppliers`, `GET/PUT/DELETE /api/v1/suppliers/:id` | Admin: all; Manager: create/read/update; Staff: read |
| Locations | `POST/GET /api/v1/locations`, `GET/PUT/DELETE /api/v1/locations/:id` | Admin: all; Manager/Staff: read |

Product `DELETE` is a safe deactivation (`isActive: false`), retaining its history. Suppliers cannot be deleted while a purchase order references them. Locations cannot be deleted while referenced by inventory or a purchase order. Requests validate identifiers, required fields, emails, phone numbers, SKU uniqueness, and non-negative product stock thresholds.

## Inventory APIs

All inventory endpoints require authentication. Admin and Manager can create records and change quantities; Staff has read-only access.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/v1/inventory` | Create one product/location inventory record |
| `GET /api/v1/inventory` | Paginated records; `search` matches product/SKU or location/address; filters: `product`, `location`, `stockStatus` (`inStock` or `outOfStock`) |
| `GET /api/v1/inventory/:id` | Retrieve a populated inventory record |
| `PATCH /api/v1/inventory/:id/quantity` | Atomic `add`, `remove`, or signed `adjust` operation |
| `GET /api/v1/inventory/summary` | Total and location/product aggregate stock summary |
| `GET /api/v1/inventory/low-stock` | Per-location low-stock records, with pagination and product/location filters |

Quantity updates use a single atomic `findOneAndUpdate` with a database-side non-negative balance condition. `add` and `remove` accept a positive quantity; `adjust` accepts a non-zero signed quantity. Every update sets `lastUpdated` and `lastUpdatedBy`. The unique `{ product, location }` index prevents duplicate records.

```http
PATCH /api/v1/inventory/<inventory-id>/quantity
Authorization: Bearer <admin-or-manager-token>
Content-Type: application/json

{ "operation": "remove", "quantity": 3 }
```

`GET /api/v1/inventory/summary` uses one `$facet` aggregation: `$match` applies requested inventory filters, while grouped facets calculate totals, product/location summaries, and the low-stock count. `$lookup` and `$unwind` enrich product and location information before `$group`, `$project`, and `$sort` shape each summary. Low-stock calculations compare each inventory record directly with its product's `minimumStockLevel`; quantities are never incorrectly combined across locations.

## Purchase-order APIs

| Endpoint | Permission | Purpose |
| --- | --- | --- |
| `POST /api/v1/purchase-orders` | Admin, Manager | Create a draft order |
| `GET /api/v1/purchase-orders`, `GET /api/v1/purchase-orders/:id` | All authenticated roles | List or view orders |
| `PATCH /:id/submit` | Admin, order-owning Manager | `draft → pending_approval` |
| `PATCH /:id/approve` | Admin | `pending_approval → approved` |
| `PATCH /:id/ship` | Admin, order-owning Manager | `approved → shipped` |
| `PATCH /:id/receive` | Admin, order-owning Manager | `shipped → received` and stock receipt |
| `PATCH /:id/cancel` | Admin, order-owning Manager | Cancels draft, pending, or approved orders |

Lifecycle: `draft → pending_approval → approved → shipped → received`. Cancellation is permitted only before shipment. Every transition is conditionally updated against its expected prior status, which rejects repeated or out-of-order actions. Creation generates the order number and calculates the total from server-validated line items; client `totalAmount` is ignored.

```http
POST /api/v1/purchase-orders
Authorization: Bearer <manager-token>
Content-Type: application/json

{
  "supplier": "<supplier-id>",
  "location": "<location-id>",
  "items": [
    { "product": "<product-id>", "quantity": 10, "unitPrice": 3.25 }
  ]
}
```

Receipt writes the received status, actor, timestamps, and status history and increases inventory at the delivery location. On replica-set/Atlas deployments it uses a MongoDB transaction. Standalone MongoDB cannot support transactions, so the fallback attaches the purchase-order ID to each inventory record before crediting it; retries complete missing work without double-crediting inventory. This is idempotent but is not an all-or-nothing rollback guarantee if a standalone deployment fails mid-receipt.

## Automated low-stock alerts

`StockAlert` stores one active alert per product and location. Its partial unique index (`{ product: 1, location: 1 }` where `status: 'active'`) prevents duplicate active alerts even when concurrent stock updates or scheduler runs race. Alert severity is `critical` at quantity `0`, and `low` when quantity is above `0` but at or below that product’s `minimumStockLevel`. Each location is evaluated independently.

### Alert lifecycle

1. **Triggered (`active`)**: Created when inventory for an active product and location is at or below `minimumStockLevel`.
2. **Updated (`active`)**: Subsequent stock mutations update `currentQuantity`, `minimumStockLevel`, `severity`, and `lastCheckedAt` on the existing active alert.
3. **Resolved (`resolved`)**: Automatically marked resolved with `resolvedAt` when stock rises above `minimumStockLevel` (via inventory updates, purchase-order receipt, or scheduled/manual checks) or when a referenced product/location becomes inactive or is deleted. If stock later falls again, a new active alert is created.

Inventory creation, every quantity mutation (`add`, `remove`, `adjust`), and purchase-order receipt call the shared `stockAlertService`.

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/v1/alerts` | Admin, Manager, Staff | Paginated alerts; filters: `product`, `location`, `severity`, `status` |
| `GET /api/v1/alerts/summary` | Admin, Manager, Staff | Total, active/resolved, and active-critical counts |
| `GET /api/v1/alerts/:id` | Admin, Manager, Staff | Alert with product and location details |

The server starts a singleton `node-cron` background check only after a database connection is established. Configure `STOCK_ALERT_CRON` (default: `*/15 * * * *`) and set `STOCK_ALERT_SCHEDULER_ENABLED=false` to disable it. Scheduler failures are logged without crashing the server; it is always disabled under Jest. The exported `checkAllStockAlerts()` service provides a manual trigger for tests or administrative automation.

Example active alert shape:

```json
{
  "severity": "critical",
  "status": "active",
  "currentQuantity": 0,
  "minimumStockLevel": 10,
  "product": { "name": "Rice", "SKU": "RICE-001" },
  "location": { "name": "Central Store" }
}
```

Example product creation:

```http
POST /api/v1/products
Authorization: Bearer <admin-or-manager-token>
Content-Type: application/json

{
  "name": "Rice",
  "SKU": "RICE-001",
  "category": "Food",
  "unit": "kg",
  "minimumStockLevel": 10
}
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB Atlas connection string; required to start the server |
| `PORT` | HTTP port (default `3000`) |
| `NODE_ENV` | Runtime mode |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | JWT signing secret and token lifetime; required to use authentication |
| `CORS_ORIGIN` | Allowed CORS origin |
| `STOCK_ALERT_CRON` | Cron expression for background low-stock checks (default `*/15 * * * *`) |
| `STOCK_ALERT_SCHEDULER_ENABLED` | Set to `false` to disable the background alert scheduler (default `true`) |

## Project layout

```text
src/
  config/       Runtime and MongoDB connection configuration
  controllers/  Route handlers for auth, resources, inventory, purchase orders, and alerts
  middleware/   Authentication, authorization, error, and route handling
  models/       Mongoose schemas and indexes
  routes/       HTTP route definitions
  services/     Shared stock-alert evaluation and node-cron scheduler
  utils/        Error, JWT, and pagination helpers
  validators/   Request validation rules
  app.js        Express configuration
  server.js     HTTP server entry point
tests/          Automated API tests
docs/           Project development status
```

## Security audit and known limitations

- **Request hardening**: `helmet`, `cors`, `hpp`, `express.json({ limit: '10kb' })`, `express.urlencoded({ extended: false, limit: '10kb' })`, and `express-mongo-sanitize` (applied in-place on `req.body`, `req.params`, and `req.query` for Express 5 compatibility) are active.
- **Mass-assignment protection**: Controllers explicitly whitelist allowed fields when creating or updating records (preventing injection of internal fields such as `receivedPurchaseOrders` on inventory creation).
- **Dependency advisories (`npm audit`)**:
  - `npm audit --omit=dev` reports **2 critical** advisories in `mongodb` (`3.3.3 - 7.9.0-dev`, affecting `mongoose@8.24.15` via `mongodb@6.20.0`: `GHSA-qmhq-mh7j-xr7c`, `GHSA-77w5-j825-v4qm`, `GHSA-c5cf-gf4q-92vj`). Resolving them requires upgrading to `mongoose@9.13.6` (a breaking major-version upgrade), which was intentionally deferred pending dedicated Mongoose 9 migration testing.
  - `npm audit` (including `devDependencies`) additionally reports 19 moderate advisories in `glob`/`minimatch` under `jest` and `nodemon`.
- **Known limitations**:
  - Live MongoDB Atlas verification was not performed in this environment because no `.env` or `MONGODB_URI` is configured; integration tests run against isolated `mongodb-memory-server`.
  - Standalone MongoDB deployments without replica-set support use an idempotent PO receipt fallback rather than multi-document ACID transactions.

## Verification

```bash
npm test
```

Current verification: `npm test` passes 9 suites and 46 tests, including isolated MongoDB integration tests for authentication, resources, inventory, purchase orders, automated low-stock alerts, and security/sanitization checks.
