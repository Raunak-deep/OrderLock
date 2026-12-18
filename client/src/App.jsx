import React, { useEffect, useState, useCallback } from 'react';
import {
  ShieldCheck, Package, Wallet, Truck, Plus, RefreshCw, LogOut,
  AlertTriangle, Activity, LockKeyhole, CheckCircle2, Clock3,
  ChevronRight, ShieldAlert, BarChart3
} from 'lucide-react';

const API = 'http://localhost:4000/api';
const money = p => `₹${(Number(p || 0) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('ol_token') || '');
  const [merchant, setMerchant] = useState(JSON.parse(localStorage.getItem('ol_merchant') || 'null'));
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState({});
  const [audit, setAudit] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [activeView, setActiveView] = useState('overview');
  const [login, setLogin] = useState({ email: '', password: '' });
  const [form, setForm] = useState({ customerName: '', description: '', amountRupees: '' });
  const [pay, setPay] = useState({ orderId: '', amountRupees: '', transactionRef: '' });

  // FIX: auto-logout on 401 — do not silently swallow expired session errors
  const logout = useCallback(() => {
    setToken('');
    setMerchant(null);
    localStorage.clear();
    setOrders([]);
    setStats({});
    setAudit([]);
  }, []);

  async function api(path, options = {}) {
    const r = await fetch(API + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(options.headers || {}),
      },
    });
    const d = await r.json();
    // FIX: expired/invalid JWT → force re-login immediately
    if (r.status === 401) { logout(); return; }
    if (!r.ok) throw Error(d.error || 'Request failed');
    return d;
  }

  async function refresh() {
    if (!token) return;
    try {
      const [o, s, a] = await Promise.all([api('/orders'), api('/dashboard'), api('/audit')]);
      if (o) setOrders(o);
      if (s) setStats(s.totals);
      if (a) setAudit(a);
    } catch (e) { setError(e.message); }
  }

  useEffect(() => { refresh(); }, [token]);

  useEffect(() => {
    if (!token) return;
    const applyHash = () => {
      const view = ['overview', 'orders', 'payments', 'audit'].includes(window.location.hash.slice(1))
        ? window.location.hash.slice(1) : 'overview';
      setActiveView(view);
      const timer = setTimeout(() => {
        document.getElementById(view)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return timer;
    };
    const timer = applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => { clearTimeout(timer); window.removeEventListener('hashchange', applyHash); };
  }, [token]);

  async function signIn(e) {
    e.preventDefault();
    setError('');
    try {
      const d = await fetch(API + '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(login),
      });
      const data = await d.json();
      if (!d.ok) throw Error(data.error || 'Login failed');
      setToken(data.token);
      setMerchant(data.merchant);
      localStorage.setItem('ol_token', data.token);
      localStorage.setItem('ol_merchant', JSON.stringify(data.merchant));
    } catch (e) { setError(e.message); }
  }

  function navigate(view) {
    setActiveView(view);
    window.location.hash = view;
    setTimeout(() => { document.getElementById(view)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
  }

  async function createOrder(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('/orders', { method: 'POST', body: JSON.stringify({ ...form, amountRupees: Number(form.amountRupees) }) });
      setForm({ customerName: '', description: '', amountRupees: '' });
      setShow(false);
      await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function simulate(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api('/payments/simulate', { method: 'POST', body: JSON.stringify({ ...pay, amountRupees: Number(pay.amountRupees) }) });
      setPay({ orderId: '', amountRupees: '', transactionRef: '' });
      await refresh();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  async function dispatch(id) {
    setError('');
    try { await api(`/orders/${id}/dispatch`, { method: 'POST' }); await refresh(); }
    catch (e) { setError(e.message); }
  }

  if (!token) return (
    <main className="loginWrap">
      <div className="loginCard">
        <div className="brand">
          <div className="logo"><ShieldCheck /></div>
          <div><b>ORDERLOCK</b><small>PAYMENT INTEGRITY PLATFORM</small></div>
        </div>
        <h1>Secure every dispatch.</h1>
        <p className="muted">Connect order records to verified payment evidence. Never rely on screenshots alone.</p>
        <form onSubmit={signIn}>
          <label>Email</label>
          <input value={login.email} onChange={e => setLogin({ ...login, email: e.target.value })} autoComplete="email" />
          <label>Password</label>
          <input type="password" value={login.password} onChange={e => setLogin({ ...login, password: e.target.value })} autoComplete="current-password" />
          <button className="primary full">Sign in</button>
        </form>
        <p className="demoNote">SECURE MERCHANT PORTAL</p>
        {error && <p className="error">{error}</p>}
      </div>
    </main>
  );

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo"><ShieldCheck /></div>
          <div><b>ORDERLOCK</b><small>MERCHANT SECURITY</small></div>
        </div>
        <button className={'nav ' + (activeView === 'overview' ? 'active' : '')} onClick={() => navigate('overview')}><Activity /> Overview</button>
        <button className={'nav ' + (activeView === 'orders' ? 'active' : '')} onClick={() => navigate('orders')}><Package /> Orders</button>
        <button className={'nav ' + (activeView === 'payments' ? 'active' : '')} onClick={() => navigate('payments')}><Wallet /> Payments</button>
        <button className={'nav ' + (activeView === 'audit' ? 'active' : '')} onClick={() => navigate('audit')}><LockKeyhole /> Audit trail</button>
        <div className="sideBottom">
          <div className="secure"><span className="dot" /> System operational</div>
          <button className="ghost" onClick={logout}><LogOut size={16} /> Sign out</button>
        </div>
      </aside>

      <main className="main" id="overview">
        <header>
          <div>
            <span className="eyebrow">MERCHANT WORKSPACE</span>
            <h1>Overview</h1>
            <p className="muted">{merchant?.businessName || 'Your business'}</p>
          </div>
          <div className="headerActions">
            <span className="demoPill"><ShieldAlert size={12} /> PAYMENT VERIFICATION SANDBOX</span>
            <button className="outline" onClick={refresh}><RefreshCw size={16} /> Refresh</button>
          </div>
        </header>

        {error && <div className="alert"><AlertTriangle size={18} />{error}<button onClick={() => setError('')}>×</button></div>}

        <div className="warning">
          <AlertTriangle size={18} />
          <div><b>Payment verification enforced:</b> Dispatch eligibility is set only after the full order amount is recorded and verified server-side. Screenshots are not accepted as proof.</div>
        </div>

        <section className="stats">
          <Stat icon={<Package />} label="Total orders" value={stats.orders || 0} />
          <Stat icon={<CheckCircle2 />} label="Paid orders" value={stats.paid || 0} />
          <Stat icon={<Clock3 />} label="Awaiting payment" value={stats.pending || 0} />
          <Stat icon={<Truck />} label="Dispatched" value={stats.dispatched || 0} />
        </section>

        <section className="panel" id="orders">
          <div className="panelHead">
            <div><h2>Order management</h2><p className="muted">Payment state controls dispatch eligibility.</p></div>
            <button className="primary" onClick={() => setShow(!show)}><Plus size={16} /> New order</button>
          </div>
          {show && (
            <form className="createForm" onSubmit={createOrder}>
              <input required placeholder="Customer name" value={form.customerName} onChange={e => setForm({ ...form, customerName: e.target.value })} />
              <input required placeholder="Product / order description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              <input required type="number" min="1" step=".01" placeholder="Amount (₹)" value={form.amountRupees} onChange={e => setForm({ ...form, amountRupees: e.target.value })} />
              <button className="primary" disabled={busy}>Create</button>
            </form>
          )}
          <div className="tableWrap">
            <table>
              <thead><tr><th>ORDER</th><th>CUSTOMER</th><th>AMOUNT</th><th>PAYMENT</th><th>DISPATCH</th><th>ACTION</th></tr></thead>
              <tbody>
                {orders.map(o => (
                  <tr key={o.id}>
                    <td><b>{o.id}</b><small>{new Date(o.created_at).toLocaleString()}</small></td>
                    <td>{o.customer_name}<small>{o.description}</small></td>
                    <td>{money(o.amount_paise)}<small>Received {money(o.paid_paise)}</small></td>
                    <td><span className={'status ' + (o.status === 'PAID' ? 'green' : o.status === 'PENDING' ? 'amber' : 'blue')}>{o.status.replace('_', ' ')}</span></td>
                    <td>{o.dispatch_status}</td>
                    <td>
                      {o.dispatch_status === 'DISPATCHED'
                        ? <span className="muted">Complete</span>
                        : <button className="smallBtn" disabled={o.status !== 'PAID'} onClick={() => dispatch(o.id)}>Dispatch</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!orders.length && <div className="empty">No orders yet. Create your first order to begin.</div>}
          </div>
        </section>

        <section className="lower" id="payments">
          <div className="panel">
            <div className="panelHead">
              <div><h2>Record payment</h2><p className="muted">Attach a verified payment record to an order. <b>[SIMULATION SANDBOX]</b></p></div>
              <Wallet />
            </div>
            <form className="stackForm" onSubmit={simulate}>
              <label>Order</label>
              <select required value={pay.orderId} onChange={e => {
                const o = orders.find(x => x.id === e.target.value);
                setPay({ ...pay, orderId: e.target.value, amountRupees: o ? ((o.amount_paise - o.paid_paise) / 100) : '' });
              }}>
                <option value="">Select an order</option>
                {orders.filter(o => o.status !== 'PAID').map(o => <option key={o.id} value={o.id}>{o.id} · {o.customer_name}</option>)}
              </select>
              <label>Payment amount (₹)</label>
              <input type="number" min="0.01" step=".01" required value={pay.amountRupees} onChange={e => setPay({ ...pay, amountRupees: e.target.value })} />
              <label>Transaction reference</label>
              <input required value={pay.transactionRef} onChange={e => setPay({ ...pay, transactionRef: e.target.value })} placeholder="e.g. TXN-20241218-001" />
              <button className="primary" disabled={busy}>Verify payment</button>
            </form>
          </div>

          <div className="panel" id="audit">
            <div className="panelHead">
              <div><h2>Recent security events</h2><p className="muted">Hash-chained audit records (SHA-256)</p></div>
              <LockKeyhole />
            </div>
            <div className="events">
              {audit.slice(0, 8).map(a => (
                <div className="event" key={a.id}>
                  <span className="eventDot" />
                  <div>
                    <b>{a.action.replaceAll('_', ' ')}</b>
                    <small>{a.entity_type} · {a.entity_id} · {new Date(a.created_at).toLocaleString()}</small>
                    <code>{a.event_hash.slice(0, 20)}…</code>
                  </div>
                </div>
              ))}
              {!audit.length && <p className="muted">No events recorded.</p>}
            </div>
          </div>
        </section>

        <footer>ORDERLOCK · Secure Payment-to-Dispatch Verification · <span style={{ color: '#f3c978' }}>SIMULATION SANDBOX — Not connected to any real payment provider</span></footer>
      </main>
    </div>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="stat">
      <div className="statIcon">{icon}</div>
      <div><small>{label}</small><strong>{value}</strong></div>
    </div>
  );
}
