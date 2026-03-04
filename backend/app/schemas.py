from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


class ResearchRequest(BaseModel):
    query: str
    ticker: Optional[str] = None  # Auto-extracted from query if not provided


class ResearchResponse(BaseModel):
    id: int
    ticker: str
    query: str
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class ReportRef(BaseModel):
    id: int
    ticker: str


class CreateResearchResponse(BaseModel):
    reports: List[ReportRef]
    query: str
    comparison: bool


class ReportOut(BaseModel):
    id: int
    ticker: str
    query: str
    status: str
    final_report: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
