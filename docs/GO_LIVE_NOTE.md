# Go-Live Note - StarStoreNG Order Desk

**Prepared for:** Owner / Operations Lead, StarStoreNG (`@starstoreng`)

### What This Agent Does
- **Instant Custom Quotes:** Quotes tote bags (Medium and Large, with or without handle printing), drawstring bags, skincare pouches, branded T-shirts, A4 paper bags, and personalized journal and pen sets using your bulk discount tiers, current blank stock, and Lagos or interstate delivery fees.
- **Deadline Checks:** Checks each buyer's event date against Mon-Sat production lead times and flags rush requests before taking payment.
- **Paystack Checkout & "Payment Validates Order":** Generates a Paystack checkout link (`STAR-*`) and verifies settlement directly with Paystack (matching exact Naira amount and `NGN` currency) before issuing a Production Job ID (`PROD-*`). It never starts production based on transfer screenshots or verbal claims.
- **Production Escalations:** Logs an escalation ticket (`ESC-*`) for international DHL shipping quotes (e.g., London/UK), rush deadlines, custom packaging dielines, orders above NGN 2,000,000, refunds/reprints, or payment disputes.

### What It Does Not Do
- Does not share manual bank account numbers or approve pay-on-delivery.
- Does not approve rush production slots, international freight quotes, or refunds without your team.
- Does not approve final artwork - your studio still sends a digital mockup after payment validation before printing starts.

### What Must Be True Before Going Live for Real Customers
1. **Replace Sample Catalog With Real Studio Data:** Update `src/catalog.ts` (or connect your studio Google Sheet / inventory tracker) with current pricing, blank counts, and short checkout stock holds so the last blanks are not oversold.
2. **Switch to Live Paystack Keys & Add a Webhook:** Swap `sk_test_*` for StarStoreNG's live Paystack Secret Key (`sk_live_*`), set `ALLOW_LIVE_KEYS=true`, and enable a signed Paystack `charge.success` webhook so paid orders automatically notify production even if a buyer does not message back after paying.
3. **Connect Your Official WhatsApp Business Number:** Move from the Chord WhatsApp Simulator (`chat.tsglabs.dev`) to StarStoreNG's verified WhatsApp Business number under Chord `Admin -> Channels & Tools`.
4. **Payment Failures & Alerting:** If a customer's card or transfer fails on Paystack, the agent refuses to start production and offers a fresh checkout link. If the customer says their bank was debited despite a failed status, the agent raises a high-urgency ticket (`payment_dispute`) - connect Chord's **Escalation Notifications** (`conversation.escalated` webhook or email) to your studio lead so payment disputes are checked on the Paystack Dashboard within 15 minutes.
5. **Gradual Rollout:** Test on inbound event/corporate inquiries for Week 1 while checking Chord's conversation history daily before switching all Instagram bio traffic to it.
