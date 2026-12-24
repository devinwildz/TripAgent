"""Add user foreign keys.

Revision ID: 0002_user_fks
Revises: 0001_initial
Create Date: 2026-12-12

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_user_fks"
down_revision: Union[str, Sequence[str], None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    orphaned_conversations = sa.text(
        """
        SELECT COUNT(*)
        FROM conversations
        WHERE NOT EXISTS (
            SELECT 1 FROM users WHERE users.id = conversations.user_id
        )
        """
    )
    orphaned_contexts = sa.text(
        """
        SELECT COUNT(*)
        FROM trip_contexts
        WHERE NOT EXISTS (
            SELECT 1 FROM users WHERE users.id = trip_contexts.user_id
        )
        """
    )

    connection = op.get_bind()
    orphan_count = (
        connection.execute(orphaned_conversations).scalar_one()
        + connection.execute(orphaned_contexts).scalar_one()
    )

    if orphan_count:
        raise RuntimeError(
            "Cannot add user foreign keys because orphaned application "
            "records exist"
        )

    with op.batch_alter_table("conversations") as batch_op:
        batch_op.create_foreign_key(
            "fk_conversations_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="CASCADE",
        )

    with op.batch_alter_table("trip_contexts") as batch_op:
        batch_op.create_foreign_key(
            "fk_trip_contexts_user_id_users",
            "users",
            ["user_id"],
            ["id"],
            ondelete="CASCADE",
        )


def downgrade() -> None:
    with op.batch_alter_table("conversations") as batch_op:
        batch_op.drop_constraint(
            "fk_conversations_user_id_users",
            type_="foreignkey",
        )

    with op.batch_alter_table("trip_contexts") as batch_op:
        batch_op.drop_constraint(
            "fk_trip_contexts_user_id_users",
            type_="foreignkey",
        )
