"""ORM models for waste streams, negotiations, messages, contracts."""
from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Text, DateTime, ForeignKey, JSON
)
from sqlalchemy.orm import relationship
from .database import Base


class Stream(Base):
    """A waste stream listed by a seller (factory)."""
    __tablename__ = "streams"
    id = Column(Integer, primary_key=True)
    company = Column(String, nullable=False)
    location = Column(String, nullable=False)
    category = Column(String, nullable=False)        # heavy / chemical / plastics / agri
    waste = Column(String, nullable=False)           # e.g. "Steel slag"
    grade = Column(String, default="")
    contaminants = Column(String, default="")
    tons = Column(Float, nullable=False)
    frequency = Column(String, nullable=False)       # weekly / monthly / quarterly / one-off
    disposal_cost = Column(Float, default=0.0)       # $/ton current alternative

    # Seller's negotiation policy — drives the AI agent
    floor_price = Column(Float, nullable=False)      # never go below
    target_price = Column(Float, nullable=False)     # try to reach
    min_volume = Column(Float, default=0.0)          # minimum acceptable per cycle (tons)
    term_months = Column(Integer, default=12)        # preferred contract length
    payment_days = Column(Integer, default=30)       # preferred payment terms

    created_at = Column(DateTime, default=datetime.utcnow)
    negotiations = relationship("Negotiation", back_populates="stream", cascade="all, delete")


class Negotiation(Base):
    """A negotiation thread between a real buyer and the AI seller-agent."""
    __tablename__ = "negotiations"
    id = Column(Integer, primary_key=True)
    stream_id = Column(Integer, ForeignKey("streams.id"), nullable=False)
    buyer_name = Column(String, nullable=False)
    buyer_company = Column(String, default="")
    buyer_use_case = Column(String, default="")     # what they'll use the waste for

    status = Column(String, default="open")          # open / accepted / rejected
    current_offer = Column(JSON, default=dict)       # latest proposed terms (from either side)
    final_terms = Column(JSON, default=dict)         # only set when status == accepted

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    stream = relationship("Stream", back_populates="negotiations")
    messages = relationship("Message", back_populates="negotiation", cascade="all, delete",
                            order_by="Message.created_at")
    contract = relationship("Contract", back_populates="negotiation", uselist=False,
                            cascade="all, delete")


class Message(Base):
    """A turn in a negotiation."""
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True)
    negotiation_id = Column(Integer, ForeignKey("negotiations.id"), nullable=False)
    role = Column(String, nullable=False)            # "buyer" or "agent" (the AI seller)
    text = Column(Text, default="")
    move = Column(String, default="")                # short label like "counter $14/t"
    proposed_terms = Column(JSON, default=dict)      # if a propose_terms tool was called
    created_at = Column(DateTime, default=datetime.utcnow)

    negotiation = relationship("Negotiation", back_populates="messages")


class Contract(Base):
    """An LLM-drafted reuse offtake agreement."""
    __tablename__ = "contracts"
    id = Column(Integer, primary_key=True)
    negotiation_id = Column(Integer, ForeignKey("negotiations.id"), nullable=False, unique=True)
    body_markdown = Column(Text, nullable=False)
    terms = Column(JSON, default=dict)
    co2e_avoided_tons = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    negotiation = relationship("Negotiation", back_populates="contract")
