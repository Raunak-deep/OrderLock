# Threat model

## Assets
- Order integrity
- Payment state and provider transaction identifiers
- Merchant credentials and session tokens
- Dispatch authorization
- Audit evidence and customer/order data

## Adversaries
- Customer submitting a forged payment screenshot
- Attacker replaying a previously used transaction reference
- Compromised merchant account
- Malicious or mistaken employee
- Attacker tampering with client-side requests

## Threats and controls
| Threat | Control in MVP | Residual risk / production work |
|---|---|---|
| Fake screenshot | Screenshots never change payment state | Integrate official PSP evidence |
| Duplicate transaction | Unique provider_ref constraint | Provider-specific idempotency |
| Client changes paid flag | Backend ignores client status fields | Add authorization and integration tests |
| Premature dispatch | Server enforces PAID state | Role-based dispatch approval |
| Password guessing | Rate limit + bcrypt | MFA, lockout policy, monitoring |
| Token theft | Short-lived JWT, HTTPS required in production | Secure HttpOnly cookie strategy |
| Audit alteration | Hash-chained events | External immutable storage; chain verification |
| Excessive request body | JSON body limit | API gateway/WAF and schema validation |

## Security limitations
- Demo simulator signs its own generated event; it is not a real payment provider.
- Hash chaining detects many forms of alteration but does not prevent a privileged attacker from rewriting the entire database and recomputing hashes.
- JWT is stored in browser localStorage for prototype simplicity. Production should prefer secure, HttpOnly, SameSite cookies and CSRF protections where applicable.
- No production claim is made until independent testing and a real PSP integration are complete.
