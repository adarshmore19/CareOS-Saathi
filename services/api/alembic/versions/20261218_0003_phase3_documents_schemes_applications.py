"""Phase 3 modules: documents, OCR history, government schemes, eligibility, applications, preferences, and ADMIN role.

Revision ID: 20261218_0003
Revises: 20261216_0002
Create Date: 2026-12-18 17:15:00+00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "20261218_0003"
down_revision: str | None = "20261216_0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Add documents, schemes, eligibility, applications, notification preferences, and ADMIN role."""
    json_type = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")
    now_default = sa.text("CURRENT_TIMESTAMP")

    with op.batch_alter_table("user_roles", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_user_roles_role_valid"), type_="check")
        batch_op.create_check_constraint(
            op.f("ck_user_roles_role_valid"),
            "role IN ('ELDER', 'FAMILY', 'CARETAKER', 'ADMIN')",
        )

    with op.batch_alter_table("reminders", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_reminders_reminder_type_valid"), type_="check")
        batch_op.create_check_constraint(
            op.f("ck_reminders_reminder_type_valid"),
            "reminder_type IN ('MEDICATION', 'APPOINTMENT', 'FOLLOWUP', "
            "'CARE_TASK', 'MISSED_DOSE', 'DOCUMENT_EXPIRY', 'APPLICATION_STATUS', 'SCHEME_UPDATE')",
        )

    op.create_table(
        "notification_preferences",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("medication_reminders", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("appointment_reminders", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("task_reminders", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("document_expiry_alerts", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("application_updates", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("scheme_updates", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("quiet_hours_start", sa.String(length=5), nullable=True),
        sa.Column("quiet_hours_end", sa.String(length=5), nullable=True),
        sa.Column(
            "preferred_channel", sa.String(length=20), server_default="IN_APP", nullable=False
        ),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "preferred_channel IN ('IN_APP', 'EMAIL')",
            name=op.f("ck_notification_preferences_preferred_channel_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name=op.f("fk_notification_preferences_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_notification_preferences")),
        sa.UniqueConstraint("user_id", name=op.f("uq_notification_preferences_user_id")),
    )

    op.create_table(
        "documents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("uploaded_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("mime_type", sa.String(length=120), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "storage_bucket",
            sa.String(length=100),
            server_default="elder-documents",
            nullable=False,
        ),
        sa.Column("storage_path", sa.String(length=500), nullable=False),
        sa.Column("sha256_checksum", sa.String(length=64), nullable=False),
        sa.Column("issue_date", sa.Date(), nullable=True),
        sa.Column("expiry_date", sa.Date(), nullable=True),
        sa.Column("ocr_status", sa.String(length=20), server_default="PENDING", nullable=False),
        sa.Column("ocr_provider", sa.String(length=64), nullable=True),
        sa.Column("ocr_raw_text", sa.Text(), nullable=True),
        sa.Column("ocr_extracted_fields", json_type, nullable=False),
        sa.Column("verified_fields", json_type, nullable=False),
        sa.Column("is_verified_by_user", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("verified_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ocr_error", sa.String(length=300), nullable=True),
        sa.Column("is_archived", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "category IN ("
            "'AADHAAR', 'PAN', 'VOTER_ID', 'INCOME_CERTIFICATE', "
            "'CASTE_CERTIFICATE', 'DISABILITY_CERTIFICATE', 'MEDICAL_PRESCRIPTION', "
            "'MEDICAL_REPORT', 'PENSION_DOCUMENT', 'BANK_DOCUMENT', 'OTHER_GOVERNMENT_DOCUMENT'"
            ")",
            name=op.f("ck_documents_category_valid"),
        ),
        sa.CheckConstraint(
            "ocr_status IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'UNSUPPORTED')",
            name=op.f("ck_documents_ocr_status_valid"),
        ),
        sa.CheckConstraint("file_size_bytes > 0", name=op.f("ck_documents_file_size_positive")),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_documents_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["uploaded_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_documents_uploaded_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["verified_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_documents_verified_by_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_documents")),
        sa.UniqueConstraint("storage_path", name=op.f("uq_documents_storage_path")),
    )
    op.create_index("ix_documents_elder_category", "documents", ["elder_id", "category"])
    op.create_index("ix_documents_elder_expiry", "documents", ["elder_id", "expiry_date"])
    op.create_index(op.f("ix_documents_elder_id"), "documents", ["elder_id"])
    op.create_index(op.f("ix_documents_uploaded_by_user_id"), "documents", ["uploaded_by_user_id"])

    op.create_table(
        "document_history",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("actor_user_id", sa.Uuid(), nullable=False),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("summary", sa.String(length=255), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "event_type IN ("
            "'UPLOADED', 'METADATA_UPDATED', 'OCR_PROCESSED', 'OCR_FAILED', "
            "'FIELDS_CORRECTED', 'ARCHIVED', 'DELETED'"
            ")",
            name=op.f("ck_document_history_event_type_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["actor_user_id"],
            ["profiles.id"],
            name=op.f("fk_document_history_actor_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_document_history_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_document_history_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_document_history")),
    )
    op.create_index(
        op.f("ix_document_history_actor_user_id"), "document_history", ["actor_user_id"]
    )
    op.create_index(
        "ix_document_history_document_created", "document_history", ["document_id", "created_at"]
    )
    op.create_index(op.f("ix_document_history_document_id"), "document_history", ["document_id"])
    op.create_index(op.f("ix_document_history_elder_id"), "document_history", ["elder_id"])

    op.create_table(
        "government_schemes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("slug", sa.String(length=120), nullable=False),
        sa.Column("title", sa.String(length=240), nullable=False),
        sa.Column("title_hi", sa.String(length=240), nullable=True),
        sa.Column("title_mr", sa.String(length=240), nullable=True),
        sa.Column("authority", sa.String(length=200), nullable=False),
        sa.Column("authority_level", sa.String(length=20), nullable=False),
        sa.Column("state_code", sa.String(length=16), nullable=True),
        sa.Column("category", sa.String(length=48), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("benefits_summary", sa.Text(), nullable=False),
        sa.Column("application_process", sa.Text(), nullable=False),
        sa.Column("official_source_url", sa.String(length=500), nullable=False),
        sa.Column("required_document_categories", json_type, nullable=False),
        sa.Column("eligibility_rules", json_type, nullable=False),
        sa.Column("rule_version", sa.String(length=32), server_default="2026.1", nullable=False),
        sa.Column("is_verified", sa.Boolean(), server_default="false", nullable=False),
        sa.Column(
            "source_type", sa.String(length=32), server_default="VERIFIED_OFFICIAL", nullable=False
        ),
        sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "authority_level IN ('CENTRAL', 'STATE')",
            name=op.f("ck_government_schemes_authority_level_valid"),
        ),
        sa.CheckConstraint(
            "category IN ("
            "'SENIOR_CITIZEN_WELFARE', 'PENSION', 'HEALTHCARE', 'FINANCIAL_ASSISTANCE', "
            "'DISABILITY_SUPPORT', 'HOUSING', 'FOOD_SECURITY', 'STATE_WELFARE', 'CENTRAL_WELFARE'"
            ")",
            name=op.f("ck_government_schemes_category_valid"),
        ),
        sa.CheckConstraint(
            "source_type IN ('VERIFIED_OFFICIAL', 'ADMIN_MANAGED', 'UNVERIFIED_COMMUNITY')",
            name=op.f("ck_government_schemes_source_type_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_government_schemes_created_by_user_id_profiles"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_government_schemes")),
        sa.UniqueConstraint("slug", name=op.f("uq_government_schemes_slug")),
    )
    op.create_index(
        "ix_government_schemes_active_category", "government_schemes", ["is_active", "category"]
    )

    op.create_table(
        "saved_schemes",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=True),
        sa.Column("scheme_id", sa.Uuid(), nullable=False),
        sa.Column("notes", sa.String(length=500), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_saved_schemes_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["scheme_id"],
            ["government_schemes.id"],
            name=op.f("fk_saved_schemes_scheme_id_government_schemes"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["profiles.id"],
            name=op.f("fk_saved_schemes_user_id_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_saved_schemes")),
        sa.UniqueConstraint("user_id", "scheme_id", name="uq_saved_schemes_user_scheme"),
    )
    op.create_index(op.f("ix_saved_schemes_elder_id"), "saved_schemes", ["elder_id"])
    op.create_index(op.f("ix_saved_schemes_scheme_id"), "saved_schemes", ["scheme_id"])
    op.create_index(op.f("ix_saved_schemes_user_id"), "saved_schemes", ["user_id"])

    op.create_table(
        "eligibility_evaluations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("scheme_id", sa.Uuid(), nullable=False),
        sa.Column("evaluated_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.Column("result_status", sa.String(length=32), nullable=False),
        sa.Column("input_snapshot", json_type, nullable=False),
        sa.Column("matched_rules", json_type, nullable=False),
        sa.Column("unmet_rules", json_type, nullable=False),
        sa.Column("missing_inputs", json_type, nullable=False),
        sa.Column("missing_documents", json_type, nullable=False),
        sa.Column("contradictions", json_type, nullable=False),
        sa.Column("rule_sources", json_type, nullable=False),
        sa.Column("disclaimer", sa.String(length=400), nullable=False),
        sa.Column("evaluated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "result_status IN ('ELIGIBLE', 'POTENTIALLY_ELIGIBLE', 'INELIGIBLE', 'INSUFFICIENT_INFO')",
            name=op.f("ck_eligibility_evaluations_result_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_eligibility_evaluations_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["evaluated_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_eligibility_evaluations_evaluated_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["scheme_id"],
            ["government_schemes.id"],
            name=op.f("fk_eligibility_evaluations_scheme_id_government_schemes"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_eligibility_evaluations")),
    )
    op.create_index(
        "ix_eligibility_elder_scheme_eval",
        "eligibility_evaluations",
        ["elder_id", "scheme_id", "evaluated_at"],
    )
    op.create_index(
        op.f("ix_eligibility_evaluations_elder_id"), "eligibility_evaluations", ["elder_id"]
    )
    op.create_index(
        op.f("ix_eligibility_evaluations_evaluated_by_user_id"),
        "eligibility_evaluations",
        ["evaluated_by_user_id"],
    )
    op.create_index(
        op.f("ix_eligibility_evaluations_scheme_id"), "eligibility_evaluations", ["scheme_id"]
    )

    op.create_table(
        "benefit_applications",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("scheme_id", sa.Uuid(), nullable=False),
        sa.Column("eligibility_evaluation_id", sa.Uuid(), nullable=True),
        sa.Column("created_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("status", sa.String(length=40), server_default="DRAFT", nullable=False),
        sa.Column("applicant_snapshot", json_type, nullable=False),
        sa.Column(
            "submission_mode",
            sa.String(length=32),
            server_default="GUIDED_MANUAL",
            nullable=False,
        ),
        sa.Column("official_portal_url", sa.String(length=500), nullable=True),
        sa.Column("external_reference_number", sa.String(length=120), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status_changed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("next_followup_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.CheckConstraint(
            "status IN ("
            "'DRAFT', 'READY_FOR_REVIEW', 'SUBMITTED', 'UNDER_REVIEW', "
            "'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'WITHDRAWN'"
            ")",
            name=op.f("ck_benefit_applications_status_valid"),
        ),
        sa.CheckConstraint(
            "submission_mode IN ('GUIDED_MANUAL', 'OFFICIAL_PORTAL_REDIRECT')",
            name=op.f("ck_benefit_applications_submission_mode_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_benefit_applications_created_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_benefit_applications_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["eligibility_evaluation_id"],
            ["eligibility_evaluations.id"],
            name=op.f("fk_benefit_applications_eligibility_evaluation_id_eligibility_evaluations"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["scheme_id"],
            ["government_schemes.id"],
            name=op.f("fk_benefit_applications_scheme_id_government_schemes"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_benefit_applications")),
    )
    op.create_index(
        op.f("ix_benefit_applications_created_by_user_id"),
        "benefit_applications",
        ["created_by_user_id"],
    )
    op.create_index(op.f("ix_benefit_applications_elder_id"), "benefit_applications", ["elder_id"])
    op.create_index(
        "ix_benefit_applications_elder_status", "benefit_applications", ["elder_id", "status"]
    )
    op.create_index(
        op.f("ix_benefit_applications_scheme_id"), "benefit_applications", ["scheme_id"]
    )

    op.create_table(
        "application_documents",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("document_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("required_category", sa.String(length=48), nullable=True),
        sa.Column("attached_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("notes", sa.String(length=300), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["benefit_applications.id"],
            name=op.f("fk_application_documents_application_id_benefit_applications"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["attached_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_application_documents_attached_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["document_id"],
            ["documents.id"],
            name=op.f("fk_application_documents_document_id_documents"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_application_documents_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_application_documents")),
        sa.UniqueConstraint(
            "application_id", "document_id", name="uq_application_documents_app_doc"
        ),
    )
    op.create_index(
        op.f("ix_application_documents_application_id"), "application_documents", ["application_id"]
    )
    op.create_index(
        op.f("ix_application_documents_document_id"), "application_documents", ["document_id"]
    )
    op.create_index(
        op.f("ix_application_documents_elder_id"), "application_documents", ["elder_id"]
    )

    op.create_table(
        "application_status_history",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("application_id", sa.Uuid(), nullable=False),
        sa.Column("elder_id", sa.Uuid(), nullable=False),
        sa.Column("changed_by_user_id", sa.Uuid(), nullable=False),
        sa.Column("from_status", sa.String(length=40), nullable=True),
        sa.Column("to_status", sa.String(length=40), nullable=False),
        sa.Column("notes", sa.String(length=400), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=now_default, nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["application_id"],
            ["benefit_applications.id"],
            name=op.f("fk_application_status_history_application_id_benefit_applications"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["changed_by_user_id"],
            ["profiles.id"],
            name=op.f("fk_application_status_history_changed_by_user_id_profiles"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["elder_id"],
            ["elder_profiles.id"],
            name=op.f("fk_application_status_history_elder_id_elder_profiles"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_application_status_history")),
    )
    op.create_index(
        "ix_app_status_history_app_created",
        "application_status_history",
        ["application_id", "created_at"],
    )
    op.create_index(
        op.f("ix_application_status_history_application_id"),
        "application_status_history",
        ["application_id"],
    )
    op.create_index(
        op.f("ix_application_status_history_elder_id"),
        "application_status_history",
        ["elder_id"],
    )


def downgrade() -> None:
    """Drop Phase 3 tables and revert extended role and reminder-type constraints."""
    op.drop_table("application_status_history")
    op.drop_table("application_documents")
    op.drop_table("benefit_applications")
    op.drop_table("eligibility_evaluations")
    op.drop_table("saved_schemes")
    op.drop_table("government_schemes")
    op.drop_table("document_history")
    op.drop_table("documents")
    op.drop_table("notification_preferences")

    with op.batch_alter_table("reminders", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_reminders_reminder_type_valid"), type_="check")
        batch_op.create_check_constraint(
            op.f("ck_reminders_reminder_type_valid"),
            "reminder_type IN ('MEDICATION', 'APPOINTMENT', 'FOLLOWUP', 'CARE_TASK', 'MISSED_DOSE')",
        )

    with op.batch_alter_table("user_roles", schema=None) as batch_op:
        batch_op.drop_constraint(op.f("ck_user_roles_role_valid"), type_="check")
        batch_op.create_check_constraint(
            op.f("ck_user_roles_role_valid"),
            "role IN ('ELDER', 'FAMILY', 'CARETAKER')",
        )
