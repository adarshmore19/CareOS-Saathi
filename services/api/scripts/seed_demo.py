"""Idempotent CLI seeder for verified government schemes and synthetic dev/demo data."""

import argparse
import asyncio
import hashlib
import os
import sys
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from uuid import UUID

import httpx

API_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API_DIR))

from app.core.config import get_settings  # noqa: E402
from app.core.database import create_db_engine  # noqa: E402
from app.models.care import (  # noqa: E402
    Appointment,
    CareTask,
    Medication,
    MedicationSchedule,
    NotificationPreference,
)
from app.models.documents import DocumentHistory, ElderDocument  # noqa: E402
from app.models.identity import (  # noqa: E402
    CaretakerAssignment,
    ConsentRecord,
    ElderProfile,
    FamilyMembership,
    Profile,
    UserRole,
)
from app.models.schemes import (  # noqa: E402
    ApplicationDocument,
    ApplicationStatusHistory,
    BenefitApplication,
    EligibilityEvaluation,
    GovernmentScheme,
    SavedScheme,
)
from app.services.eligibility_service import evaluate_scheme_rules  # noqa: E402
from app.services.verified_schemes_catalog import VERIFIED_SCHEMES_CATALOG  # noqa: E402
from sqlalchemy import select  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker  # noqa: E402

# Clearly synthetic demo identities (never real user records)
DEMO_ELDER_USER_ID = UUID("00000000-0000-4000-8000-000000000101")
DEMO_FAMILY_USER_ID = UUID("00000000-0000-4000-8000-000000000102")
DEMO_CARETAKER_USER_ID = UUID("00000000-0000-4000-8000-000000000103")
DEMO_ADMIN_USER_ID = UUID("00000000-0000-4000-8000-000000000104")
DEMO_ELDER_PROFILE_ID = UUID("00000000-0000-4000-8000-000000000201")
DEMO_MED_ID = UUID("00000000-0000-4000-8000-000000000301")
DEMO_SCHED_ID = UUID("00000000-0000-4000-8000-000000000302")
DEMO_APPT_ID = UUID("00000000-0000-4000-8000-000000000303")
DEMO_TASK_ID = UUID("00000000-0000-4000-8000-000000000304")
DEMO_DOC_ID = UUID("00000000-0000-4000-8000-000000000401")
DEMO_APP_ID = UUID("00000000-0000-4000-8000-000000000501")

DEMO_USERS: tuple[tuple[UUID, str, str, str, str], ...] = (
    (
        DEMO_ELDER_USER_ID,
        "Asha Deshmukh (Demo Elder)",
        "demo-elder@careos-saathi.example",
        "mr",
        "ELDER",
    ),
    (
        DEMO_FAMILY_USER_ID,
        "Rohan Deshmukh (Demo Family)",
        "demo-family@careos-saathi.example",
        "en",
        "FAMILY",
    ),
    (
        DEMO_CARETAKER_USER_ID,
        "Meera Kulkarni (Demo Caretaker)",
        "demo-caretaker@careos-saathi.example",
        "hi",
        "CARETAKER",
    ),
    (
        DEMO_ADMIN_USER_ID,
        "Saathi Coordinator (Demo Admin)",
        "demo-admin@careos-saathi.example",
        "en",
        "ADMIN",
    ),
)


async def seed_verified_schemes(session: AsyncSession) -> list[GovernmentScheme]:
    """Idempotently upsert the verified Maharashtra & Central schemes catalog."""
    stored: list[GovernmentScheme] = []
    for entry in VERIFIED_SCHEMES_CATALOG:
        existing = await session.scalar(
            select(GovernmentScheme).where(GovernmentScheme.slug == entry["slug"])
        )
        if existing is None:
            scheme = GovernmentScheme(**entry)
            session.add(scheme)
            await session.flush()
            stored.append(scheme)
        else:
            stored.append(existing)
    return stored


