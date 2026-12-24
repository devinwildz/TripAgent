"""Add revoked tokens.

Revision ID: 0003_revoked_tokens
Revises: 0002_user_fks
Create Date: 2026-12-12

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003_revoked_tokens"
down_revision: Union[str, Sequence[str], None] = "0002_user_fks"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    connection = op.get_bind()

    if not sa.inspect(connection).has_table("revoked_tokens"):
        op.create_table(
            "revoked_tokens",
            sa.Column("jti", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column(
                "revoked_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(
                ["user_id"],
                ["users.id"],
                ondelete="CASCADE",
            ),
            sa.PrimaryKeyConstraint("jti"),
        )

    index_name = op.f("ix_revoked_tokens_user_id")
    existing_indexes = {
        index["name"]
        for index in sa.inspect(connection).get_indexes("revoked_tokens")
    }
    if index_name not in existing_indexes:
        op.create_index(
            index_name,
            "revoked_tokens",
            ["user_id"],
            unique=False,
        )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_revoked_tokens_user_id"),
        table_name="revoked_tokens",
    )
    op.drop_table("revoked_tokens")
