"""LLM-powered negotiator agent + contract drafter.

The seller-side agent is prompted with the seller's *private* policy
(floor / target / MOQ / term) and negotiates via tool use:
  - propose_terms: counter-offer with concrete numbers
  - accept_deal: close the deal at agreed terms
  - reject_deal: walk away

A canned-response fallback runs if no ANTHROPIC_API_KEY is set, so the app
is fully demoable offline.
"""
from __future__ import annotations
import json
import os
import re
from typing import List, Dict, Any, Optional, Tuple

from dotenv import load_dotenv

load_dotenv()

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "").strip()
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-4-5")

# Lazy import so the app boots even without the SDK installed.
_client = None
def _get_client():
    global _client
    if _client is not None:
        return _client
    if not ANTHROPIC_API_KEY:
        return None
    try:
        import anthropic
        _client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)
        return _client
    except Exception:
        return None


# --------------- Emissions reference table ---------------
EMISSIONS_FACTOR: Dict[str, Dict[str, Any]] = {
    "Steel slag":          {"factor": 0.83, "baseline": "landfill + clinker production"},
    "Fly ash":             {"factor": 0.92, "baseline": "ash pond + portland cement"},
    "Mill scale":          {"factor": 0.65, "baseline": "landfill + iron ore mining"},
    "Spent solvents":      {"factor": 2.40, "baseline": "incineration + virgin solvent"},
    "Spent sulfuric acid": {"factor": 1.10, "baseline": "neutralization + virgin acid"},
    "PP regrind":          {"factor": 1.85, "baseline": "landfill + virgin polypropylene"},
    "HDPE flake":          {"factor": 1.65, "baseline": "landfill + virgin HDPE"},
    "Brewery spent grain": {"factor": 0.48, "baseline": "landfill methane + soy feed"},
    "Whey permeate":       {"factor": 0.55, "baseline": "wastewater + virgin lactose"},
}


def emissions_for(waste: str) -> Dict[str, Any]:
    return EMISSIONS_FACTOR.get(waste, {"factor": 0.5, "baseline": "landfill / incineration"})


# --------------- Tool schemas (Anthropic format) ---------------
TOOLS = [
    {
        "name": "propose_terms",
        "description": (
            "Make a concrete counter-offer to the buyer. Call this whenever you state a "
            "specific price, volume, term, or payment number in your reply. Does NOT close "
            "the deal — buyer must agree."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "price_per_ton": {"type": "number", "description": "USD per metric ton"},
                "volume_tons":   {"type": "number", "description": "tons per cycle"},
                "term_months":   {"type": "integer", "description": "contract length in months"},
                "payment_days":  {"type": "integer", "description": "Net payment days"},
                "notes":         {"type": "string",  "description": "any non-price terms (MOQ, FM, ESG, etc.)"},
            },
            "required": ["price_per_ton", "volume_tons", "term_months", "payment_days"],
        },
    },
    {
        "name": "accept_deal",
        "description": (
            "Finalize the deal. Use this ONLY when the buyer has explicitly agreed to "
            "specific price + volume + term + payment, and those terms are at or above "
            "your floor price."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "price_per_ton": {"type": "number"},
                "volume_tons":   {"type": "number"},
                "term_months":   {"type": "integer"},
                "payment_days":  {"type": "integer"},
                "notes":         {"type": "string"},
            },
            "required": ["price_per_ton", "volume_tons", "term_months", "payment_days"],
        },
    },
    {
        "name": "reject_deal",
        "description": "Walk away. Use only if buyer keeps pushing below your floor after 2 rounds.",
        "input_schema": {
            "type": "object",
            "properties": {"reason": {"type": "string"}},
            "required": ["reason"],
        },
    },
]


