"""Add user-owned saved trip snapshots.

Revision ID: 0004_saved_trips
Revises: 0003_revoked_tokens
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004_saved_trips"
down_revision: Union[str, Sequence[str], None] = "0003_revoked_tokens"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    connection = op.get_bind()

    if not sa.inspect(connection).has_table("saved_trips"):
        op.create_table(
            "saved_trips",
            sa.Column("id", sa.String(), nullable=False),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("title", sa.String(), nullable=False),
            sa.Column("destination", sa.String(), nullable=False),
            sa.Column("trip_data", sa.JSON(), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=True,
            ),
            sa.ForeignKeyConstraint(
                ["user_id"],
                ["users.id"],
                ondelete="CASCADE",
            ),
            sa.PrimaryKeyConstraint("id"),
        )

    indexes = {
        index["name"]
        for index in sa.inspect(connection).get_indexes("saved_trips")
    }
    for index_name, column_name in (
        ("ix_saved_trips_id", "id"),
        ("ix_saved_trips_user_id", "user_id"),
    ):
        if index_name not in indexes:
            op.create_index(
                index_name,
                "saved_trips",
                [column_name],
                unique=False,
            )


def downgrade() -> None:
    connection = op.get_bind()
    if sa.inspect(connection).has_table("saved_trips"):
        op.drop_index("ix_saved_trips_user_id", table_name="saved_trips")
        op.drop_index("ix_saved_trips_id", table_name="saved_trips")
        op.drop_table("saved_trips")
