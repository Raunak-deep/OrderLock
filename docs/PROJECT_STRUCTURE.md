# Project structure

```text
OrderLock/
├── client/
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.jsx          # Merchant UI and demo workflow
│       ├── main.jsx         # React entry point
│       └── style.css        # Responsive application styling
├── server/
│   ├── .env.example
│   ├── package.json
│   ├── src/
│   │   ├── db.js            # SQLite schema and audit chain
│   │   ├── index.js         # REST API and business rules
│   │   ├── security.js      # JWT, HMAC and constant-time compare
│   │   └── seed.js          # Demo merchant
│   └── test/
│       └── security.test.js # HMAC helper tests
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── THREAT_MODEL.md
│   └── PROJECT_STRUCTURE.md
├── README.md
├── LICENSE
└── .gitignore
```

## Important files
- `server/src/index.js`: server-side order/payment/dispatch policy enforcement.
- `server/src/db.js`: persistent data model and tamper-evident audit event chain.
- `server/src/security.js`: authentication and signature helpers.
- `client/src/App.jsx`: merchant workflow UI.
- `docs/THREAT_MODEL.md`: security boundaries, threats and mitigations.
