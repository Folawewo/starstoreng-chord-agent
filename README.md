# StarStoreNG WhatsApp Order Desk (Chord)

**Role Preference:** Forward-Deployed Engineering

## Problem Statement

StarStoreNG (`@starstoreng`) is a Lagos-based custom merchandise and packaging business selling branded tote bags, drawstring bags, pouches, T-shirts, business paper bags, and event souvenirs over Instagram and WhatsApp with no self-serve checkout. Right now, handling inquiries means manually quoting combinations of sizes, print add-ons (like handle printing), bulk quantity tiers, and delivery fees, then sharing bank details and checking transfer screenshots to enforce their "Payment validates order" rule. I built a Chord WhatsApp teammate (**StarStoreNG Order Desk**) backed by a custom TypeScript MCP server that quotes orders against live blank stock, checks production lead times against the buyer's event date, generates real Paystack Test Mode checkout links, and verifies payment directly against Paystack before validating production. I deliberately left out live artwork rendering, Paystack webhook push automation, and live courier booking so the exercise stays focused, verifiable, and safe in Paystack Test Mode using modeled sample pricing and test data.

## Live Deployment

- Live Production & Payment Ledger: https://starstoreng-chord-agent.vercel.app/
- MCP Streamable HTTP Endpoint: `https://starstoreng-chord-agent.vercel.app/mcp`
- Health Endpoint: https://starstoreng-chord-agent.vercel.app/health

## Architecture

- **Chord Skill Package (`skill/starstoreng-order-desk/`):** `SKILL.md` plus two reference files (`references/catalog_and_pricing.md` and `references/policies_and_production.md`) covering catalog rules, bulk tiers, production timelines, plain-text WhatsApp formatting, and escalation boundaries.
- **Custom MCP Server (`src/` + `api/`):** Stateless Streamable HTTP JSON-RPC 2.0 server in TypeScript (zero runtime dependencies, Bearer auth) exposing 5 tools:
  1. `quote_custom_order` - checks live blank stock, validates print add-ons (handle print / double-sided print), applies bulk discount tiers (10% / 18% / 25%), calculates Lagos/interstate delivery fees, and checks event-date lead-time feasibility.
  2. `create_order_and_payment_link` - re-validates stock, print options, and deadlines server-side, then calls Paystack `POST /transaction/initialize` (`STAR-*` reference with full customization metadata).
  3. `verify_payment_and_validate_order` - calls Paystack `GET /transaction/verify/{reference}`, verifies `status === "success"`, exact kobo amount, and `NGN` currency, handles `not_found`, `abandoned`, `failed`, `ongoing`, and `amount_mismatch`, and issues a Production Job ID (`PROD-*`) only on confirmed settlement.
  4. `get_order_status` - looks up orders by reference or customer phone from Paystack.
  5. `escalate_to_production_team` - logs structured escalation tickets (`ESC-*`) for international DHL shipping quotes, rush deadlines, orders over NGN 2,000,000, custom dielines, or debited-but-failed payment disputes.
- **Serverless State Reconciliation:** Because Vercel serverless functions are stateless, each order stores its structured line items in Paystack transaction metadata (`STAR-*`), and live blank stock is computed as `base_stock - sum(settled STAR-* quantities)`.
- **Test-Key Safety Guard:** `src/paystack.ts` blocks `sk_live_*` keys by default unless `ALLOW_LIVE_KEYS=true` is explicitly set.

## Running Locally

### 1. Install dev dependencies and run tests (offline mock mode)
```bash
npm install
npm test
```

### 2. Run the server locally
```bash
cp .env.example .env
# Add PAYSTACK_SECRET_KEY (sk_test_...) and MCP_AUTH_TOKEN to .env
npm start
```
- MCP endpoint: `http://localhost:3000/mcp`
- Production Ledger UI: `http://localhost:3000/`
- Health check: `http://localhost:3000/health`

### 3. Package the Chord skill ZIP
```bash
npm run zip-skill
```

### 4. Deploy to Vercel
```bash
npx vercel@latest --prod
# Set PAYSTACK_SECRET_KEY (sk_test_...) and MCP_AUTH_TOKEN in Vercel Production env vars
```

## Submission Docs

- Deployment field notes: `docs/FIELD_NOTES.md`
- Business owner go-live note: `docs/GO_LIVE_NOTE.md`

## How I Used AI Tools

I used Antigravity during this build to speed up boilerplate scaffolding (TypeScript MCP protocol handler, unit tests, and initial skill drafts) and to review Chord's MCP and Skills API docs. I drove all product decisions, chose the StarStoreNG workflow, configured Chord and Vercel myself, tested real Paystack Test Mode checkouts and edge cases live in `chat.tsglabs.dev`, fixed live issues I caught during testing (like Paystack rejecting `.test` fallback emails and the simulator rendering raw `**bold**`), and wrote the field notes from what I actually ran into.
