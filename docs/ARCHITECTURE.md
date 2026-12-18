# OrderLock architecture

## Design goal
Separate the merchant's order workflow from the source of payment evidence. The backend is authoritative for payment state and dispatch eligibility.

## Components
1. React merchant console: creates orders and displays state.
2. Express API: authenticates users and enforces business invariants.
3. SQLite database: stores merchants, orders, payment references and audit records.
4. Payment event adapter: currently a demo simulator; production adapter must implement the selected PSP's official webhook contract.
5. Dispatch gate: permits dispatch only when cumulative verified payment equals the order amount.

## Payment state machine
`PENDING -> PARTIALLY_PAID -> PAID -> DISPATCHED`

Invalid transitions:
- PENDING/PARTIALLY_PAID -> DISPATCHED
- PAID -> PAID with reused transaction reference
- DISPATCHED -> DISPATCHED again

## Trust boundaries
- Browser input is untrusted.
- Customer-supplied screenshots are untrusted.
- Payment-provider webhook is trusted only after provider-specific signature verification and replay checks.
- Database and server secrets are privileged assets.

## Production architecture improvements
- PostgreSQL with transactions and unique constraints.
- Dedicated webhook endpoint isolated from merchant-session routes.
- Provider event idempotency and timestamp/replay validation.
- Queue for asynchronous reconciliation.
- KMS/secret manager for secrets.
- Immutable external audit sink and monitoring.
- Role-based access for owner, cashier and dispatch staff.
