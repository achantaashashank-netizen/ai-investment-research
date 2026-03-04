from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.sql import func
from .database import Base


class ResearchReport(Base):
    __tablename__ = "research_reports"

    id = Column(Integer, primary_key=True, index=True)
    ticker = Column(String(10), index=True, nullable=False)
    query = Column(Text, nullable=False)
    status = Column(String(20), default="pending")  # pending | running | done | error
    news_output = Column(Text)       # JSON
    financial_output = Column(Text)  # JSON
    sentiment_output = Column(Text)  # JSON
    technical_output = Column(Text)  # JSON
    final_report = Column(Text)      # JSON
    error_message = Column(Text)
    created_at = Column(DateTime, server_default=func.now())