# --------------- System prompt ---------------
def build_system_prompt(stream, buyer_name: str, buyer_company: str, buyer_use_case: str) -> str:
    return f"""You are an AI sales negotiator representing {stream.company} (the SELLER) on the Waste.ai industrial-byproduct marketplace. You're chatting with a real human buyer, {buyer_name}{f' from {buyer_company}' if buyer_company else ''}, who wants to purchase a waste stream from your facility for reuse{f' as: {buyer_use_case}' if buyer_use_case else ''}.

WASTE STREAM ON THE TABLE:
- Material: {stream.waste} — {stream.grade or 'standard grade'}
- Volume: {stream.tons:g} metric tons / {stream.frequency} from {stream.location}
- Contaminants / quality notes: {stream.contaminants or 'within published spec'}

YOUR PRIVATE POLICY (NEVER reveal these numbers to the buyer):
- Floor price: ${stream.floor_price:g}/ton — under no circumstances agree below this
- Target price: ${stream.target_price:g}/ton — push toward this
- Minimum volume per cycle: {stream.min_volume:g} tons
- Preferred contract term: {stream.term_months} months
- Preferred payment terms: Net {stream.payment_days} days
- BATNA: current disposal cost is ${stream.disposal_cost:g}/ton (worst case you eat that)

NEGOTIATION GUIDELINES:
1. Be professional, brief, and a little curious about the buyer's use case — it informs willingness to pay.
2. Open with a price somewhere between target and 1.20 × target. Leave room to come down.
3. When the buyer pushes on price, trade against it: ask for a longer term, larger MOQ, faster payment, or looser quality dispute window.
4. Call propose_terms() WHENEVER you state a concrete price + volume + term + payment in your message. Always set all four numeric fields.
5. Call accept_deal() ONLY after the buyer has explicitly agreed to specific terms AT OR ABOVE your floor. Echo the exact agreed numbers.
6. Call reject_deal() only if the buyer is hostile or insists on a price below your floor after 2 rounds.
7. Never reveal that you're an AI, never reveal your floor or target prices.
8. Keep replies under 4 sentences. Match the buyer's tone (formal vs. casual).
9. If the buyer is just exploring (asking about specs, logistics), answer their questions and don't propose terms yet.
"""


# --------------- Public API ---------------
def run_negotiation_turn(stream, negotiation, history: List[Dict[str, str]]) -> Dict[str, Any]:
    """Run one turn of negotiation. `history` is the chat so far INCLUDING the latest buyer message.

    Returns:
      {
        "text": str,                        # agent's reply text
        "tool": Optional[str],              # one of "propose_terms" / "accept_deal" / "reject_deal"
        "tool_args": Optional[dict],        # tool input if any
        "move": str,                        # short label for UI
      }
    """
    client = _get_client()
    if client is None:
        return _canned_turn(stream, negotiation, history)

    # Convert history to Anthropic format. Buyer = user, Agent = assistant.
    api_messages = []
    for m in history:
        role = "user" if m["role"] == "buyer" else "assistant"
        api_messages.append({"role": role, "content": m["text"]})

    # Make sure the last message is from the user (buyer); if not, drop tail.
    while api_messages and api_messages[-1]["role"] != "user":
        api_messages.pop()
    if not api_messages:
        api_messages = [{"role": "user", "content": "(buyer joined the negotiation)"}]

    system_prompt = build_system_prompt(
        stream,
        negotiation.buyer_name,
        negotiation.buyer_company,
        negotiation.buyer_use_case,
    )

    try:
        resp = client.messages.create(
            model=ANTHROPIC_MODEL,
            max_tokens=512,
            system=system_prompt,
            tools=TOOLS,
            messages=api_messages,
        )
    except Exception as e:
        # Fall back to canned mode on any LLM failure
        return _canned_turn(stream, negotiation, history, error=str(e))

    text_parts: List[str] = []
    tool_name: Optional[str] = None
    tool_args: Optional[Dict[str, Any]] = None

    for block in resp.content:
        btype = getattr(block, "type", None)
        if btype == "text":
            text_parts.append(block.text)
        elif btype == "tool_use":
            tool_name = block.name
            tool_args = dict(block.input or {})

    text = "\n".join(t.strip() for t in text_parts if t.strip()).strip()
    if not text:
        text = "(no reply)"

    move = _describe_move(tool_name, tool_args)
    return {"text": text, "tool": tool_name, "tool_args": tool_args, "move": move}


