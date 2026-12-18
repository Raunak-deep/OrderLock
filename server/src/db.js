import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
dotenv.config();
const dbPath = process.env.DATABASE_PATH || './data/orderlock.db';
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, business_name TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
 id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, customer_name TEXT NOT NULL,
 description TEXT NOT NULL, amount_paise INTEGER NOT NULL CHECK(amount_paise > 0),
 paid_paise INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING',
 dispatch_status TEXT NOT NULL DEFAULT 'BLOCKED', created_at TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS payments (
 id TEXT PRIMARY KEY, order_id TEXT NOT NULL, provider_ref TEXT UNIQUE NOT NULL,
 amount_paise INTEGER NOT NULL, status TEXT NOT NULL, received_at TEXT NOT NULL,
 FOREIGN KEY(order_id) REFERENCES orders(id)
);
CREATE TABLE IF NOT EXISTS audit_events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, entity_type TEXT NOT NULL,
 entity_id TEXT NOT NULL, action TEXT NOT NULL, details_json TEXT NOT NULL,
 created_at TEXT NOT NULL, previous_hash TEXT NOT NULL, event_hash TEXT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id)
);
`);
export function now(){ return new Date().toISOString(); }
export function audit(userId, entityType, entityId, action, details={}) {
 // FIX: scope the previous-hash lookup to this user so each merchant has an independent verifiable chain.
 const last = db.prepare('SELECT event_hash FROM audit_events WHERE user_id=? ORDER BY id DESC LIMIT 1').get(userId);
 const previous = last?.event_hash || 'GENESIS';
 const created = now();
 const payload = JSON.stringify({userId,entityType,entityId,action,details,created,previous});
 // Hash chaining provides tamper evidence, not immutable storage against a privileged DB attacker.
 const hash = createHash('sha256').update(payload).digest('hex');
 db.prepare(`INSERT INTO audit_events
 (user_id,entity_type,entity_id,action,details_json,created_at,previous_hash,event_hash)
 VALUES (?,?,?,?,?,?,?,?)`).run(userId,entityType,entityId,action,JSON.stringify(details),created,previous,hash);
}
