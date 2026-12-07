# 0038: Phone codes go through Twilio Verify

- Status: accepted
- Date: 2026-12-05
- Decided by: Eric (selection researched and proposed by Claude)
- Settles: T-27
- Builds on: [claim-flow.md](../architecture/claim-flow.md) (codes to the shop's phone on record) and [decision 0012](0012-owners-set-shop-status.md) (closing for good confirmed through a second channel)

## Context

Claims and "closing for good" send a one-time code to a shop's phone on record. Until now codes were only written to the log. We compared providers on function, reliability and maintainability.

## Decision

**Twilio Verify**, behind the small interface in `apps/web/src/lib/phone.ts`, used when an instance sets `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID`.

- **Function:** codes by text (`sms`) or by a call that reads the code aloud (`call`). Many shops' numbers are landlines, so the claim and closing forms offer both. Twilio sends from its own managed, carrier-approved numbers, so as far as Twilio's pages show, an instance doesn't register a 10DLC brand and campaign of its own. Twilio's pages don't say this outright, so confirm it with Twilio when an instance signs up.
- **Reliability:** the most established provider, with fraud screening and carrier compliance handled by Verify.
- **Maintainability:** two REST calls (start a verification, check a code), with no SDK and no code storage on our side. It's also the provider other instances are most likely to know.
- **Cost:** about $0.05 per successful verification plus the channel fee (about $0.008 per US text, as of October 2026). Failed attempts don't pay the verification fee. At claim volumes, that's small.

Twilio makes, sends and checks the code. We still count attempts (five per code) and expiry, and a closing code still works only for the exact choices it was requested for.

Considered: **Telnyx Verify** (SMS, call and flash call, cheaper per verification, but its pricing page contradicted itself and it doesn't take our own codes) and **Vonage Verify** (similar features, pre-approved short codes). Either could replace Twilio behind the same interface later.

## Consequences

- Without Twilio settings, codes are written to the log (development) or kept in the test outbox (CI), as before.
- Each instance has its own Twilio account and Verify service; the home organization's isn't shared.
- Phone numbers are sent to Twilio only to deliver a code, which the privacy notice should say.