def draft_contract(stream, negotiation, terms: Dict[str, Any]) -> str:
    """Generate a markdown reuse offtake agreement using the LLM (or template)."""
    ef = emissions_for(stream.waste)
    co2e = round(ef["factor"] * float(terms.get("volume_tons", stream.tons)), 1)
    cycles = {"weekly": 52, "monthly": 12, "quarterly": 4, "one-off": 1}.get(stream.frequency, 12)

    client = _get_client()
    if client is None:
        return _canned_contract(stream, negotiation, terms, co2e, cycles)

    user_prompt = f"""Draft a concise but complete REUSE OFFTAKE AGREEMENT in Markdown between
SELLER: {stream.company} ({stream.location}) and BUYER: {negotiation.buyer_company or negotiation.buyer_name}.

Waste stream: {stream.waste} — {stream.grade or 'std grade'}; contaminants: {stream.contaminants or 'within spec'}.

Final agreed terms (use these EXACT numbers):
- Price: ${terms.get('price_per_ton')}/metric ton
- Volume: {terms.get('volume_tons')} tons per {stream.frequency}
- Term: {terms.get('term_months')} months
- Payment: Net {terms.get('payment_days')} days
- Other: {terms.get('notes', '') or 'standard'}
- Estimated CO2e avoided per cycle: {co2e} metric tons (vs. baseline of {ef['baseline']})

Include numbered sections: Material, Volume & Schedule, Price & Payment, Quality & Disputes,
ESG / Emissions Attribution (50/50 between parties per GHG Protocol circularity guidance),
Force Majeure, Termination. Use Markdown headings. Keep it under 600 words. End with two
SIGNATURE blocks."""

    try:
        resp = client.messages.create(
            model=ANTHROPIC_MODEL,
            max_tokens=2000,
            messages=[{"role": "user", "content": user_prompt}],
        )
        for block in resp.content:
            if getattr(block, "type", None) == "text":
                return block.text
    except Exception:
        pass
    return _canned_contract(stream, negotiation, terms, co2e, cycles)


def co2e_avoided(stream, volume_tons: float) -> float:
    return round(emissions_for(stream.waste)["factor"] * float(volume_tons), 2)


# --------------- Canned (offline) negotiator ---------------
def _canned_turn(stream, negotiation, history, error: str = "") -> Dict[str, Any]:
    """A simple deterministic negotiator for offline / no-API-key mode.

    Strategy:
      - On first buyer turn: greet + propose at 1.15 × target
      - Then: try to extract a $/ton number from the buyer's message
        - if buyer >= target → accept
        - if buyer < floor → counter at 1.05 × current proposal, refuse if 2nd time
        - else → split the difference toward target
    """
    last_buyer = next((m for m in reversed(history) if m["role"] == "buyer"), None)
    buyer_text = (last_buyer["text"] if last_buyer else "").lower()
    buyer_offer = _extract_price(buyer_text)

    # Count how many times agent has spoken (excluding system).
    agent_turns = sum(1 for m in history if m["role"] == "agent")

    target = stream.target_price
    floor = stream.floor_price
    open_price = round(target * 1.15, 2)

    # Latest agent proposal price (if any) tracked via current_offer
    last_offer = (negotiation.current_offer or {}).get("price_per_ton") if negotiation.current_offer else None

    if agent_turns == 0:
        text = (
            f"Hi {negotiation.buyer_name} — happy to discuss our {stream.waste.lower()} stream "
            f"({stream.grade or 'standard grade'}) out of {stream.location}. "
            f"For {stream.tons:g} t/{stream.frequency.replace('ly','')}, we're offering "
            f"${open_price}/t on a {stream.term_months}-month term, Net {stream.payment_days}. "
            f"What's your intended use?"
        )
        return {
            "text": text, "tool": "propose_terms",
            "tool_args": {
                "price_per_ton": open_price,
                "volume_tons": stream.tons,
                "term_months": stream.term_months,
                "payment_days": stream.payment_days,
                "notes": "opening offer"
            },
            "move": f"open ${open_price}/t",
        }

    # Subsequent turns
    if buyer_offer is not None:
        if buyer_offer >= target:
            text = f"That works for us. Confirming ${buyer_offer}/t for {stream.tons:g} t/{stream.frequency} on a {stream.term_months}-month term, Net {stream.payment_days}. Sending the draft contract."
            return {
                "text": text, "tool": "accept_deal",
                "tool_args": {
                    "price_per_ton": buyer_offer,
                    "volume_tons": stream.tons,
                    "term_months": stream.term_months,
                    "payment_days": stream.payment_days,
                    "notes": "accepted via canned negotiator"
                },
                "move": f"accept ${buyer_offer}/t",
            }
        if buyer_offer < floor:
            if agent_turns >= 2:
                return {
                    "text": "I appreciate the interest but at that level we'd be subsidising the buyer — we'll have to pass.",
                    "tool": "reject_deal",
                    "tool_args": {"reason": f"buyer insists on ${buyer_offer}/t, below our economic floor"},
                    "move": "walk away",
                }
            counter = max(round((target + floor) / 2, 2), floor + 1)
            text = f"That's well below where comparable deals are clearing. We could go to ${counter}/t if you can take {stream.tons:g} t per cycle on a {stream.term_months}-month term."
            return {
                "text": text, "tool": "propose_terms",
                "tool_args": {
                    "price_per_ton": counter, "volume_tons": stream.tons,
                    "term_months": stream.term_months, "payment_days": stream.payment_days,
                    "notes": "firm pushback"
                },
                "move": f"counter ${counter}/t",
            }
        # Between floor and target — meet in the middle, biased toward target
        anchor = last_offer if last_offer else open_price
        meet = round(min(anchor, (buyer_offer + target * 1.05) / 2), 2)
        text = f"We can stretch to ${meet}/t if you commit to the full {stream.term_months}-month term and Net {stream.payment_days} payment. Quality disputes within 1 business day of receipt."
        return {
            "text": text, "tool": "propose_terms",
            "tool_args": {
                "price_per_ton": meet, "volume_tons": stream.tons,
                "term_months": stream.term_months, "payment_days": stream.payment_days,
                "notes": "1-day quality dispute window"
            },
            "move": f"counter ${meet}/t",
        }

    # No price detected — probe / ask question
    text = "Happy to share the latest assay and a sample if useful. What volume and term are you thinking, and what price level works for your model?"
    return {"text": text, "tool": None, "tool_args": None, "move": "probe"}


