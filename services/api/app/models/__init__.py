"""SQLAlchemy ORM models package."""

from app.models.base import Base, TimestampMixin
from app.models.care import (
    Appointment,
    CareTask,
    HealthFollowup,
    Medication,
    MedicationLog,
    MedicationSchedule,
    Notification,
    NotificationPreference,
    Reminder,
)
from app.models.documents import DocumentHistory, ElderDocument
from app.models.identity import (
    AuditLog,
    CaretakerAssignment,
    ConsentRecord,
    ElderProfile,
    FamilyMembership,
    Invitation,
    Profile,
    UserRole,
)
from app.models.schemes import (
    ApplicationDocument,
    ApplicationStatusHistory,
    BenefitApplication,
    EligibilityEvaluation,
    GovernmentScheme,
    SavedScheme,
)

__all__ = [
    "ApplicationDocument",
    "ApplicationStatusHistory",
    "Appointment",
    "AuditLog",
    "Base",
    "BenefitApplication",
    "CareTask",
    "CaretakerAssignment",
    "ConsentRecord",
    "DocumentHistory",
    "ElderDocument",
    "ElderProfile",
    "EligibilityEvaluation",
    "FamilyMembership",
    "GovernmentScheme",
    "HealthFollowup",
    "Invitation",
    "Medication",
    "MedicationLog",
    "MedicationSchedule",
    "Notification",
    "NotificationPreference",
    "Profile",
    "Reminder",
    "SavedScheme",
    "TimestampMixin",
    "UserRole",
]
