from datetime import datetime

from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    auth_token = Column(String, unique=True, index=True, nullable=True)
    points = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    hazards = relationship("Hazard", back_populates="reporter")


class Hazard(Base):
    __tablename__ = "hazards"

    id = Column(Integer, primary_key=True)
    type = Column(String, index=True)
    severity = Column(String, index=True)
    latitude = Column(Float)
    longitude = Column(Float)
    description = Column(String, default="")
    image_before = Column(String, default="")
    image_after = Column(String, default="")
    status = Column(String, default="active", index=True)
    repair_quality = Column(Integer, nullable=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    reporter = relationship("User", back_populates="hazards")