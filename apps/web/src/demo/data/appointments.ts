import type { Appointment, HealthFollowup } from "@careos-saathi/shared-types";
import {
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
  DEMO_ISOLATED_ELDER_USER_ID,
} from "@/demo/auth/demo-users";
import { DEMO_ELDER_MOHAN_ID, DEMO_ELDER_SAVITA_ID } from "@/demo/data/elders";
import { isoDateTimeOffset } from "@/demo/data/seed-helpers";

export function createSeedAppointments(seededAt: string): {
  appointments: Appointment[];
  followups: HealthFollowup[];
} {
  const appointments: Appointment[] = [
    {
      id: "appt-demo-cardiology",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Quarterly Cardiology Consultation",
      doctorName: "Dr. Arvind Joshi",
      hospitalOrClinic: "Ruby Hall Clinic, Pune",
      appointmentType: "SPECIALIST_FOLLOWUP",
      scheduledAt: isoDateTimeOffset(2, 11, 0),
      timezone: "Asia/Kolkata",
      location: "OPD Wing B, Room 204, Sassoon Road, Pune",
      notes: "Carry fasting lipid report and blood pressure logbook.",
      status: "SCHEDULED",
      createdByUserId: DEMO_FAMILY_USER_ID,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "appt-demo-ophthalmology",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Annual Cataract & Retina Screening",
      doctorName: "Dr. Pradnya Kulkarni",
      hospitalOrClinic: "Deenanath Mangeshkar Hospital",
      appointmentType: "EYE_CHECKUP",
      scheduledAt: isoDateTimeOffset(6, 16, 30),
      timezone: "Asia/Kolkata",
      location: "Erandwane, Pune",
      notes: "Avoid driving back after pupil dilation drops; Rahul accompanying.",
      status: "SCHEDULED",
      createdByUserId: DEMO_ELDER_USER_ID,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "appt-demo-completed-gp",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "General Physician Routine Review",
      doctorName: "Dr. Sunita Gokhale",
      hospitalOrClinic: "Kothrud Polyclinic",
      appointmentType: "CHECKUP",
      scheduledAt: isoDateTimeOffset(-10, 10, 30),
      timezone: "Asia/Kolkata",
      location: "Karve Statue Road, Kothrud",
      notes: "Vitals steady; continue current routine.",
      status: "COMPLETED",
      createdByUserId: DEMO_ELDER_USER_ID,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "appt-demo-mohan-isolated",
      elderId: DEMO_ELDER_MOHAN_ID,
      title: "Nagpur Ortho Checkup",
      doctorName: "Dr. Kamble",
      hospitalOrClinic: "Orange City Clinic",
      appointmentType: "CHECKUP",
      scheduledAt: isoDateTimeOffset(3, 10, 0),
      timezone: "Asia/Kolkata",
      location: "Nagpur",
      notes: null,
      status: "SCHEDULED",
      createdByUserId: DEMO_ISOLATED_ELDER_USER_ID,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  const followups: HealthFollowup[] = [
    {
      id: "fu-demo-blood-panel",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Fasting HbA1c & Lipid Blood Sample",
      description: "Book morning home sample collection before Thursday's cardiology visit.",
      dueAt: isoDateTimeOffset(1, 7, 30),
      timezone: "Asia/Kolkata",
      status: "PENDING",
      relatedAppointmentId: "appt-demo-cardiology",
      createdByUserId: DEMO_FAMILY_USER_ID,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
    {
      id: "fu-demo-glasses-pickup",
      elderId: DEMO_ELDER_SAVITA_ID,
      title: "Verify Reading Glasses Prescription Slip",
      description: "Keep updated lens prescription copy inside Documents folder.",
      dueAt: isoDateTimeOffset(7, 17, 0),
      timezone: "Asia/Kolkata",
      status: "PENDING",
      relatedAppointmentId: "appt-demo-ophthalmology",
      createdByUserId: DEMO_ELDER_USER_ID,
      completedAt: null,
      createdAt: seededAt,
      updatedAt: seededAt,
    },
  ];

  return { appointments, followups };
}
