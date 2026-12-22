# API Documentation

Base URL: `/api/v1`

All protected endpoints require an `Authorization: Bearer <token>` header obtained from `POST /api/v1/auth/login`.

## 1. Health

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Returns service status, name, and runtime environment |

## 2. Authentication

Auth endpoints (`/register`, `/login`) are rate-limited to **20 requests per 15 minutes** per IP.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Registers a `staff` account (any submitted `role` is ignored) |
| `POST` | `/auth/login` | Public | Authenticates user and returns signed JWT + serialized user |
| `GET` | `/auth/me` | Authenticated | Returns the active authenticated user profile |

## 3. Admin User Management

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/users` | `admin` | Creates a user with `admin`, `manager`, or `staff` role |
| `GET` | `/users` | `admin` | Paginated user list with `role`, `isActive`, and `search` filters |
| `PATCH` | `/users/:id` | `admin` | Updates `role` or `isActive` (blocks self-deactivation) |

## 4. Products, Suppliers & Locations

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/products` | `admin`, `manager` | Create a product (unique uppercase `SKU`) |
| `GET` | `/products` | `admin`, `manager`, `staff` | Paginated list with `category`, `isActive`, `search` |
| `GET` | `/products/:id` | `admin`, `manager`, `staff` | Get product by ID |
| `PUT` | `/products/:id` | `admin`, `manager` | Update product details |
| `DELETE` | `/products/:id` | `admin` | Soft-deactivate product (`isActive: false`) |
| `POST` | `/suppliers` | `admin`, `manager` | Create a supplier |
| `GET` | `/suppliers` | `admin`, `manager`, `staff` | Paginated list with `isActive`, `search` |
| `GET` | `/suppliers/:id` | `admin`, `manager`, `staff` | Get supplier by ID |
| `PUT` | `/suppliers/:id` | `admin`, `manager` | Update supplier details |
| `DELETE` | `/suppliers/:id` | `admin` | Delete supplier (blocked with `409` if referenced by a PO) |
| `POST` | `/locations` | `admin` | Create a storage location |
| `GET` | `/locations` | `admin`, `manager`, `staff` | Paginated list with `isActive`, `search` |
| `GET` | `/locations/:id` | `admin`, `manager`, `staff` | Get location by ID |
| `PUT` | `/locations/:id` | `admin` | Update location details |
| `DELETE` | `/locations/:id` | `admin` | Delete location (blocked with `409` if referenced by Inventory or PO) |

## 5. Inventory & Aggregation

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/inventory` | `admin`, `manager` | Create unique `{ product, location }` inventory record |
| `GET` | `/inventory` | `admin`, `manager`, `staff` | Paginated list (`product`, `location`, `stockStatus`, `search`) |
| `GET` | `/inventory/summary` | `admin`, `manager`, `staff` | Single `$facet` aggregation returning totals, `byLocation`, `byProduct`, and `lowStockProductCount` |
| `GET` | `/inventory/low-stock` | `admin`, `manager`, `staff` | Aggregation returning per-location records where `quantity <= minimumStockLevel` |
| `GET` | `/inventory/:id` | `admin`, `manager`, `staff` | Get inventory record detail |
| `PATCH` | `/inventory/:id/quantity` | `admin`, `manager` | Atomic `add`, `remove`, or signed `adjust` with database-side `quantity >= 0` guard |

## 6. Purchase Orders

Managers may operate only on purchase orders they created; Admins may operate on all orders and exclusively hold approval permission.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/purchase-orders` | `admin`, `manager` | Create a `draft` PO with server-generated `orderNumber` and `totalAmount` |
| `GET` | `/purchase-orders` | `admin`, `manager`, `staff` | Paginated list (`status`, `supplier`, `location`, `search`) |
| `GET` | `/purchase-orders/:id` | `admin`, `manager`, `staff` | Get PO detail including `statusHistory` |
| `PATCH` | `/purchase-orders/:id/submit` | `admin`, `manager` (owner) | Transition `draft → pending_approval` |
| `PATCH` | `/purchase-orders/:id/approve` | `admin` | Transition `pending_approval → approved` |
| `PATCH` | `/purchase-orders/:id/ship` | `admin`, `manager` (owner) | Transition `approved → shipped` |
| `PATCH` | `/purchase-orders/:id/receive` | `admin`, `manager` (owner) | Transition `shipped → received`, credit inventory atomically, and sync stock alerts |
| `PATCH` | `/purchase-orders/:id/cancel` | `admin`, `manager` (owner) | Cancel `draft`, `pending_approval`, or `approved` PO with `reason` |

## 7. Stock Alerts

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/alerts` | `admin`, `manager`, `staff` | Paginated alerts (`product`, `location`, `severity`, `status`) |
| `GET` | `/alerts/summary` | `admin`, `manager`, `staff` | Counts `{ total, active, resolved, criticalActive, lowActive }` |
| `GET` | `/alerts/:id` | `admin`, `manager`, `staff` | Get stock alert detail |

## 8. Postman Collection Usage

1. Import `postman/Inventory-Supplier-API.postman_collection.json` and `postman/Inventory-Supplier-API.postman_environment.json` into Postman.
2. Select the **Inventory & Supplier API (Local)** environment.
3. Set `userEmail` and `userPassword` in your local Postman environment (never commit real passwords or tokens).
4. Run **Authentication → Login**; the post-response script stores `authToken` automatically for all Bearer-authenticated requests.
