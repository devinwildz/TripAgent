"""Create initial application schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-12

"""
from typing import Sequence, Union

from alembic import op

from app.auth.models import Base


revision: str = "0001_initial"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    Base.metadata.create_all(op.get_bind())


def downgrade() -> None:
    Base.metadata.drop_all(op.get_bind())
