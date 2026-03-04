from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List

from app.database import get_db
from app.models import ResearchReport
from app.schemas import ReportOut

router = APIRouter()


@router.get("/reports", response_model=List[ReportOut])
def list_reports(db: Session = Depends(get_db)):
    return (
        db.query(ResearchReport)
        .order_by(ResearchReport.created_at.desc())
        .limit(50)
        .all()
    )


@router.get("/reports/{report_id}", response_model=ReportOut)
def get_report(report_id: int, db: Session = Depends(get_db)):
    from fastapi import HTTPException
    row = db.query(ResearchReport).filter(ResearchReport.id == report_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Report not found")
    return row
