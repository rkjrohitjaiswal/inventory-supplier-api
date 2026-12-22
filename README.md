# Inventory & Supplier Management System

A full-stack, role-based Inventory & Supplier Management platform built with **Node.js, Express 5, MongoDB/Mongoose, and React (Vite)**. Designed for non-profit and multi-location distribution operations, it provides auditable stock tracking, purchase-order lifecycle workflows, automated low-stock alerts, and role-based access control enforced on both the backend API and React UI.

## 1. Project Overview

This system enables organizations to manage products, suppliers, storage locations, per-location inventory, purchase orders, and low-stock alerts from a unified REST API and React portal.

## 2. Problem Statement

Multi-location organizations often struggle with:
- Unsynchronized stock counts across warehouses and distribution centers.
- Race conditions causing negative stock during concurrent updates.
- Informal purchase-order approvals and duplicate inventory credits on receipt.
- Delayed visibility into out-of-stock or low-stock items.
- Lack of role separation between administrators, operations managers, and general staff.

## 3. Main Features

- **JWT Authentication & RBAC**: Bcrypt password hashing (cost 12), signed JWT access tokens, rate-limited auth endpoints, and three roles (`admin`, `manager`, `staff`) enforced on both API routes and React UI routes/navigation.
- **Admin User Management**: Protected `/api/v1/users` endpoints and UI for creating and managing `admin`, `manager`, and `staff` accounts (public registration is strictly restricted to `staff`).
- **Resource Management**: Paginated, searchable CRUD for Products, Suppliers, and Locations with soft-deactivation and referential-integrity delete guards.
- **Inventory & Aggregation**: Unique `{ product, location }` inventory records, atomic `add`/`remove`/`adjust` updates with `quantity >= 0` guards, and a single `$facet` aggregation pipeline for location-wise and product-wise summaries.
- **Purchase-Order Lifecycle**: Server-generated order numbers, server-calculated totals, conditional transitions (`draft → pending_approval → approved → shipped → received` / `cancelled`), and transactional/idempotent stock receipt.
- **Automated Low-Stock Alerts**: Partial-unique-indexed `StockAlert` records (`low` and `critical` severity), real-time sync on inventory/PO updates, auto-resolution on restock, and a `node-cron` background scheduler.
- **React Frontend (`client/`)**: Dedicated role dashboards (`/admin`, `/manager`, `/staff`), role-filtered sidebar navigation, responsive desktop/mobile layout, and interactive management views.

## 4. Technology Stack

- **Backend**: Node.js (>=20), Express 5, Mongoose 8, MongoDB Atlas, `node-cron`
- **Security**: `helmet`, `cors`, `hpp`, `express-mongo-sanitize`, `express-rate-limit`, `bcrypt`, `jsonwebtoken`, `express-validator`
- **Frontend**: React 19, Vite 6, React Router 7
- **Testing**: Jest 30, Supertest 7, `mongodb-memory-server`, Playwright (CDP UI tests)

## 5. Architecture

```mermaid
flowchart LR
  UI["React Frontend (client/)"] -->|"/api/v1 (JWT Bearer)"| Express["Express 5 API"]
  Postman["Postman Collection"] -->|"/api/v1 (JWT Bearer)"| Express
  Express --> Auth["JWT Auth & RBAC Middleware"]
  Auth --> Routes["REST Controllers & Validators"]
  Routes --> Services["stockAlertService"]
  Scheduler["node-cron Scheduler"] --> Services
  Routes --> MongoDB[("MongoDB Atlas / Mongoose")]
  Services --> MongoDB
```

## 6. Database Schema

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

Key collections & indexes:
- `User`: unique `email`, `role` enum (`admin`, `manager`, `staff`), `password` (`select: false`)
- `Product`: unique `SKU`, indexed `category`, `minimumStockLevel >= 0`
- `Supplier`: indexed `email`
- `Location`: active status & address validation
- `Inventory`: unique compound index `{ product: 1, location: 1 }`, `quantity >= 0`
- `PurchaseOrder`: unique `orderNumber`, `status` index, `expectedDeliveryDate >= orderDate` validator, embedded `items` & `statusHistory`
- `StockAlert`: partial unique index `{ product: 1, location: 1 }` where `status: 'active'`

## 7. API Endpoint Documentation

