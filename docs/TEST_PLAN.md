# OrderLock test plan

## Manual acceptance tests
1. Login with the seeded demo account; invalid password must return 401.
2. Create an order with a positive amount; zero/negative values must be rejected.
3. Attempt dispatch while PENDING; expect HTTP 409.
4. Simulate a partial payment; order becomes PARTIALLY_PAID and dispatch stays blocked.
5. Simulate the remaining amount using a new reference; order becomes PAID.
6. Dispatch the fully paid order; expect DISPATCHED.
7. Attempt a second dispatch; expect HTTP 409.
8. Reuse a transaction reference on another order; expect HTTP 409.
9. Inspect `/api/audit` and confirm the key actions have audit records.

## Automated tests
Run `npm test` in `server/` after installing dependencies.

## Production security tests still required
- Provider-specific webhook signature test vectors.
- Timestamp/replay-window enforcement.
- Concurrent duplicate webhook delivery and database transaction tests.
- Authorization tests for merchant isolation and staff roles.
- Audit-chain verification utility and external immutable log export.
- Dependency scanning, SAST, DAST and penetration testing.
