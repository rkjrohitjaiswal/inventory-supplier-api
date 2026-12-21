# API Submission Screenshot Checklist

Capture these screenshots against a running local or staging instance using Postman and the terminal:

- [ ] Successful health endpoint (`GET /api/v1/health`)
- [ ] Successful user login (`POST /api/v1/auth/login` returning JWT)
- [ ] Admin authentication (`GET /api/v1/auth/me` with Admin Bearer token)
- [ ] Product creation (`POST /api/v1/products`)
- [ ] Supplier creation (`POST /api/v1/suppliers`)
- [ ] Location creation (`POST /api/v1/locations`)
- [ ] Inventory creation (`POST /api/v1/inventory`)
- [ ] Location-wise stock summary (`GET /api/v1/inventory/summary`)
- [ ] Low-stock detection (`GET /api/v1/inventory/low-stock`)
- [ ] Purchase-order creation (`POST /api/v1/purchase-orders`)
- [ ] Purchase-order approval (`PATCH /api/v1/purchase-orders/:id/approve`)
- [ ] Purchase-order receipt (`PATCH /api/v1/purchase-orders/:id/receive`)
- [ ] Inventory updated after receipt (`GET /api/v1/inventory/:id`)
- [ ] Stock alert generation (`GET /api/v1/alerts` and `GET /api/v1/alerts/summary`)
- [ ] Automated test results (`npm test` terminal output showing 9 suites, 46 tests passing)
