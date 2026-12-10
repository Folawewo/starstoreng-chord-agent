import type { IncomingMessage, ServerResponse } from "node:http";
export default async function handler(_req: IncomingMessage, res: ServerResponse): Promise<void> {
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>StarStoreNG - Live Production & Paystack Validation Ledger</title>
  <style>
    :root {
      --bg: #0c0f14;
      --card: #141923;
      --border: #242c3b;
      --text: #eef2f8;
      --muted: #8b95a7;
      --green: #22c55e;
      --amber: #f59e0b;
      --red: #ef4444;
      --blue: #38bdf8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 28px;
      line-height: 1.45;
    }
    .wrap { max-width: 1160px; margin: 0 auto; }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 24px;
      padding-bottom: 16px;
      border-bottom: 1px solid var(--border);
    }
    h1 { margin: 0; font-size: 22px; font-weight: 600; }
    .sub { color: var(--muted); font-size: 13px; margin-top: 4px; }
    .btn {
      background: #1e293b;
      color: var(--text);
      border: 1px solid var(--border);
      padding: 8px 14px;
      border-radius: 8px;
      font-size: 13px;
      cursor: pointer;
    }
    .btn:hover { background: #263348; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-bottom: 22px;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
      margin-bottom: 18px;
      overflow-x: auto;
    }
    .kpi-label { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; }
    .kpi-val { font-size: 24px; font-weight: 600; margin-top: 6px; }
    h2 { margin: 0 0 12px 0; font-size: 15px; font-weight: 600; color: #dbe4f3; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 500; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }
    .pill-green { background: rgba(34,197,94,0.16); color: var(--green); }
    .pill-amber { background: rgba(245,158,11,0.16); color: var(--amber); }
    .pill-red { background: rgba(239,68,68,0.16); color: var(--red); }
    .pill-blue { background: rgba(56,189,248,0.16); color: var(--blue); }
    code { background: #0f141d; padding: 2px 6px; border-radius: 5px; font-size: 12px; color: #93c5fd; }
    .muted { color: var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>StarStoreNG (@starstoreng) - Live Production & Payment Ledger</h1>
        <div class="sub">Chord MCP Server (<code>POST /mcp</code>) · Policy: <strong>Payment validates order</strong> · Reconciled live against Paystack Test Mode</div>
      </div>
      <div>
        <button class="btn" onclick="loadState()">Refresh Now</button>
      </div>
    </header>

    <div class="grid">
      <div class="card">
        <div class="kpi-label">Paystack Mode</div>
        <div class="kpi-val" id="kpi-mode">Loading...</div>
      </div>
      <div class="card">
        <div class="kpi-label">Production-Validated Orders</div>
        <div class="kpi-val" id="kpi-paid">-</div>
      </div>
      <div class="card">
        <div class="kpi-label">Validated Order Volume</div>
        <div class="kpi-val" id="kpi-vol">-</div>
      </div>
      <div class="card">
        <div class="kpi-label">Unpaid / Failed Attempts</div>
        <div class="kpi-val" id="kpi-pending">-</div>
      </div>
    </div>

    <div class="card">
      <h2>Live Blank Stock (Studio Stock - Validated Paystack Orders)</h2>
      <table>
        <thead>
          <tr>
            <th>SKU</th>
            <th>Custom Item</th>
            <th>Base Price</th>
            <th>MOQ</th>
            <th>Allocated</th>
            <th>Available Blanks</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody id="inv-body"><tr><td colspan="7" class="muted">Loading inventory...</td></tr></tbody>
      </table>
    </div>

    <div class="card">
      <h2>Custom Orders Queue (Paystack Test Ledger)</h2>
      <table>
        <thead>
          <tr>
            <th>Reference</th>
            <th>Brand / Event</th>
            <th>Items & Print Spec</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Ready Date</th>
            <th>Gateway Response</th>
          </tr>
        </thead>
        <tbody id="orders-body"><tr><td colspan="7" class="muted">Loading Paystack orders...</td></tr></tbody>
      </table>
    </div>

    <div class="card">
      <h2>Production Team Escalations</h2>
      <table>
        <thead>
          <tr>
            <th>Ticket</th>
            <th>Category</th>
            <th>Customer</th>
            <th>Urgency</th>
            <th>Summary</th>
          </tr>
        </thead>
        <tbody id="esc-body"><tr><td colspan="5" class="muted">No escalations logged yet.</td></tr></tbody>
      </table>
    </div>
  </div>

  <script>
    const fmtNgn = (n) => "₦" + Number(n || 0).toLocaleString("en-NG");
    const statusPill = (prodStatus, payStatus) => {
      if (prodStatus === "PRODUCTION_VALIDATED") return '<span class="pill pill-green">PRODUCTION VALIDATED</span>';
      if (prodStatus === "AWAITING_PAYMENT") return '<span class="pill pill-amber">AWAITING PAYMENT</span>';
      if (prodStatus === "PAYMENT_FAILED") return '<span class="pill pill-red">PAYMENT FAILED</span>';
      return '<span class="pill pill-blue">' + String(payStatus || "PENDING").toUpperCase() + '</span>';
    };

    async function loadState() {
      try {
        const res = await fetch("/state");
        const data = await res.json();

        document.getElementById("kpi-mode").textContent = data.paystack_mode || "unknown";
        const orders = data.orders || [];
        const paid = orders.filter((o) => o.production_status === "PRODUCTION_VALIDATED");
        const nonPaid = orders.filter((o) => o.production_status !== "PRODUCTION_VALIDATED");
        const vol = paid.reduce((sum, o) => sum + Number(o.amount_ngn || 0), 0);

        document.getElementById("kpi-paid").textContent = String(paid.length);
        document.getElementById("kpi-vol").textContent = fmtNgn(vol);
        document.getElementById("kpi-pending").textContent = String(nonPaid.length);

        const invItems = data.inventory?.items || [];
        document.getElementById("inv-body").innerHTML = invItems.map((p) => {
          const pill = p.available_units === 0
            ? '<span class="pill pill-red">OUT OF STOCK</span>'
            : p.available_units <= 40
              ? '<span class="pill pill-amber">LOW STOCK</span>'
              : '<span class="pill pill-green">IN STOCK</span>';
          return "<tr>"
            + "<td><code>" + p.sku + "</code></td>"
            + "<td>" + p.name + "</td>"
            + "<td>" + fmtNgn(p.base_price_ngn) + "</td>"
            + "<td>" + p.moq + " pcs</td>"
            + "<td>" + p.sold_units + "</td>"
            + "<td><strong>" + p.available_units + "</strong> / " + p.base_stock_units + "</td>"
            + "<td>" + pill + "</td>"
            + "</tr>";
        }).join("");

        if (data.orders_error) {
          document.getElementById("orders-body").innerHTML =
            '<tr><td colspan="7" class="muted">Paystack notice: ' + data.orders_error.message + '</td></tr>';
        } else if (orders.length === 0) {
          document.getElementById("orders-body").innerHTML =
            '<tr><td colspan="7" class="muted">No STAR-* orders yet. Place a test order in WhatsApp Simulator!</td></tr>';
        } else {
          document.getElementById("orders-body").innerHTML = orders.map((o) => {
            const itemsTxt = (o.items || []).map((i) => {
              const opts = [i.handle_print ? "+handle" : "", i.double_sided_print ? "+2-side" : ""].filter(Boolean).join(" ");
              return i.quantity + "x " + i.sku + (opts ? " (" + opts + ")" : "");
            }).join(", ") || "-";
            return "<tr>"
              + "<td><code>" + o.order_reference + "</code></td>"
              + "<td>" + (o.event_or_brand || o.customer_name || "-") + "</td>"
              + "<td>" + itemsTxt + "</td>"
              + "<td>" + fmtNgn(o.amount_ngn) + "</td>"
              + "<td>" + statusPill(o.production_status, o.status) + "</td>"
              + "<td>" + (o.estimated_production_ready_date || "-") + "</td>"
              + "<td class='muted'>" + (o.gateway_response || "-") + "</td>"
              + "</tr>";
          }).join("");
        }

        const escs = data.escalations || [];
        if (escs.length === 0) {
          document.getElementById("esc-body").innerHTML =
            '<tr><td colspan="5" class="muted">No escalations logged yet.</td></tr>';
        } else {
          document.getElementById("esc-body").innerHTML = escs.map((e) =>
            "<tr>"
            + "<td><code>" + e.ticket_id + "</code></td>"
            + "<td>" + e.reason_category + "</td>"
            + "<td>" + e.customer_name + "</td>"
            + "<td>" + (e.urgency === "high" ? '<span class="pill pill-red">HIGH</span>' : '<span class="pill pill-amber">NORMAL</span>') + "</td>"
            + "<td>" + e.summary + "</td>"
            + "</tr>"
          ).join("");
        }
      } catch (err) {
        console.error(err);
      }
    }

    loadState();
  </script>
</body>
</html>`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.statusCode = 200;
    res.end(html);
}
