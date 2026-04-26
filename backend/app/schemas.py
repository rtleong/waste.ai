"""Pydantic schemas for API I/O."""
from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


# --- Stream ---
class StreamBase(BaseModel):
    company: str
    location: str
    category: str
    waste: str
    grade: str = ""
    contaminants: str = ""
    tons: float
    frequency: str
    disposal_cost: float = 0.0
    floor_price: float
    target_price: float
    min_volume: float = 0.0
    term_months: int = 12
    payment_days: int = 30


class StreamCreate(StreamBase):
    pass


class StreamOut(StreamBase):
    id: int
    created_at: datetime
    co2e_per_ton: float = 0.0
    baseline_disposal: str = ""
    negotiation_count: int = 0

    class Config:
        from_attributes = True


# --- Negotiation ---
class NegotiationCreate(BaseModel):
    stream_id: int
    buyer_name: str
    buyer_company: str = ""
    buyer_use_case: str = ""


class MessageOut(BaseModel):
    id: int
    role: str
    text: str
    move: str = ""
    proposed_terms: Optional[Dict[str, Any]] = None
    created_at: datetime

    class Config:
        from_attributes = True


class NegotiationOut(BaseModel):
    id: int
    stream_id: int
    buyer_name: str
    buyer_company: str
    buyer_use_case: str
    status: str
    current_offer: Optional[Dict[str, Any]] = None
    final_terms: Optional[Dict[str, Any]] = None
    messages: List[MessageOut] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class SendMessage(BaseModel):
    text: str


class TurnResult(BaseModel):
    """Returned after the buyer sends a message — contains the AI's reply
    plus updated negotiation state."""
    agent_message: MessageOut
    negotiation: NegotiationOut


# --- Contract ---
class ContractOut(BaseModel):
    id: int
    negotiation_id: int
    body_markdown: str
    terms: Dict[str, Any]
    co2e_avoided_tons: float
    created_at: datetime

    class Config:
        from_attributes = True
