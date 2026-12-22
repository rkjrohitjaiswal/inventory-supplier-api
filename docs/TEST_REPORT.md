# Test Report

This report clearly separates **newly executed** verification runs from **previously executed** verification runs.

## 1. Backend Automated Test Suite (Jest + Supertest + mongodb-memory-server)

- **Command**: `npm test` (`jest --runInBand`)
- **Status**: **PASS — 10 suites passed, 10 total | 50 tests passed, 50 total**
- **Coverage Areas**:
  - `tests/models.test.js`: Mongoose schema validation, indexes, and references
  - `tests/auth.test.js`: Staff registration, bcrypt hashing, JWT login, `/auth/me`, token expiry/inactive rejection
  - `tests/authorize.test.js`: Role authorization middleware unit tests
  - `tests/users.test.js`: Admin-only user creation (`admin`/`manager`/`staff`), `401`/`403` guards, role updates, self-deactivation guard, public register role protection
  - `tests/resources.test.js`: Products, Suppliers, Locations CRUD, pagination, filtering, RBAC, and referential-integrity delete guards
  - `tests/inventory.test.js`: Inventory creation, atomic updates, negative-stock prevention, `$facet` aggregation summary, low-stock detection
  - `tests/purchaseOrders.test.js`: PO lifecycle (`draft → pending_approval → approved → shipped → received` / `cancelled`), ownership rules, idempotent receipt
  - `tests/alerts.test.js`: `StockAlert` creation, severity (`low`/`critical`), auto-resolution, filters, scheduler suppression in test env
  - `tests/securityAndAudit.test.js`: NoSQL operator sanitization, mass-assignment prevention, pagination bounds, 10KB payload limit, 404 handler
  - `tests/health.test.js`: `/api/v1/health`

## 2. Frontend Production Build (Vite + React)

- **Command**: `cd client && npm run build`
- **Status**: **PASS** (`vite build`, 56 modules transformed, zero errors)

## 3. Live Playwright CDP UI Functional Tests (Previously Executed & Verified)

Executed over Chrome DevTools Protocol (`http://127.0.0.1:9222`) against the live React app (`http://localhost:5173`), Express backend (`http://localhost:3000`), and MongoDB Atlas using ephemeral dev-seeded accounts (`scripts/seedTestUsers.js`):

- **Status**: **PASS — 12/12 checks passed** (`PAGE_ERRORS=[]`, `SERVER_5XX_ERRORS=[]`)

| # | UI Test Case | Result |
| --- | --- | --- |
| 1 | Admin Login & Dashboard (`/admin`, `User Management` link visible) | **PASS** |
| 2 | Admin Cross-Role Route Protection (`/manager`, `/staff` → `/admin`) | **PASS** |
| 3 | Locations Create & List (`/locations`) | **PASS** |
| 4 | Products & Suppliers Create & List (`/catalog`) | **PASS** |
| 5 | Inventory CRUD & Atomic Stock Updates (`/inventory`, `+ Add` / `- Remove`) | **PASS** |
| 6 | Low-Stock Alerts Detection (`/alerts`) | **PASS** |
| 7 | Purchase Order Lifecycle (`draft → pending_approval → approved → shipped → received`) | **PASS** |
| 8 | Admin User Management (`/users`) | **PASS** |
| 9 | Admin Logout (`/login`) | **PASS** |
| 10 | Manager Dashboard & RBAC (`/manager`, `User Management` hidden, `/admin` & `/users` → `/manager`) | **PASS** |
| 11 | Staff Dashboard, RBAC & Read-Only UI (`/staff`, `Add Record` hidden, `/admin` → `/staff`) | **PASS** |
| 12 | Responsive Layout (`1280x800` desktop & `390x844` mobile, zero horizontal overflow) | **PASS** |
