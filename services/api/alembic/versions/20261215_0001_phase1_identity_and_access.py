"""Phase 1 identity, relationships, consent, invitations, and audit logs.

Revision ID: 20261215_0001
Revises:
Create Date: 2026-12-15 21:10:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261215_0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create Phase 1 identity and access-control tables in public schema."""
    json_type = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")

    op.create_table(
        "profiles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("email", sa.String(length=320), nullable=False),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("preferred_language", sa.String(length=5), server_default="en", nullable=False),
        sa.Column("avatar_url", sa.String(length=512), nullable=True),
        sa.Column("onboarding_completed", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "preferred_language IN ('en', 'hi', 'mr')",
            name=op.f("ck_profiles_preferred_language_valid"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_profiles")),
    )
    op.create_index(op.f("ix_profiles_email"), "profiles", ["email"], unique=True)

    op.create_table(
        "elder_profiles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("full_name", sa.String(length=200), nullable=False),
        sa.Column("date_of_birth", sa.Date(), nullable=True),
        sa.Column("gender", sa.String(length=32), nullable=True),
        sa.Column("phone", sa.String(length=32), nullable=True),
        sa.Column("preferred_language", sa.String(length=5), server_default="en", nullable=False),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "preferred_language IN ('en', 'hi', 'mr')",
            name=op.f("ck_elder_profiles_preferred_language_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_elder_profiles_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name=op.f("fk_elder_profiles_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_elder_profiles")),
    )
    op.create_index(
        op.f("ix_elder_profiles_created_by_user_id"),
        "elder_profiles",
        ["created_by_user_id"],
        unique=False,
    )
    op.create_index(op.f("ix_elder_profiles_user_id"), "elder_profiles", ["user_id"], unique=True)

    op.create_table(
        "user_roles",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "role IN ('ELDER', 'FAMILY', 'CARETAKER')",
            name=op.f("ck_user_roles_role_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name=op.f("fk_user_roles_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_user_roles")),
        sa.UniqueConstraint("user_id", "role", name="uq_user_roles_user_id_role"),
    )
    op.create_index(op.f("ix_user_roles_user_id"), "user_roles", ["user_id"], unique=False)

    op.create_table(
        "family_memberships",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("family_user_id", sa.Uuid(), nullable=False),
        sa.Column("relationship", sa.String(length=64), nullable=False),
        sa.Column("permission_level", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="ACTIVE", nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "permission_level IN ('VIEW_ONLY', 'CARE_MANAGER', 'FULL_GUARDIAN')",
            name=op.f("ck_family_memberships_permission_level_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'ACTIVE', 'REVOKED')",
            name=op.f("ck_family_memberships_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_family_memberships_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["family_user_id"],
            ["profiles.id"],
            name=op.f("fk_family_memberships_family_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_family_memberships")),
        sa.UniqueConstraint("elder_id", "family_user_id", name="uq_family_elder_user"),
    )
    op.create_index(
        op.f("ix_family_memberships_elder_id"), "family_memberships", ["elder_id"], unique=False
    )
    op.create_index(
        op.f("ix_family_memberships_family_user_id"),
        "family_memberships",
        ["family_user_id"],
        unique=False,
    )
    op.create_index(
        "ix_family_memberships_user_status",
        "family_memberships",
        ["family_user_id", "status"],
        unique=False,
    )

    op.create_table(
        "caretaker_assignments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("caretaker_user_id", sa.Uuid(), nullable=False),
        sa.Column("permission_level", sa.String(length=32), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="ACTIVE", nullable=False),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "permission_level IN ('VIEW_ONLY', 'CARE_ASSISTANT')",
            name=op.f("ck_caretaker_assignments_permission_level_valid"),
        ),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'REVOKED')",
            name=op.f("ck_caretaker_assignments_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["caretaker_user_id"],
            ["profiles.id"],
            name=op.f("fk_caretaker_assignments_caretaker_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_caretaker_assignments_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_caretaker_assignments")),
        sa.UniqueConstraint("elder_id", "caretaker_user_id", name="uq_caretaker_elder_user"),
    )
    op.create_index(
        op.f("ix_caretaker_assignments_caretaker_user_id"),
        "caretaker_assignments",
        ["caretaker_user_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_caretaker_assignments_elder_id"),
        "caretaker_assignments",
        ["elder_id"],
        unique=False,
    )
    op.create_index(
        "ix_caretaker_assignments_user_status",
        "caretaker_assignments",
        ["caretaker_user_id", "status"],
        unique=False,
    )

    op.create_table(
        "consent_records",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("granted_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("consent_type", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="GRANTED", nullable=False),
        sa.Column(
            "granted_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('GRANTED', 'REVOKED')",
            name=op.f("ck_consent_records_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_consent_records_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["granted_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_consent_records_granted_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_consent_records")),
    )
    op.create_index(
        op.f("ix_consent_records_elder_id"), "consent_records", ["elder_id"], unique=False
    )
    op.create_index(
        "ix_consent_records_elder_type_status",
        "consent_records",
        ["elder_id", "consent_type", "status"],
        unique=False,
    )

    op.create_table(
        "invitations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("invited_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("invitee_email", sa.String(length=320), nullable=False),
        sa.Column("intended_role", sa.String(length=20), nullable=False),
        sa.Column("relationship", sa.String(length=64), nullable=True),
        sa.Column("permission_level", sa.String(length=32), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "intended_role IN ('FAMILY', 'CARETAKER')",
            name=op.f("ck_invitations_intended_role_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_invitations_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["invited_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_invitations_invited_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_invitations")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_invitations_token_hash")),
    )
    op.create_index(op.f("ix_invitations_elder_id"), "invitations", ["elder_id"], unique=False)
    op.create_index(
        "ix_invitations_email_role",
        "invitations",
        ["invitee_email", "intended_role"],
        unique=False,
    )

    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=100), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=False),
        sa.Column("resource_id", sa.Uuid(), nullable=True),
        sa.Column("metadata", json_type, nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["actor_user_id"],
            ["profiles.id"],
            name=op.f("fk_audit_logs_actor_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_audit_logs")),
    )
    op.create_index(
        "ix_audit_logs_actor_created", "audit_logs", ["actor_user_id", "created_at"], unique=False
    )
    op.create_index(
        "ix_audit_logs_resource", "audit_logs", ["resource_type", "resource_id"], unique=False
    )


def downgrade() -> None:
    """Drop Phase 1 identity and access-control tables."""
    op.drop_index("ix_audit_logs_resource", table_name="audit_logs")
    op.drop_index("ix_audit_logs_actor_created", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("ix_invitations_email_role", table_name="invitations")
    op.drop_index(op.f("ix_invitations_elder_id"), table_name="invitations")
    op.drop_table("invitations")
    op.drop_index("ix_consent_records_elder_type_status", table_name="consent_records")
    op.drop_index(op.f("ix_consent_records_elder_id"), table_name="consent_records")
    op.drop_table("consent_records")
    op.drop_index("ix_caretaker_assignments_user_status", table_name="caretaker_assignments")
    op.drop_index(op.f("ix_caretaker_assignments_elder_id"), table_name="caretaker_assignments")
    op.drop_index(
        op.f("ix_caretaker_assignments_caretaker_user_id"), table_name="caretaker_assignments"
    )
    op.drop_table("caretaker_assignments")
    op.drop_index("ix_family_memberships_user_status", table_name="family_memberships")
    op.drop_index(op.f("ix_family_memberships_family_user_id"), table_name="family_memberships")
    op.drop_index(op.f("ix_family_memberships_elder_id"), table_name="family_memberships")
    op.drop_table("family_memberships")
    op.drop_index(op.f("ix_user_roles_user_id"), table_name="user_roles")
    op.drop_table("user_roles")
    op.drop_index(op.f("ix_elder_profiles_user_id"), table_name="elder_profiles")
    op.drop_index(op.f("ix_elder_profiles_created_by_user_id"), table_name="elder_profiles")
    op.drop_table("elder_profiles")
    op.drop_index(op.f("ix_profiles_email"), table_name="profiles")
    op.drop_table("profiles")
