"""The command log tables (ADR 0010) and the runs of commands (ADR 0013), on SQLAlchemy.

The tables are on `metadata`. Make them with `metadata.create_all(engine)`, or add `metadata`
to the target metadata of Alembic.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

metadata = MetaData()
# SQLite numbers a primary key by itself only when its type is INTEGER.
_ID = BigInteger().with_variant(Integer(), "sqlite")
# A time with its zone, as in the Django tables. SQLite gives it back with no zone, so the store
# reads it as UTC.
_TIME = DateTime(timezone=True)


def _now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    metadata = metadata


class CommandLog(Base):
    """One logged write. `seq` has no gaps in its scope. `group_key` is the history entry."""

    __tablename__ = "scribe_command_log"
    __table_args__ = (
        UniqueConstraint("scope", "seq", name="scribe_scope_seq"),
        Index("scribe_log_retry", "actor", "client_id"),
    )

    id: Mapped[int] = mapped_column(_ID, primary_key=True)
    seq: Mapped[int] = mapped_column(BigInteger)
    scope: Mapped[str] = mapped_column(String(100), index=True)
    command: Mapped[str] = mapped_column(String(200))
    actor: Mapped[str] = mapped_column(String(200))
    client_id: Mapped[str | None] = mapped_column(String(36))
    group: Mapped[str | None] = mapped_column(String(36))
    group_key: Mapped[str] = mapped_column(String(140), index=True)
    undone: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(_TIME, default=_now)
    changes: Mapped[list[CommandChange]] = relationship(
        order_by="CommandChange.id", cascade="all, delete-orphan"
    )


class CommandChange(Base):
    """One change of a logged write. An update keeps only the changed fields."""

    __tablename__ = "scribe_command_change"
    __table_args__ = (Index("scribe_change_record", "label", "object_id"),)

    id: Mapped[int] = mapped_column(_ID, primary_key=True)
    log_id: Mapped[int] = mapped_column(
        ForeignKey("scribe_command_log.id", ondelete="CASCADE"), index=True
    )
    model: Mapped[str] = mapped_column(String(100))
    label: Mapped[str] = mapped_column(String(200))
    object_id: Mapped[str] = mapped_column(String(100))
    op: Mapped[str] = mapped_column(String(6))
    before: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    after: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    version_before: Mapped[int | None] = mapped_column(BigInteger)
    version_after: Mapped[int | None] = mapped_column(BigInteger)
    undo_version: Mapped[int | None] = mapped_column(BigInteger)


class CommandRun(Base):
    """One run of a command, for jobs and for retries with the same client id."""

    __tablename__ = "scribe_command_run"
    __table_args__ = (Index("scribe_run_retry", "actor", "client_id"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    command: Mapped[str] = mapped_column(String(200))
    arguments: Mapped[dict[str, Any]] = mapped_column(JSON)
    context: Mapped[dict[str, Any]] = mapped_column(JSON)
    actor: Mapped[str] = mapped_column(String(200))
    client_id: Mapped[str | None] = mapped_column(String(36))
    status: Mapped[str] = mapped_column(String(8))
    progress: Mapped[float | None]
    result: Mapped[Any] = mapped_column(JSON, nullable=True)
    seq: Mapped[int | None] = mapped_column(BigInteger)
    error: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(_TIME, default=_now)