async def seed_synthetic_demo_workspace(session: AsyncSession) -> None:
    """Populate clearly synthetic demo users, elder profile, care data, and application."""
    for uid, name, email, lang, role in DEMO_USERS:
        prof = await session.scalar(select(Profile).where(Profile.id == uid))
        if prof is None:
            session.add(
                Profile(
                    id=uid,
                    full_name=name,
                    email=email,
                    preferred_language=lang,
                    onboarding_completed=True,
                )
            )
            await session.flush()
        existing_role = await session.scalar(
            select(UserRole).where(UserRole.user_id == uid, UserRole.role == role)
        )
        if existing_role is None:
            session.add(UserRole(user_id=uid, role=role))
        pref_stmt = select(NotificationPreference).where(NotificationPreference.user_id == uid)
        if await session.scalar(pref_stmt) is None:
            session.add(NotificationPreference(user_id=uid))

    elder = await session.scalar(
        select(ElderProfile).where(ElderProfile.id == DEMO_ELDER_PROFILE_ID)
    )
    if elder is None:
        elder = ElderProfile(
            id=DEMO_ELDER_PROFILE_ID,
            user_id=DEMO_ELDER_USER_ID,
            created_by_user_id=DEMO_ELDER_USER_ID,
            full_name="Asha Deshmukh (Synthetic Demo Elder)",
            date_of_birth=date(1954, 5, 12),
            gender="FEMALE",
            preferred_language="mr",
            address="Demo Ward, Pune, Maharashtra 411001",
        )
        session.add(elder)
        await session.flush()

    if (
        await session.scalar(
            select(FamilyMembership).where(
                FamilyMembership.elder_id == DEMO_ELDER_PROFILE_ID,
                FamilyMembership.family_user_id == DEMO_FAMILY_USER_ID,
            )
        )
        is None
    ):
        session.add(
            FamilyMembership(
                elder_id=DEMO_ELDER_PROFILE_ID,
                family_user_id=DEMO_FAMILY_USER_ID,
                relationship_label="SON",
                permission_level="FULL_GUARDIAN",
                status="ACTIVE",
            )
        )

    if (
        await session.scalar(
            select(CaretakerAssignment).where(
                CaretakerAssignment.elder_id == DEMO_ELDER_PROFILE_ID,
                CaretakerAssignment.caretaker_user_id == DEMO_CARETAKER_USER_ID,
            )
        )
        is None
    ):
        session.add(
            CaretakerAssignment(
                elder_id=DEMO_ELDER_PROFILE_ID,
                caretaker_user_id=DEMO_CARETAKER_USER_ID,
                permission_level="CARE_ASSISTANT",
                status="ACTIVE",
            )
        )

    if (
        await session.scalar(
            select(ConsentRecord).where(
                ConsentRecord.elder_id == DEMO_ELDER_PROFILE_ID,
                ConsentRecord.granted_by_user_id == DEMO_ELDER_USER_ID,
                ConsentRecord.consent_type == "PLATFORM_CARE_COORDINATION",
            )
        )
        is None
    ):
        session.add(
            ConsentRecord(
                elder_id=DEMO_ELDER_PROFILE_ID,
                granted_by_user_id=DEMO_ELDER_USER_ID,
                consent_type="PLATFORM_CARE_COORDINATION",
                status="GRANTED",
            )
        )

    if await session.scalar(select(Medication).where(Medication.id == DEMO_MED_ID)) is None:
        session.add(
            Medication(
                id=DEMO_MED_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                name="Sample Vitamin D3 Supplement (Demo Entry)",
                description="Synthetic demo care entry only",
                dosage="1 tablet",
                dosage_unit="tablet",
                instructions="After morning meal (demo placeholder)",
                start_date=date.today(),
                status="ACTIVE",
                created_by_user_id=DEMO_FAMILY_USER_ID,
            )
        )
        await session.flush()
        session.add(
            MedicationSchedule(
                id=DEMO_SCHED_ID,
                medication_id=DEMO_MED_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                schedule_type="DAILY",
                scheduled_time=time(9, 0),
                recurrence_config={"times": ["09:00"]},
                timezone="Asia/Kolkata",
                start_date=date.today(),
                is_active=True,
                created_by_user_id=DEMO_FAMILY_USER_ID,
            )
        )

    if await session.scalar(select(Appointment).where(Appointment.id == DEMO_APPT_ID)) is None:
        session.add(
            Appointment(
                id=DEMO_APPT_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                title="Routine Annual Checkup (Synthetic Demo)",
                doctor_name="Dr. S. Joshi (Synthetic)",
                hospital_or_clinic="Community Health Clinic",
                appointment_type="GENERAL_CHECKUP",
                scheduled_at=datetime.now(UTC) + timedelta(days=3),
                timezone="Asia/Kolkata",
                status="SCHEDULED",
                created_by_user_id=DEMO_FAMILY_USER_ID,
            )
        )

    if await session.scalar(select(CareTask).where(CareTask.id == DEMO_TASK_ID)) is None:
        session.add(
            CareTask(
                id=DEMO_TASK_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                title="Verify Income Certificate Renewal Date (Demo)",
                category="DOCUMENTS",
                due_at=datetime.now(UTC) + timedelta(days=5),
                timezone="Asia/Kolkata",
                assigned_to_user_id=DEMO_CARETAKER_USER_ID,
                priority="NORMAL",
                status="PENDING",
                created_by_user_id=DEMO_FAMILY_USER_ID,
            )
        )

    if await session.scalar(select(ElderDocument).where(ElderDocument.id == DEMO_DOC_ID)) is None:
        raw = "SYNTHETIC DEMO DOCUMENT - SAMPLE INCOME CERTIFICATE MH ANNUAL INCOME RS 18000"
        session.add(
            ElderDocument(
                id=DEMO_DOC_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                uploaded_by_user_id=DEMO_FAMILY_USER_ID,
                title="Sample Income Certificate (Synthetic Demo)",
                category="INCOME_CERTIFICATE",
                file_name="demo_income_certificate.pdf",
                mime_type="application/pdf",
                file_size_bytes=len(raw),
                storage_bucket="elder-documents",
                storage_path=f"{DEMO_ELDER_PROFILE_ID}/{DEMO_DOC_ID}/demo_income_certificate.pdf",
                sha256_checksum=hashlib.sha256(raw.encode("utf-8")).hexdigest(),
                issue_date=date.today() - timedelta(days=60),
                expiry_date=date.today() + timedelta(days=20),
                ocr_status="COMPLETED",
                ocr_provider="demo_seed",
                ocr_raw_text=raw,
                ocr_extracted_fields={"income_amount_detected": 18000},
                verified_fields={"incomeAmountInr": 18000, "stateCode": "MH"},
                is_verified_by_user=True,
                verified_by_user_id=DEMO_FAMILY_USER_ID,
                verified_at=datetime.now(UTC),
            )
        )
        await session.flush()
        session.add(
            DocumentHistory(
                document_id=DEMO_DOC_ID,
                elder_id=DEMO_ELDER_PROFILE_ID,
                actor_user_id=DEMO_FAMILY_USER_ID,
                event_type="UPLOADED",
                summary="Synthetic demo document seeded for walkthrough.",
            )
        )

    schemes = await seed_verified_schemes(session)
    if schemes:
        first_scheme = schemes[0]
        if (
            await session.scalar(
                select(SavedScheme).where(
                    SavedScheme.user_id == DEMO_ELDER_USER_ID,
                    SavedScheme.scheme_id == first_scheme.id,
                )
            )
            is None
        ):
            session.add(
                SavedScheme(
                    user_id=DEMO_ELDER_USER_ID,
                    elder_id=DEMO_ELDER_PROFILE_ID,
                    scheme_id=first_scheme.id,
                )
            )

        if (
            await session.scalar(
                select(BenefitApplication).where(BenefitApplication.id == DEMO_APP_ID)
            )
            is None
        ):
            output = evaluate_scheme_rules(
                rules=list(first_scheme.eligibility_rules or []),
                required_documents=list(first_scheme.required_document_categories or []),
                raw_inputs={"state_code": "MH", "annual_income_inr": 18000, "bpl_status": False},
                elder_dob=elder.date_of_birth,
                uploaded_document_categories={"INCOME_CERTIFICATE"},
            )
            eval_row = EligibilityEvaluation(
                elder_id=DEMO_ELDER_PROFILE_ID,
                scheme_id=first_scheme.id,
                evaluated_by_user_id=DEMO_FAMILY_USER_ID,
                rule_version=first_scheme.rule_version,
                result_status=output.result_status,
                input_snapshot=output.input_snapshot,
                matched_rules=output.matched_rules,
                unmet_rules=output.unmet_rules,
                missing_inputs=output.missing_inputs,
                missing_documents=output.missing_documents,
                contradictions=output.contradictions,
                rule_sources=output.rule_sources,
                disclaimer=output.disclaimer,
                evaluated_at=datetime.now(UTC),
            )
            session.add(eval_row)
            await session.flush()

            session.add(
                BenefitApplication(
                    id=DEMO_APP_ID,
                    elder_id=DEMO_ELDER_PROFILE_ID,
                    scheme_id=first_scheme.id,
                    eligibility_evaluation_id=eval_row.id,
                    created_by_user_id=DEMO_FAMILY_USER_ID,
                    status="READY_FOR_REVIEW",
                    applicant_snapshot={"elderName": elder.full_name, "stateCode": "MH"},
                    submission_mode="GUIDED_MANUAL",
                    official_portal_url=first_scheme.official_source_url,
                    last_status_changed_at=datetime.now(UTC),
                )
            )
            await session.flush()
            session.add(
                ApplicationDocument(
                    application_id=DEMO_APP_ID,
                    document_id=DEMO_DOC_ID,
                    elder_id=DEMO_ELDER_PROFILE_ID,
                    required_category="INCOME_CERTIFICATE",
                    attached_by_user_id=DEMO_FAMILY_USER_ID,
                )
            )
            session.add(
                ApplicationStatusHistory(
                    application_id=DEMO_APP_ID,
                    elder_id=DEMO_ELDER_PROFILE_ID,
                    changed_by_user_id=DEMO_FAMILY_USER_ID,
                    from_status=None,
                    to_status="DRAFT",
                    notes="Seeded synthetic demo application.",
                )
            )
            session.add(
                ApplicationStatusHistory(
                    application_id=DEMO_APP_ID,
                    elder_id=DEMO_ELDER_PROFILE_ID,
                    changed_by_user_id=DEMO_FAMILY_USER_ID,
                    from_status="DRAFT",
                    to_status="READY_FOR_REVIEW",
                    notes="Synthetic document attached; ready for guided portal review.",
                )
            )


