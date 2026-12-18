# API documentation

Base URL: `http://localhost:4000/api`

Authenticated endpoints require `Authorization: Bearer <token>`.

## Login
`POST /auth/login`
```json
{"email":"merchant@orderlock.local","password":"OrderLock@Demo2026"}
```

## Create order
`POST /orders`
```json
{"customerName":"Asha Traders","description":"20 mobile accessories","amountRupees":18500}
```

## Simulate payment (DEMO ONLY)
`POST /payments/simulate`
```json
{"orderId":"ORD-EXAMPLE","amountRupees":18500,"transactionRef":"DEMO-TXN-123456"}
```
This is not a real bank/UPI event.

## Dispatch
`POST /orders/:id/dispatch`
Returns HTTP 409 unless order state is `PAID`.

## Dashboard
`GET /dashboard`

## Audit
`GET /audit`
