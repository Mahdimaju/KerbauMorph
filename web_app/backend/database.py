"""SQLAlchemy ORM models and database session management for KerbauMorph AI."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Buffalo(Base):
    __tablename__ = "buffaloes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    buffalo_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    age_group: Mapped[str] = mapped_column(String(20), default="adult", nullable=False)
    sex: Mapped[str] = mapped_column(String(20), default="unknown", nullable=False)
    farm_location: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    measurements: Mapped[list["Measurement"]] = relationship(
        "Measurement", back_populates="buffalo", order_by="Measurement.captured_at"
    )


class Measurement(Base):
    __tablename__ = "measurements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    buffalo_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("buffaloes.id", ondelete="SET NULL"), nullable=True, index=True
    )
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    image_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    annotated_image_path: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    view_mode: Mapped[str] = mapped_column(String(20), default="lateral", nullable=False)
    facing_dir: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    screening_category: Mapped[str] = mapped_column(String(40), default="unavailable", nullable=False)
    screening_confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    suitability_status: Mapped[str] = mapped_column(String(32), default="unavailable", nullable=False)
    calibration_method: Mapped[str] = mapped_column(String(32), default="none", nullable=False)
    reference_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    scale_cm_per_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    was_manually_adjusted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    buffalo: Mapped[Optional[Buffalo]] = relationship("Buffalo", back_populates="measurements")
    metrics: Mapped[Optional["MeasurementMetric"]] = relationship(
        "MeasurementMetric",
        back_populates="measurement",
        uselist=False,
        cascade="all, delete-orphan",
    )


class MeasurementMetric(Base):
    __tablename__ = "measurement_metrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    measurement_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("measurements.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    instance_index: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    det_confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    wh_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hh_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    bl_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cd_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cc_proxy_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbw_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbc_proxy_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cw_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hw_px: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    wh_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hh_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    bl_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cd_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cc_proxy_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbw_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbc_proxy_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cw_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hw_cm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    bl_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    hh_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cd_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cc_proxy_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbw_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cbc_proxy_to_wh: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    cw_to_hw: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    estimated_weight_kg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    solidity: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    compactness: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    elongation_ratio: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    eccentricity: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    dorsal_curvature_idx: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    geometric_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    landmarks_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    measurement: Mapped[Measurement] = relationship("Measurement", back_populates="metrics")


class DatabaseManager:
    """Thin database lifecycle wrapper supporting SQLite (MVP) and PostgreSQL."""

    def __init__(self, database_url: str = "sqlite:///./kerbaumorph.db"):
        self.database_url = database_url
        connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
        if database_url.startswith("sqlite:///"):
            db_file = Path(database_url.replace("sqlite:///", "", 1))
            if db_file.parent and str(db_file.parent) not in ("", "."):
                db_file.parent.mkdir(parents=True, exist_ok=True)
        self.engine = create_engine(database_url, connect_args=connect_args, future=True)
        self.SessionLocal = sessionmaker(bind=self.engine, autoflush=False, autocommit=False, expire_on_commit=False)

    def init_db(self) -> None:
        Base.metadata.create_all(bind=self.engine)

    def dispose(self) -> None:
        self.engine.dispose()
