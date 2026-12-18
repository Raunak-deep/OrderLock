# OrderLock

**Secure Payment-to-Dispatch Verification Platform**

Presented by: **Raunak Deep** · Registration No: **24106107003** · Institution: **MIT Muzaffarpur**

Domain: Cybersecurity / Application Security / Secure Transaction Systems

---

## Overview

OrderLock is a backend-enforced payment verification system for small merchants and wholesalers. It connects order records to independently verified payment events and prevents goods from being dispatched until full payment has been confirmed server-side.

**The central principle:** A payment screenshot sent by a customer is not independent evidence. Screenshots can be forged, reused, or sent for the wrong amount. OrderLock replaces screenshot trust with server-side payment event verification.

---

## Problem Statement

Small merchants coordinating orders over messaging apps (WhatsApp, Telegram) face three risks:

| Risk | Description |
|------|-------------|
| Screenshot forgery | Any image editor can replicate a payment success screen |
| Screenshot reuse | A genuine past payment screenshot is forwarded for a new, unpaid order |
| Wrong amount | Screenshot shows full payment; actual transfer was for a different amount |

OrderLock addresses all three by enforcing payment verification at the API level — dispatch eligibility is never a client claim.

---

## Implemented Features

1. Secure merchant authentication (bcrypt + JWT)
2. Role-based and resource-level authorization (all orders scoped to `user_id`)
3. Order creation with unique IDs (`ORD-XXXXXXXX`)
4. Persistent order and payment records (SQLite with WAL mode)
5. Payment state machine (PENDING → PARTIALLY_PAID → PAID)
6. Payment-provider adapter architecture (ready for PSP webhook integration)
7. Server-side payment event verification
8. HMAC-SHA256 webhook signature validation
9. Replay protection and idempotent transaction reference processing
10. Duplicate transaction prevention (`provider_ref UNIQUE` constraint)
11. Backend-enforced dispatch eligibility (dispatch blocked until `status === PAID`)
12. Per-merchant SHA-256 hash-chained audit log
13. Zod schema validation on all POST endpoints
14. Rate limiting on authentication endpoint
15. Helmet HTTP security headers

---

## Technology Stack

| Component | Technology |
|-----------|-----------|
| Backend | Node.js 20, Express |
| Database | SQLite (better-sqlite3), WAL mode, FK constraints |
| Frontend | React 18, Vite |
| Authentication | JSON Web Tokens (jsonwebtoken), bcrypt (bcryptjs) |
| Input Validation | Zod |
| Security Headers | Helmet |
| Rate Limiting | express-rate-limit |
| Payment Signatures | HMAC-SHA256 (node:crypto) |
| Audit Hashing | SHA-256 hash chain (node:crypto) |

---

## Quick Start

### Backend (Windows PowerShell)

```powershell
cd server
# .env already configured if secrets are set
npm install
node src/seed.js        # creates demo merchant account
node src/index.js       # starts API on port 4000
```

### Backend (macOS / Linux)

```bash
cd server
cp .env.example .env
# Edit .env — replace placeholder secrets with long random values
npm install
node src/seed.js
node src/index.js
```

### Frontend

```bash
cd client
npm install
npm run dev             # starts Vite dev server on port 5173
```