async def provision_supabase_auth_demo_users(
    *,
    supabase_url: str,
    service_role_key: str,
    demo_password: str,
) -> int:
    """Idempotently create or update confirmed GoTrue demo accounts matching synthetic UUIDs."""
    if len(demo_password) < 8:
        raise RuntimeError("Demo user password must be at least 8 characters long.")
    if service_role_key.startswith("replace-with-"):
        raise RuntimeError("Real SUPABASE_SERVICE_ROLE_KEY required to provision Auth demo users.")

    headers = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
    }
    base_admin = f"{supabase_url.rstrip('/')}/auth/v1/admin/users"
    provisioned = 0

    async with httpx.AsyncClient(timeout=20.0) as client:
        for uid, name, email, lang, _role in DEMO_USERS:
            payload = {
                "email": email,
                "password": demo_password,
                "email_confirm": True,
                "user_metadata": {"full_name": name, "preferred_language": lang},
            }
            existing = await client.get(f"{base_admin}/{uid}", headers=headers)
            if existing.status_code == 200:
                resp = await client.put(f"{base_admin}/{uid}", headers=headers, json=payload)
            else:
                resp = await client.post(
                    base_admin,
                    headers=headers,
                    json={"id": str(uid), **payload},
                )
            if resp.status_code not in (200, 201):
                raise RuntimeError(
                    f"GoTrue admin provisioning failed for {email} (status {resp.status_code})."
                )
            returned_id = resp.json().get("id")
            if returned_id != str(uid):
                raise RuntimeError(f"GoTrue returned unexpected UUID for {email}.")
            provisioned += 1
    return provisioned


