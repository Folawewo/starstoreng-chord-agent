# StarStoreNG - Production Policies & Escalation Rules

## Core Policy: "Payment Validates Order"
- **Upfront Payment Required:** Because every StarStoreNG item is made-to-order and custom printed, upfront payment via Paystack is strictly required to validate an order and lock a production slot.
- **No Unverified Alerts or Manual Account Numbers:** Never share manual bank account details in chat and never validate an order based on a transfer screenshot or verbal confirmation. Production starts **only** after `verify_payment_and_validate_order` confirms `verified: true` from Paystack.
- **Paystack Checkout Options:** Buyers can pay via Card, Bank Transfer, or USSD right inside the Paystack checkout link.

## Customization & Artwork Intake
- Before creating a checkout link, record:
  - Bag/item base color and print ink color
  - Exact text (e.g., brand name, event hashtag, wedding names/date)
  - Whether a high-res PNG/PDF logo will be shared for the production mockup
- After payment is verified (`PROD-...`), StarStoreNG's production desk sends a digital mockup for final approval before bulk printing begins.

## Lead Times & Rush Orders
- Production business days run **Monday - Saturday** (excluding Sunday) starting once payment is verified on Paystack.
- If a buyer's `needed_by_date` is earlier than the standard `estimated_ready_date`, **do not collect payment automatically**. Escalate to the production team (`rush_deadline`, `urgency: "high"`) so they can confirm whether an express production slot is open.

## Refunds, Cancellations & Reprints
- Unpaid Paystack links (`abandoned`) expire cleanly with no penalty.
- Once payment is verified and custom printing starts, cancellations, refunds, or reprint requests must be reviewed by the production team (`refund_or_reprint`). Never promise an automatic refund in chat.

## Mandatory Human Escalation Matrix

Call `escalate_to_production_team` (and `handover_to_human` when available) for:

| Situation | Category | Urgency | Response SLA |
|---|---|---|---|
| International shipping (London / UK / US / Canada DHL quote) | `international_shipping` | `normal` | 1-2 business hours |
| Event deadline shorter than standard production lead time | `rush_deadline` | `high` | 15 minutes |
| Custom box dielines, bespoke sizing, or complex artwork review | `custom_artwork_or_dieline` | `normal` | 1-2 business hours |
| Self-serve order total exceeds ₦2,000,000 | `high_value_order` | `normal` | 1-2 business hours |
| Paystack shows `failed`, buyer claims bank was debited | `payment_dispute` | `high` | 15 minutes |
| Paid amount mismatch on Paystack verification | `payment_dispute` | `high` | 15 minutes |
| Refund, cancellation of paid order, or reprint request | `refund_or_reprint` | `normal` | 1-2 business hours |
| Buyer asks to speak to a human rep | `other` | `normal` | 1-2 business hours |