---

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `JWT_SECRET` | Secret for signing JWTs | Yes |
| `DEMO_EVENT_SECRET` | HMAC secret for simulated payment events | Yes |
| `PORT` | API port (default: 4000) | No |
| `CLIENT_ORIGIN` | Frontend origin for CORS (default: http://localhost:5173) | No |
| `DATABASE_PATH` | SQLite file path (default: ./data/orderlock.db) | No |

The server validates that `JWT_SECRET` and `DEMO_EVENT_SECRET` are set on startup and exits immediately if either is missing.

---

## Demo Credentials

| Field | Value |
|-------|-------|
| Email | `raunak@gmail.com` |
| Password | `12` |

---

## Demo Workflow

1. Log in with the demo credentials.
2. Create an order (e.g. customer: Priya Sharma, ₹2,500, Cotton Fabric Roll).
3. Attempt dispatch before payment → server returns HTTP 409.
4. Use **Record Payment** to simulate a payment event.
5. Confirm order changes to `PAID` only after server-side verification.
6. Reuse the same transaction reference → `DUPLICATE_PAYMENT_REJECTED` (HTTP 409).
7. Submit an overpayment → HTTP 400.
8. Dispatch after full payment → `DISPATCHED`.
9. View the hash-chained audit trail.

---

## API Reference

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| GET | `/api/health` | — | Service health check |
| POST | `/api/auth/login` | — | Merchant login → JWT |
| GET | `/api/dashboard` | JWT | Order statistics |
| GET | `/api/orders` | JWT | List orders |
| POST | `/api/orders` | JWT | Create order |
| POST | `/api/payments/simulate` | JWT | Simulated payment event (sandbox only) |
| POST | `/api/orders/:id/dispatch` | JWT | Dispatch after verified payment |
| GET | `/api/audit` | JWT | Last 100 audit events |

---

## Database Schema

```sql
users        — id, email, password_hash, business_name, created_at
orders       — id, user_id, customer_name, description, amount_paise,
               paid_paise, status, dispatch_status, created_at
payments     — id, order_id, provider_ref (UNIQUE), amount_paise, status, received_at
audit_events — id, user_id, entity_type, entity_id, action, details_json,
               created_at, previous_hash, event_hash
```

All amounts are stored as integer paise (₹ × 100) to avoid floating-point rounding.

---

## Testing

### Unit Tests (17/17 passed)

```bash
cd server
node --test test/security.test.js
```

Covers: HMAC determinism, payload sensitivity, secret sensitivity, constant-time comparison, JWT signing, JWT claims, replay protection, payment state logic, dispatch eligibility, audit hash chain integrity, tamper detection.

### Workflow Tests (24/24 passed)

```bash
cd server
node workflow-test.js
```

Covers the full end-to-end API workflow including: auth, order creation, dispatch guard, partial payment, duplicate detection, overpayment rejection, full payment, dispatch authorization, double-dispatch prevention, audit trail, and dashboard stats.

**Last test run:** 2026-12-18T17:55:42.242Z — 24/24 passed. Results in `docs/test-results.json`.

---

## Security Design

| Control | Implementation |
|---------|----------------|
| Password storage | bcrypt hash (cost factor 12) |
| Session tokens | JWT, 8h expiry, issuer-pinned to `orderlock` |
| Auth rate limiting | 30 requests / 15 minutes on `/api/auth` |
| Authorization | JWT middleware on all protected routes; resources scoped to `user_id` |
| Input validation | Zod schema on all POST endpoints |
| SQL injection prevention | Parameterized queries via better-sqlite3 (`prepare().run()`) |
| Duplicate transactions | `provider_ref UNIQUE` DB constraint + pre-check |
| Overpayment prevention | Server-side amount vs outstanding balance check |
| Webhook signature | HMAC-SHA256 with constant-time comparison (`timingSafeEqual`) |
| Dispatch gate | Backend `status === 'PAID'` check — no client override possible |
| Audit integrity | Per-merchant SHA-256 hash chain (tamper evidence) |
| HTTP security | Helmet (CSP, HSTS, X-Frame-Options, etc.) |
| CORS | Origin-locked to `CLIENT_ORIGIN` env var |
| Secrets | Environment variables only — no hardcoded secrets |
| Auto-logout | Frontend forces re-login on any HTTP 401 response |

---

## Known Limitations

1. **Payment provider:** Simulated only. No connection to any bank, UPI, or PSP.
2. **HMAC check:** Structural placeholder in demo — in production, the signature must come from the PSP webhook HTTP header.
3. **JWT storage:** Currently in `localStorage` (XSS exposure). Production should use HttpOnly cookies.
4. **No HTTPS** in local setup — requires reverse proxy (nginx, Caddy) for production.
5. **SQLite** — suitable for prototyping; production would need a managed database with backup and failover.
6. **Single-user** — no multi-role support.

---

## Production Integration Checklist

Before handling real payments:

1. Select an authorized PSP and complete merchant onboarding.
2. Implement the PSP's official server-to-server webhook contract.
3. Read the PSP signature from the HTTP request header (not recomputed from the payload).
4. Add timestamp-based replay protection per the PSP's specification.
5. Replace `localStorage` JWT with HttpOnly cookies + CSRF tokens.
6. Add HTTPS via reverse proxy with a valid TLS certificate.
7. Implement secret management (not plain `.env` files).
8. Add monitoring, alerting, and structured logging.
9. Conduct a security review and penetration test.
10. Run a pilot with actual merchants and document failure handling.

---

## Project Structure

```
OrderLock/
├── client/
│   └── src/
│       ├── App.jsx           React merchant portal (login, dashboard, orders, payments, audit)
│       ├── main.jsx          React entry point
│       └── style.css         Enterprise dark theme
├── server/
│   ├── src/
│   │   ├── index.js          Express API (all routes)
│   │   ├── db.js             SQLite setup, schema, audit function
│   │   ├── security.js       JWT, HMAC, auth middleware
│   │   └── seed.js           Demo merchant account setup
│   ├── test/
│   │   └── security.test.js  17 unit tests
│   ├── workflow-test.js      24 end-to-end API tests
│   └── .env.example          Environment variable template
└── docs/
    ├── test-results.json     Last test run output
    ├── API.md                API documentation
    ├── ARCHITECTURE.md       Architecture notes
    ├── THREAT_MODEL.md       Threat model
    ├── TEST_PLAN.md          Test plan
    └── PROJECT_STRUCTURE.md  Project structure
```

---

## License

MIT. See `LICENSE`.
