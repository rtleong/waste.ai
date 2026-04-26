"""Seed the database with sample waste streams so the marketplace isn't empty."""
from .database import SessionLocal, engine, Base
from . import models

SAMPLES = [
    dict(company="Tata Steel — Jamshedpur", location="Jamshedpur, IN",
         category="heavy", waste="Steel slag", grade="GGBS-grade, basicity 1.05",
         contaminants="Fe < 0.4%, free lime < 1.2%",
         tons=4200, frequency="monthly", disposal_cost=18,
         floor_price=10, target_price=15, min_volume=3500,
         term_months=12, payment_days=30),
    dict(company="NTPC — Vindhyachal", location="Singrauli, IN",
         category="heavy", waste="Fly ash", grade="Class F, LOI < 3%",
         contaminants="moisture < 1%, sulfate < 0.5%",
         tons=9500, frequency="monthly", disposal_cost=7,
         floor_price=5, target_price=10, min_volume=8000,
         term_months=24, payment_days=45),
    dict(company="BASF — Ludwigshafen", location="Ludwigshafen, DE",
         category="chemical", waste="Spent solvents", grade="Toluene/xylene mix, 92% pure",
         contaminants="water 0.4%, peroxides nil",
         tons=240, frequency="weekly", disposal_cost=410,
         floor_price=300, target_price=420, min_volume=200,
         term_months=12, payment_days=30),
    dict(company="Reliance Polymers — Dahej", location="Dahej, IN",
         category="plastics", waste="PP regrind", grade="MFR 12, natural color",
         contaminants="ash < 0.3%, no PVC",
         tons=180, frequency="weekly", disposal_cost=95,
         floor_price=60, target_price=85, min_volume=150,
         term_months=12, payment_days=30),
    dict(company="Heineken — Den Bosch", location="Den Bosch, NL",
         category="agri", waste="Brewery spent grain", grade="wet, 22% DM",
         contaminants="shelf life 48h",
         tons=620, frequency="weekly", disposal_cost=32,
         floor_price=20, target_price=40, min_volume=500,
         term_months=12, payment_days=15),
]


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        existing = db.query(models.Stream).count()
        if existing > 0:
            return
        for s in SAMPLES:
            db.add(models.Stream(**s))
        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
    print("Seeded.")