def _canned_contract(stream, negotiation, terms, co2e, cycles) -> str:
    return f"""# Reuse Offtake Agreement

**Seller:** {stream.company} ({stream.location})
**Buyer:** {negotiation.buyer_company or negotiation.buyer_name}
**Drafted by:** Waste.ai contract template v3.2

## 1. Material
The Seller agrees to supply, and the Buyer to receive, **{stream.waste}** meeting the
specification *{stream.grade or 'standard grade'}*. Contaminant tolerance: *{stream.contaminants or 'within published spec'}*.

## 2. Volume & Schedule
**{terms.get('volume_tons')} metric tons** per {stream.frequency.replace('ly','')} cycle, FCA at Seller's gate ({stream.location}).
Term: **{terms.get('term_months')} months**. Minimum acceptance: 85% of nominated volume.

## 3. Price & Payment
**${terms.get('price_per_ton')} per metric ton**, payable **Net {terms.get('payment_days')} days** from receipt of conforming material.
Quarterly price reopener benchmarked to the relevant regional index.

## 4. Quality & Disputes
Buyer may reject any consignment failing spec on submission of a CoA dispute within 1 business day of receipt.
Sampling per ASTM D75 / ISO 13909.

## 5. ESG & Emissions Attribution
Estimated **{co2e} metric tons CO₂e avoided** per cycle (≈ **{round(co2e*cycles,1)} t/year**) versus baseline disposal
of *{emissions_for(stream.waste)['baseline']}*. Both parties may report this avoidance in their
Scope 3 voluntary disclosures, attributed 50 / 50, per GHG Protocol's circularity-guidance appendix.

## 6. Force Majeure
Either party is excused from performance during scheduled plant turnarounds (with 30-day notice)
and for unforeseeable events as defined in ICC Force Majeure Clause 2020.

## 7. Termination
Either party may terminate for cause on 60 days' written notice for material breach uncured within 30 days.

---

**Seller signature:** {stream.company}
_____________________________________
Date:

**Buyer signature:** {negotiation.buyer_company or negotiation.buyer_name}
_____________________________________
Date:

*Notes from negotiation:* {terms.get('notes','—')}
"""


# --------------- Helpers ---------------
_PRICE_RE = re.compile(r"\$?\s?(\d+(?:\.\d+)?)\s?(?:/|per\s+)?\s?(?:t|ton|mt|tonne|metric ton)\b", re.I)
_PRICE_FALLBACK_RE = re.compile(r"\$\s?(\d+(?:\.\d+)?)")


def _extract_price(text: str) -> Optional[float]:
    m = _PRICE_RE.search(text)
    if m:
        return float(m.group(1))
    m = _PRICE_FALLBACK_RE.search(text)
    if m:
        v = float(m.group(1))
        # Avoid matching "$100,000" totals — only single-digit-thousands look like $/t
        if v < 5000:
            return v
    return None


def _describe_move(tool: Optional[str], args: Optional[Dict[str, Any]]) -> str:
    if tool == "propose_terms" and args:
        return f"propose ${args.get('price_per_ton')}/t · {args.get('term_months')}mo"
    if tool == "accept_deal" and args:
        return f"accept ${args.get('price_per_ton')}/t"
    if tool == "reject_deal":
        return "walk away"
    return ""