Full endpoint reference and Postman instructions are available in [docs/API_DOCUMENTATION.md](file:///c:/Project/inventory-supplier-api/docs/API_DOCUMENTATION.md).

Summary of base routes under `/api/v1`:
- `/health` — Service health check
- `/auth` — `POST /register`, `POST /login`, `GET /me`
- `/users` — `POST /`, `GET /`, `PATCH /:id` (Admin only)
- `/products`, `/suppliers`, `/locations` — Resource CRUD
- `/inventory` — CRUD, `PATCH /:id/quantity`, `GET /summary`, `GET /low-stock`
- `/purchase-orders` — CRUD + `submit`, `approve`, `ship`, `receive`, `cancel`
- `/alerts` — `GET /`, `GET /summary`, `GET /:id`

## 8. Role-Based Access Control

| Capability | Admin | Manager | Staff |
| --- | --- | --- | --- |
| Auth (`register`, `login`, `me`) | Yes | Yes | Yes |
| User management (`create`, `list`, `update`) | Yes | No | No |
| Products & Suppliers (`create`, `update`) | Yes | Yes | No |
| Products (`deactivate`) & Suppliers (`delete`) | Yes | No | No |
| Locations (`create`, `update`, `delete`) | Yes | No | No |
| Inventory (`create`, `quantity` update) | Yes | Yes | No |
| Purchase orders (`create`, `submit`, `ship`, `receive`, `cancel`) | Yes (all) | Yes (own orders) | No |
| Purchase orders (`approve`) | Yes | No | No |
| Read views (Catalog, Locations, Inventory, POs, Alerts) | Yes | Yes | Yes |

## 9. Installation & Environment Setup

```bash
# 1. Install backend dependencies
npm install

# 2. Install frontend dependencies
cd client
npm install
cd ..

# 3. Configure environment variables
Copy-Item .env.example .env
```

Environment variables (`.env`):

| Variable | Purpose | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment (`development`, `production`, `test`) | `development` |
| `PORT` | Backend HTTP port | `3000` |
| `MONGODB_URI` | MongoDB / Atlas connection string | — |
| `JWT_SECRET` | Secret key for signing JWTs | — |
| `JWT_EXPIRES_IN` | JWT expiration window | `1h` |
| `CORS_ORIGIN` | Allowed CORS origin | `*` |
| `STOCK_ALERT_CRON` | Cron schedule for stock alert checks | `*/15 * * * *` |
| `STOCK_ALERT_SCHEDULER_ENABLED` | Enable/disable cron scheduler | `true` |

### Development Seed Script

For local development/testing only, `scripts/seedTestUsers.js` idempotently seeds `admin`, `manager`, and `staff` accounts using passwords supplied via `SEED_ADMIN_PASSWORD`, `SEED_MANAGER_PASSWORD`, and `SEED_STAFF_PASSWORD` environment variables. It refuses to run outside `development`/`test` and never modifies existing users.

## 10. Running Backend & Frontend

```bash
# Backend API (http://localhost:3000)
npm run dev       # Development (nodemon)
npm start         # Production

# Frontend Portal (http://localhost:5173, proxies /api to :3000)
cd client
npm run dev       # Development (Vite)
npm run build     # Production build -> client/dist
```

## 11. Testing Instructions

```bash
# Run all Jest + Supertest backend suites
npm test

# Build frontend production bundle
cd client && npm run build
```

See [docs/TEST_REPORT.md](file:///c:/Project/inventory-supplier-api/docs/TEST_REPORT.md) for the full backend (50/50) and Playwright CDP UI (12/12) test results.

## 12. Screenshots

Organized screenshots are stored in `docs/screenshots/`:
- **Admin**: `docs/screenshots/admin/admin-dashboard-desktop.png`, `docs/screenshots/admin/users-desktop.png`
- **Manager**: `docs/screenshots/manager/manager-dashboard-desktop.png`
- **Staff**: `docs/screenshots/staff/staff-dashboard-desktop.png`
- **Inventory**: `docs/screenshots/inventory/inventory-desktop.png`
- **Purchase Orders**: `docs/screenshots/purchase-orders/purchase-orders-desktop.png`
- **Low-Stock Alerts**: `docs/screenshots/alerts/alerts-desktop.png`
- **Mobile (`390x844`)**: `docs/screenshots/mobile/admin-dashboard-mobile.png`, `docs/screenshots/mobile/login-mobile.png`
