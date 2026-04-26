"""FastAPI entrypoint — REST endpoints for streams, negotiations, contracts."""
from datetime import datetime
from typing import List

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import models, schemas, llm
from .database import get_db, engine, Base
from .seed import init_db

app = FastAPI(title="Waste.ai API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup():
    init_db()


@app.get("/api/health")
def health():
    return {"ok": True, "llm_mode": "live" if llm.ANTHROPIC_API_KEY else "canned"}


# -------------------- Streams --------------------
def _stream_to_out(s: models.Stream, db: Session) -> schemas.StreamOut:
    ef = llm.emissions_for(s.waste)
    nc = db.query(models.Negotiation).filter(models.Negotiation.stream_id == s.id).count()
    return schemas.StreamOut(
        id=s.id, company=s.company, location=s.location, category=s.category,
        waste=s.waste, grade=s.grade, contaminants=s.contaminants,
        tons=s.tons, frequency=s.frequency, disposal_cost=s.disposal_cost,
        floor_price=s.floor_price, target_price=s.target_price,
        min_volume=s.min_volume, term_months=s.term_months, payment_days=s.payment_days,
        created_at=s.created_at,
        co2e_per_ton=ef["factor"], baseline_disposal=ef["baseline"],
        negotiation_count=nc,
    )


@app.get("/api/streams", response_model=List[schemas.StreamOut])
def list_streams(db: Session = Depends(get_db)):
    items = db.query(models.Stream).order_by(models.Stream.created_at.desc()).all()
    return [_stream_to_out(s, db) for s in items]


@app.get("/api/streams/{stream_id}", response_model=schemas.StreamOut)
def get_stream(stream_id: int, db: Session = Depends(get_db)):
    s = db.query(models.Stream).get(stream_id)
    if not s:
        raise HTTPException(404, "Stream not found")
    return _stream_to_out(s, db)


@app.post("/api/streams", response_model=schemas.StreamOut)
def create_stream(payload: schemas.StreamCreate, db: Session = Depends(get_db)):
    s = models.Stream(**payload.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return _stream_to_out(s, db)


# -------------------- Negotiations --------------------
def _neg_to_out(n: models.Negotiation) -> schemas.NegotiationOut:
    return schemas.NegotiationOut(
        id=n.id, stream_id=n.stream_id, buyer_name=n.buyer_name,
        buyer_company=n.buyer_company or "", buyer_use_case=n.buyer_use_case or "",
        status=n.status,
        current_offer=n.current_offer or None,
        final_terms=n.final_terms or None,
        messages=[schemas.MessageOut.model_validate(m) for m in n.messages],
        created_at=n.created_at, updated_at=n.updated_at,
    )


@app.post("/api/negotiations", response_model=schemas.NegotiationOut)
def create_negotiation(payload: schemas.NegotiationCreate, db: Session = Depends(get_db)):
    s = db.query(models.Stream).get(payload.stream_id)
    if not s:
        raise HTTPException(404, "Stream not found")
    n = models.Negotiation(
        stream_id=payload.stream_id,
        buyer_name=payload.buyer_name,
        buyer_company=payload.buyer_company,
        buyer_use_case=payload.buyer_use_case,
        status="open",
        current_offer={},
    )
    db.add(n)
    db.commit()
    db.refresh(n)

    # Kick off the agent's opening message.
    history = [{"role": "buyer", "text": _opening_buyer_msg(payload)}]
    _run_and_persist_turn(s, n, history, db, persist_buyer_msg=True,
                          buyer_msg=history[0]["text"])
    db.refresh(n)
    return _neg_to_out(n)


def _opening_buyer_msg(payload: schemas.NegotiationCreate) -> str:
    parts = [f"Hi, I'm {payload.buyer_name}"]
    if payload.buyer_company:
        parts.append(f" from {payload.buyer_company}")
    parts.append(". I'm interested in your stream")
    if payload.buyer_use_case:
        parts.append(f" — we'd use it for {payload.buyer_use_case}")
    parts.append(". What pricing and terms can you offer?")
    return "".join(parts)


@app.get("/api/negotiations", response_model=List[schemas.NegotiationOut])
def list_negotiations(stream_id: int | None = None, db: Session = Depends(get_db)):
    q = db.query(models.Negotiation)
    if stream_id is not None:
        q = q.filter(models.Negotiation.stream_id == stream_id)
    return [_neg_to_out(n) for n in q.order_by(models.Negotiation.updated_at.desc()).all()]


@app.get("/api/negotiations/{neg_id}", response_model=schemas.NegotiationOut)
def get_negotiation(neg_id: int, db: Session = Depends(get_db)):
    n = db.query(models.Negotiation).get(neg_id)
    if not n:
        raise HTTPException(404, "Negotiation not found")
    return _neg_to_out(n)


@app.post("/api/negotiations/{neg_id}/messages", response_model=schemas.TurnResult)
def send_message(neg_id: int, payload: schemas.SendMessage, db: Session = Depends(get_db)):
    n = db.query(models.Negotiation).get(neg_id)
    if not n:
        raise HTTPException(404, "Negotiation not found")
    if n.status != "open":
        raise HTTPException(400, f"Negotiation is {n.status}")

    s = db.query(models.Stream).get(n.stream_id)
    history = [{"role": m.role, "text": m.text} for m in n.messages]
    history.append({"role": "buyer", "text": payload.text})

    agent_msg = _run_and_persist_turn(s, n, history, db,
                                      persist_buyer_msg=True,
                                      buyer_msg=payload.text)
    db.refresh(n)
    return schemas.TurnResult(agent_message=agent_msg, negotiation=_neg_to_out(n))


def _run_and_persist_turn(stream, negotiation, history, db,
                          persist_buyer_msg: bool, buyer_msg: str) -> schemas.MessageOut:
    """Persist the buyer message (if any), call the LLM, persist the agent message,
    update negotiation status if a tool changed it. Returns the agent MessageOut."""
    if persist_buyer_msg:
        bm = models.Message(
            negotiation_id=negotiation.id, role="buyer",
            text=buyer_msg, move="", proposed_terms={},
        )
        db.add(bm)
        db.commit()

    result = llm.run_negotiation_turn(stream, negotiation, history)

    proposed = result.get("tool_args") if result.get("tool") in ("propose_terms", "accept_deal") else {}

    am = models.Message(
        negotiation_id=negotiation.id, role="agent",
        text=result["text"], move=result.get("move") or "",
        proposed_terms=proposed or {},
    )
    db.add(am)

    if result.get("tool") == "propose_terms":
        negotiation.current_offer = result["tool_args"]
    elif result.get("tool") == "accept_deal":
        negotiation.current_offer = result["tool_args"]
        negotiation.final_terms = result["tool_args"]
        negotiation.status = "accepted"
    elif result.get("tool") == "reject_deal":
        negotiation.status = "rejected"

    negotiation.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(am)
    return schemas.MessageOut.model_validate(am)


# -------------------- Contracts --------------------
@app.post("/api/negotiations/{neg_id}/contract", response_model=schemas.ContractOut)
def generate_contract(neg_id: int, db: Session = Depends(get_db)):
    n = db.query(models.Negotiation).get(neg_id)
    if not n:
        raise HTTPException(404, "Negotiation not found")
    if n.status != "accepted" or not n.final_terms:
        raise HTTPException(400, "Negotiation has no agreed terms yet")

    if n.contract:
        return schemas.ContractOut.model_validate(n.contract)

    s = db.query(models.Stream).get(n.stream_id)
    body = llm.draft_contract(s, n, n.final_terms)
    co2 = llm.co2e_avoided(s, float(n.final_terms.get("volume_tons", s.tons)))
    c = models.Contract(
        negotiation_id=n.id, body_markdown=body, terms=n.final_terms,
        co2e_avoided_tons=co2,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return schemas.ContractOut.model_validate(c)


@app.get("/api/negotiations/{neg_id}/contract", response_model=schemas.ContractOut)
def get_contract(neg_id: int, db: Session = Depends(get_db)):
    n = db.query(models.Negotiation).get(neg_id)
    if not n or not n.contract:
        raise HTTPException(404, "No contract for this negotiation")
    return schemas.ContractOut.model_validate(n.contract)
