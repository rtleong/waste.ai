# Waste.ai — AI Negotiator for Industrial Waste

Two-sided marketplace for industrial byproducts. Factories list waste streams
with a private negotiation policy (floor price, target, MOQ, term). Real human
buyers chat with the seller's **AI agent**, which negotiates using Claude with
tool-use to lock in concrete deal terms and then drafts a reuse contract.

```
waste.ai/
├─ backend/           FastAPI + SQLite + Anthropic SDK
│  └─ app/
│     ├─ main.py      REST endpoints
│     ├─ models.py    Stream / Negotiation / Message / Contract
│     ├─ llm.py       Claude negotiator agent (tool use)
│     └─ seed.py      Sample streams
├─ frontend/          React + Vite + Tailwind (CDN)
│  └─ src/
│     ├─ pages/       Marketplace, ListStream, StreamDetail,
│     │               Negotiation (chat), Contract, SellerDashboard
│     └─ components/  Layout
├─ start.sh           Convenience launcher
└─ wastex-prototype.html   Standalone single-file demo (no backend needed)
```

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Optional but recommended: add your Anthropic API key to .env
#   ANTHROPIC_API_KEY=sk-ant-...
uvicorn app.main:app --reload --port 8000
```

The first boot creates `waste.db` (SQLite) and seeds 5 sample streams.
Without an API key, the negotiator runs in **canned mode** — it still
proposes / counters / accepts / walks away with deterministic logic, so the
whole UX works for demos.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# open http://localhost:5173
```

Vite dev server proxies `/api/*` → `http://localhost:8000`.

### 3. Try the flow

1. **Marketplace** — see seeded streams (slag, fly ash, solvents, regrind, brewery grain).
2. Click a stream → fill in your buyer name + use case → **Start negotiation**.
3. **Chat with the AI agent.** Try lowballing, ask about specs, propose terms like
   *"$12/t for 12 months, Net 30"*. The agent will propose, counter, and accept
   when you reach a price at or above its (private) floor.
4. When the agent calls `accept_deal`, click **Generate reuse contract** — the LLM
   drafts a markdown offtake agreement with ESG attribution.

You can also list your own stream from **List a stream** with custom policy,
then immediately negotiate against it from the marketplace.

## How the negotiator works

The seller's AI agent is a single Claude call per turn, with three tools:

- `propose_terms(price_per_ton, volume_tons, term_months, payment_days, notes)` — counter-offer
- `accept_deal(...)` — close at agreed terms (only ≥ floor)
- `reject_deal(reason)` — walk away (only after 2 rounds below floor)

The system prompt encodes the seller's policy as private context — the agent
never reveals the floor or target prices, never claims to be human, and trades
non-price terms (term length, MOQ, payment days, dispute window) against price
pressure.

After every buyer message:
1. Backend appends the message and calls `client.messages.create(..., tools=TOOLS)`
2. Claude returns text + (optionally) one tool call
3. Backend persists the agent's reply, updates `current_offer` / `final_terms` / `status` based on the tool call
4. Frontend re-renders the chat and the live deal-terms panel

Contract drafting is a second LLM call with the final agreed terms — falls back
to a deterministic template in canned mode.

## Endpoints (curl-friendly)

```
GET  /api/health
GET  /api/streams
POST /api/streams
GET  /api/streams/{id}
POST /api/negotiations                          { stream_id, buyer_name, ... }
GET  /api/negotiations?stream_id={id}
GET  /api/negotiations/{id}
POST /api/negotiations/{id}/messages            { text }   → returns agent reply + state
POST /api/negotiations/{id}/contract            generate (and persist) the contract
GET  /api/negotiations/{id}/contract
```

## Notes & non-goals

- No auth — single-tenant demo. To productionize, add JWT + organization scoping.
- SQLite is fine for dev / single-node; swap `DATABASE_URL` to Postgres for prod.
- Negotiation is request/response, not streaming. SSE streaming is a one-line
  swap on the backend (`AsyncAnthropic` + `messages.stream`) if you want live
  token-by-token replies.
- Emissions factors are rough industry rules of thumb — replace with a sourced
  lifecycle library (e.g. ecoinvent) before claiming them in real ESG reports.
