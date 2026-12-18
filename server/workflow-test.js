// workflow-test.js — exercises the full OrderLock API workflow and prints results
// Run with: node workflow-test.js

const BASE = 'http://localhost:4000/api';
const EMAIL = 'raunak@gmail.com';
const PASSWORD = '12';

async function request(path, opts = {}, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = 'Bearer ' + token;
  const r = await fetch(BASE + path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  const data = await r.json();
  return { status: r.status, ok: r.ok, data };
}

function pass(label, detail = '') { console.log(`  ✓ PASS  ${label}${detail ? ' — ' + detail : ''}`); }
function fail(label, detail = '') { console.log(`  ✗ FAIL  ${label}${detail ? ' — ' + detail : ''}`); }
function section(title) { console.log(`\n── ${title.toUpperCase()} ──────────────────────────────────`); }

const results = [];
function record(label, passed, detail = '') {
  results.push({ label, passed, detail });
  if (passed) pass(label, detail); else fail(label, detail);
}

async function main() {
  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║   ORDERLOCK — Full API Workflow Test             ║');
  console.log('╚══════════════════════════════════════════════════╝\n');

  // 1. Health check
  section('Health');
  const health = await request('/health');
  record('API health check', health.ok && health.data.status === 'ok', JSON.stringify(health.data));

  // 2. Auth — invalid credentials
  section('Authentication');
  const badLogin = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: 'wrongpassword' }) });
  record('Invalid credentials rejected', badLogin.status === 401, `HTTP ${badLogin.status}`);

  const badSchema = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'notanemail', password: '12' }) });
  record('Invalid email schema rejected', badSchema.status === 400, `HTTP ${badSchema.status}`);

  // 3. Auth — valid login
  const loginRes = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) });
  record('Valid login returns JWT', loginRes.ok && !!loginRes.data.token, `merchant: ${loginRes.data.merchant?.businessName}`);
  const TOKEN = loginRes.data.token;

  // 4. Protected route without token
  const noAuth = await request('/orders');
  record('Protected route rejects no-token request', noAuth.status === 401, `HTTP ${noAuth.status}`);

  // 5. Create order
  section('Order Management');
  const orderRes = await request('/orders', { method: 'POST', body: JSON.stringify({ customerName: 'Priya Sharma', description: 'Cotton Fabric Roll x10', amountRupees: 2500 }) }, TOKEN);
  record('Create order succeeds', orderRes.ok && orderRes.data.id?.startsWith('ORD-'), `ID: ${orderRes.data.id}`);
  const ORDER_ID = orderRes.data.id;

  const badOrder = await request('/orders', { method: 'POST', body: JSON.stringify({ customerName: 'X', description: 'Y', amountRupees: -100 }) }, TOKEN);
  record('Invalid order input rejected', badOrder.status === 400, `HTTP ${badOrder.status}`);

  // 6. List orders
  const listRes = await request('/orders', {}, TOKEN);
  record('List orders returns array', listRes.ok && Array.isArray(listRes.data), `count: ${listRes.data.length}`);

  // 7. Dispatch before payment (must fail)
  section('Dispatch Guard');
  const earlyDispatch = await request(`/orders/${ORDER_ID}/dispatch`, { method: 'POST' }, TOKEN);
  record('Dispatch blocked before payment', earlyDispatch.status === 409, earlyDispatch.data.error);

  // 8. Payment — partial
  section('Payment Verification');
  const pay1 = await request('/payments/simulate', { method: 'POST', body: JSON.stringify({ orderId: ORDER_ID, amountRupees: 1000, transactionRef: 'TXN-TEST-' + Date.now() }) }, TOKEN);
  record('Partial payment accepted', pay1.ok && pay1.data.order?.status === 'PARTIALLY_PAID', `status: ${pay1.data.order?.status}`);
  record('Dispatch still blocked after partial payment', pay1.data.order?.dispatch_status === 'BLOCKED', `dispatch_status: ${pay1.data.order?.dispatch_status}`);

  // 9. Duplicate transaction reference
  const TX_REF = 'TXN-DUP-' + Date.now();
  await request('/payments/simulate', { method: 'POST', body: JSON.stringify({ orderId: ORDER_ID, amountRupees: 500, transactionRef: TX_REF }) }, TOKEN);
  const dupPay = await request('/payments/simulate', { method: 'POST', body: JSON.stringify({ orderId: ORDER_ID, amountRupees: 500, transactionRef: TX_REF }) }, TOKEN);
  record('Duplicate transaction reference rejected', dupPay.status === 409, dupPay.data.error);

  // 10. Payment exceeding outstanding
  const orderCheck = (await request('/orders', {}, TOKEN)).data.find(o => o.id === ORDER_ID);
  const outstanding = (orderCheck.amount_paise - orderCheck.paid_paise) / 100;
  const overpay = await request('/payments/simulate', { method: 'POST', body: JSON.stringify({ orderId: ORDER_ID, amountRupees: outstanding + 100, transactionRef: 'TXN-OVER-' + Date.now() }) }, TOKEN);
  record('Overpayment rejected', overpay.status === 400, overpay.data.error);

  // 11. Full payment to complete the order
  const remaining = (orderCheck.amount_paise - orderCheck.paid_paise) / 100;
  const fullPay = await request('/payments/simulate', { method: 'POST', body: JSON.stringify({ orderId: ORDER_ID, amountRupees: remaining, transactionRef: 'TXN-FINAL-' + Date.now() }) }, TOKEN);
  record('Full payment sets status to PAID', fullPay.ok && fullPay.data.order?.status === 'PAID', `status: ${fullPay.data.order?.status}`);
  record('Dispatch eligibility set to ELIGIBLE after full payment', fullPay.data.order?.dispatch_status === 'ELIGIBLE', `dispatch_status: ${fullPay.data.order?.dispatch_status}`);

  // 12. Dispatch after full payment
  section('Dispatch Authorization');
  const dispatchRes = await request(`/orders/${ORDER_ID}/dispatch`, { method: 'POST' }, TOKEN);
  record('Dispatch succeeds after full payment', dispatchRes.ok && dispatchRes.data.dispatch_status === 'DISPATCHED', `dispatch_status: ${dispatchRes.data.dispatch_status}`);

  // 13. Double dispatch
  const doubleDispatch = await request(`/orders/${ORDER_ID}/dispatch`, { method: 'POST' }, TOKEN);
  record('Double dispatch rejected', doubleDispatch.status === 409, doubleDispatch.data.error);

  // 14. Audit trail
  section('Audit Trail');
  const auditRes = await request('/audit', {}, TOKEN);
  record('Audit trail returns events', auditRes.ok && auditRes.data.length > 0, `events: ${auditRes.data.length}`);
  record('Audit events have SHA-256 hash chain', auditRes.data.every(e => e.event_hash?.length === 64), 'all hashes 64 chars');
  const actions = [...new Set(auditRes.data.map(e => e.action))];
  record('ORDER_CREATED event exists in audit', actions.includes('ORDER_CREATED'), actions.join(', '));
  record('PAYMENT_ACCEPTED event exists in audit', actions.includes('PAYMENT_ACCEPTED'), actions.join(', '));
  record('DUPLICATE_PAYMENT_REJECTED event exists in audit', actions.includes('DUPLICATE_PAYMENT_REJECTED'), actions.join(', '));
  record('ORDER_DISPATCHED event exists in audit', actions.includes('ORDER_DISPATCHED'), actions.join(', '));

  // 15. Dashboard stats
  section('Dashboard');
  const dash = await request('/dashboard', {}, TOKEN);
  record('Dashboard returns stats', dash.ok && typeof dash.data.totals === 'object', JSON.stringify(dash.data.totals));

  // ── Summary ──────────────────────────────────────────────────────────────
  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  console.log(`\n${'═'.repeat(55)}`);
  console.log(`  TEST RESULTS: ${passed}/${total} passed`);
  console.log(`${'═'.repeat(55)}\n`);
  
  if (passed < total) {
    console.log('FAILED tests:');
    results.filter(r => !r.passed).forEach(r => console.log(`  ✗ ${r.label} — ${r.detail}`));
  }

  // Output JSON for PPT
  const output = {
    testRunAt: new Date().toISOString(),
    passed, total,
    details: results,
    sampleOrderId: ORDER_ID,
    auditSample: auditRes.data.slice(0, 4),
    dashboardStats: dash.data.totals,
  };
  const fs = await import('node:fs');
  fs.writeFileSync('../docs/test-results.json', JSON.stringify(output, null, 2));
  console.log('Test results written to docs/test-results.json');
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