async def run_seed(
    *,
    schemes_only: bool,
    confirm_dev_seed: bool,
    demo_password: str | None = None,
) -> None:
    """Execute verified scheme seeding and optional synthetic dev workspace seeding."""
    settings = get_settings()
    if settings.app_env == "production" and not schemes_only:
        raise RuntimeError("Synthetic demo seeding is strictly forbidden when APP_ENV=production.")
    if not schemes_only and not confirm_dev_seed:
        raise RuntimeError("Pass --confirm-dev-seed to insert synthetic dev demo data.")

    if not schemes_only and demo_password:
        auth_count = await provision_supabase_auth_demo_users(
            supabase_url=settings.supabase_url,
            service_role_key=settings.supabase_service_role_key.get_secret_value(),
            demo_password=demo_password,
        )
        print(f"Provisioned {auth_count} confirmed Supabase Auth demo user(s).")

    engine = create_db_engine(settings)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with session_factory() as session:
            schemes = await seed_verified_schemes(session)
            if not schemes_only:
                await seed_synthetic_demo_workspace(session)
            await session.commit()
            print(f"Seeded {len(schemes)} verified government schemes.")
            if not schemes_only:
                print(
                    "Seeded synthetic development demo workspace (elder, family, caretaker, admin)."
                )
    finally:
        await engine.dispose()


def main() -> int:
    parser = argparse.ArgumentParser(description="CareOS Saathi reproducible development seeder.")
    parser.add_argument(
        "--schemes-only",
        action="store_true",
        help="Insert/verify public government scheme catalog without demo user accounts.",
    )
    parser.add_argument(
        "--confirm-dev-seed",
        action="store_true",
        help="Confirm inserting synthetic demo users and sample records (non-production only).",
    )
    parser.add_argument(
        "--demo-password",
        default=None,
        help=(
            "Optional password (min 8 chars) to provision confirmed Supabase Auth demo logins; "
            "defaults to DEMO_USER_PASSWORD env var if set."
        ),
    )
    args = parser.parse_args()
    resolved_password = args.demo_password or os.environ.get("DEMO_USER_PASSWORD")
    asyncio.run(
        run_seed(
            schemes_only=args.schemes_only,
            confirm_dev_seed=args.confirm_dev_seed,
            demo_password=resolved_password,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
