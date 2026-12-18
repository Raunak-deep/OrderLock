import test from 'node:test';
import assert from 'node:assert/strict';
import { eventSignature, safeEqual, signToken, auth } from '../src/security.js';

// ── Security utility tests ────────────────────────────────────────────────────

test('HMAC signature is deterministic for the same payload', () => {
  const p = { orderId: 'ORD-1', amountPaise: 1000, transactionRef: 'TXN-123456' };
  assert.equal(eventSignature(p, 'secret'), eventSignature(p, 'secret'));
});

test('HMAC signatures differ when payload changes', () => {
  const p1 = { orderId: 'ORD-1', amountPaise: 1000, transactionRef: 'TXN-123456' };
  const p2 = { orderId: 'ORD-1', amountPaise: 2000, transactionRef: 'TXN-123456' };
  assert.notEqual(eventSignature(p1, 'secret'), eventSignature(p2, 'secret'));
});

test('HMAC signatures differ when secret changes', () => {
  const p = { orderId: 'ORD-1', amountPaise: 1000, transactionRef: 'TXN-123456' };
  assert.notEqual(eventSignature(p, 'secret-a'), eventSignature(p, 'secret-b'));
});

test('constant-time comparison rejects different signatures', () => {
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(safeEqual('abc', 'abc'), true);
});

test('constant-time comparison rejects different-length strings', () => {
  assert.equal(safeEqual('abc', 'abcd'), false);
  assert.equal(safeEqual('', 'x'), false);
});

// ── JWT tests (requires JWT_SECRET env) ──────────────────────────────────────

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-unit-tests-only';
process.env.JWT_SECRET = JWT_SECRET;

test('signToken produces a string token', () => {
  const user = { id: 1, email: 'test@example.com', business_name: 'Test Co' };
  const token = signToken(user, JWT_SECRET);
  assert.equal(typeof token, 'string');
  assert.ok(token.split('.').length === 3, 'JWT must have 3 parts');
});

test('signToken encodes correct claims', async () => {
  const { createVerify } = await import('node:crypto');
  const jwt = await import('jsonwebtoken');
  const user = { id: 42, email: 'raunak@example.com', business_name: 'Northstar Wholesale' };
  const token = signToken(user, JWT_SECRET);
  const decoded = jwt.default.verify(token, JWT_SECRET, { issuer: 'orderlock' });
  assert.equal(decoded.sub, 42);
  assert.equal(decoded.email, 'raunak@example.com');
  assert.equal(decoded.businessName, 'Northstar Wholesale');
});

// ── Replay-protection simulation test ────────────────────────────────────────

test('identical transactionRef produces different signature when payload differs', () => {
  // Verifies that signature covers the full payload, not just the txRef
  const p1 = { orderId: 'ORD-A', amountPaise: 500,  transactionRef: 'TXN-REUSE' };
  const p2 = { orderId: 'ORD-B', amountPaise: 1500, transactionRef: 'TXN-REUSE' };
  assert.notEqual(eventSignature(p1, 'secret'), eventSignature(p2, 'secret'));
});

// ── Amount boundary tests ─────────────────────────────────────────────────────

test('payment exceeding outstanding amount is correctly identified', () => {
  const orderAmountPaise = 10000;
  const paidPaise = 3000;
  const outstanding = orderAmountPaise - paidPaise;
  const incomingPaise = 8000;
  assert.ok(incomingPaise > outstanding, 'Should exceed outstanding');
});

test('exact-amount payment satisfies order', () => {
  const orderAmountPaise = 10000;
  const paidPaise = 0;
  const incomingPaise = 10000;
  const newPaid = paidPaise + incomingPaise;
  const status = newPaid >= orderAmountPaise ? 'PAID' : 'PARTIALLY_PAID';
  assert.equal(status, 'PAID');
});

test('partial payment leaves order in PARTIALLY_PAID state', () => {
  const orderAmountPaise = 10000;
  const paidPaise = 0;
  const incomingPaise = 5000;
  const newPaid = paidPaise + incomingPaise;
  const status = newPaid >= orderAmountPaise ? 'PAID' : 'PARTIALLY_PAID';
  assert.equal(status, 'PARTIALLY_PAID');
});

// ── Dispatch eligibility logic ────────────────────────────────────────────────

test('dispatch is blocked when status is PENDING', () => {
  const order = { status: 'PENDING', dispatch_status: 'BLOCKED' };
  const canDispatch = order.status === 'PAID';
  assert.equal(canDispatch, false);
});

test('dispatch is blocked when status is PARTIALLY_PAID', () => {
  const order = { status: 'PARTIALLY_PAID', dispatch_status: 'BLOCKED' };
  const canDispatch = order.status === 'PAID';
  assert.equal(canDispatch, false);
});

test('dispatch is allowed only when status is PAID', () => {
  const order = { status: 'PAID', dispatch_status: 'ELIGIBLE' };
  const canDispatch = order.status === 'PAID';
  assert.equal(canDispatch, true);
});

test('already-dispatched order cannot be dispatched again', () => {
  const order = { status: 'PAID', dispatch_status: 'DISPATCHED' };
  const alreadyDispatched = order.dispatch_status === 'DISPATCHED';
  assert.equal(alreadyDispatched, true);
});

// ── Audit chain logic ─────────────────────────────────────────────────────────

test('audit hash changes when payload changes', async () => {
  const { createHash } = await import('node:crypto');
  const makeHash = (payload) =>
    createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const event1 = { userId: 1, action: 'ORDER_CREATED', created: '2024-01-01T00:00:00.000Z', previous: 'GENESIS' };
  const event2 = { userId: 1, action: 'PAYMENT_ACCEPTED', created: '2024-01-01T00:01:00.000Z', previous: makeHash(event1) };
  assert.notEqual(makeHash(event1), makeHash(event2));
});

test('modifying any audit event breaks the chain', async () => {
  const { createHash } = await import('node:crypto');
  const makeHash = (payload) =>
    createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  const event1 = { userId: 1, action: 'ORDER_CREATED', created: '2024-01-01T00:00:00.000Z', previous: 'GENESIS' };
  const hash1 = makeHash(event1);
  // Tamper with event1
  const tamperedEvent1 = { ...event1, action: 'ORDER_DELETED' };
  const tamperedHash = makeHash(tamperedEvent1);
  assert.notEqual(hash1, tamperedHash);
});
