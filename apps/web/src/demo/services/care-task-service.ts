import type { CareTask, TaskPriority, TaskStatus } from "@careos-saathi/shared-types";
import { demoNowIso, nextDemoId } from "@/demo/data/seed-helpers";
import {
  appendDemoAudit,
  DemoHttpError,
  requireDemoUser,
  requireElderAccess,
} from "@/demo/services/access";
import { loadDemoDatabase, updateDemoDatabase } from "@/demo/storage/demo-storage";
import type { DemoCareNote } from "@/demo/types/demo-types";

export const demoCareTaskService = {
  listCareTasks(elderId: string): CareTask[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.careTasks
      .filter((t) => t.elderId === elderId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  createCareTask(
    elderId: string,
    payload: {
      title: string;
      description?: string | null;
      category: string;
      dueAt?: string | null;
      timezone?: string;
      assignedToUserId?: string | null;
      priority?: TaskPriority;
    }
  ): CareTask {
    if (!payload.title?.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Task title is required.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");

      if (payload.assignedToUserId) {
        const assigneeIsMember =
          db.elders.some(
            (e) =>
              e.id === elderId &&
              (e.userId === payload.assignedToUserId ||
                e.createdByUserId === payload.assignedToUserId)
          ) ||
          db.familyMemberships.some(
            (m) =>
              m.elderId === elderId &&
              m.familyUserId === payload.assignedToUserId &&
              m.status === "ACTIVE"
          ) ||
          db.caretakerAssignments.some(
            (a) =>
              a.elderId === elderId &&
              a.caretakerUserId === payload.assignedToUserId &&
              a.status === "ACTIVE"
          );
        if (!assigneeIsMember) {
          throw new DemoHttpError(
            403,
            "FORBIDDEN",
            "Task assignee must have an active relationship with this elder."
          );
        }
      }

      const now = demoNowIso();
      const task: CareTask = {
        id: nextDemoId("task"),
        elderId,
        title: payload.title.trim(),
        description: payload.description ?? null,
        category: payload.category || "DAILY_CARE",
        dueAt: payload.dueAt ?? null,
        timezone: payload.timezone ?? "Asia/Kolkata",
        assignedToUserId: payload.assignedToUserId ?? null,
        priority: payload.priority ?? "NORMAL",
        status: "PENDING",
        createdByUserId: user.id,
        completedByUserId: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      db.careTasks.unshift(task);
      appendDemoAudit(
        db,
        user,
        "CARE_TASK_CREATED",
        "care_task",
        task.id,
        `Created care task ${task.title}`
      );
      return task;
    });
  },

  assignCareTask(elderId: string, taskId: string, assignedToUserId: string | null): CareTask {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const task = db.careTasks.find((t) => t.id === taskId && t.elderId === elderId);
      if (!task) throw new DemoHttpError(404, "NOT_FOUND", "Care task not found.");
      task.assignedToUserId = assignedToUserId;
      task.updatedAt = demoNowIso();
      return task;
    });
  },

  changeStatus(elderId: string, taskId: string, status: TaskStatus): CareTask {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      const { access } = requireElderAccess(db, user, elderId, "VIEW_CARE");
      const task = db.careTasks.find((t) => t.id === taskId && t.elderId === elderId);
      if (!task) throw new DemoHttpError(404, "NOT_FOUND", "Care task not found.");
      const canManage = access.permissions.includes("MANAGE_CARE");
      const isAssignee = task.assignedToUserId === user.id;
      if (!canManage && !isAssignee) {
        throw new DemoHttpError(403, "FORBIDDEN", "Not authorized to update this care task.");
      }
      if (!canManage && status === "CANCELLED") {
        throw new DemoHttpError(
          403,
          "FORBIDDEN",
          "Only authorized care managers can cancel tasks."
        );
      }
      const now = demoNowIso();
      task.status = status;
      task.completedByUserId = status === "COMPLETED" ? user.id : null;
      task.completedAt = status === "COMPLETED" ? now : null;
      task.updatedAt = now;
      appendDemoAudit(
        db,
        user,
        "CARE_TASK_STATUS_CHANGED",
        "care_task",
        task.id,
        `Updated task ${task.title} to ${status}`
      );
      return task;
    });
  },

  deleteCareTask(elderId: string, taskId: string): { deleted: string } {
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const idx = db.careTasks.findIndex((t) => t.id === taskId && t.elderId === elderId);
      if (idx === -1) throw new DemoHttpError(404, "NOT_FOUND", "Care task not found.");
      const removed = db.careTasks[idx]!;
      db.careTasks.splice(idx, 1);
      appendDemoAudit(
        db,
        user,
        "CARE_TASK_DELETED",
        "care_task",
        taskId,
        `Deleted care task ${removed.title}`
      );
      return { deleted: taskId };
    });
  },

  listCareNotes(elderId: string): DemoCareNote[] {
    const db = loadDemoDatabase();
    const user = requireDemoUser(db);
    requireElderAccess(db, user, elderId, "VIEW_CARE");
    return db.careNotes
      .filter((n) => n.elderId === elderId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  addCareNote(elderId: string, content: string): DemoCareNote {
    if (!content.trim()) {
      throw new DemoHttpError(422, "VALIDATION_ERROR", "Care note cannot be empty.");
    }
    return updateDemoDatabase((db) => {
      const user = requireDemoUser(db);
      requireElderAccess(db, user, elderId, "MANAGE_CARE");
      const note: DemoCareNote = {
        id: nextDemoId("cnote"),
        elderId,
        authorUserId: user.id,
        authorName: user.fullName,
        content: content.trim(),
        createdAt: demoNowIso(),
      };
      db.careNotes.unshift(note);
      appendDemoAudit(
        db,
        user,
        "CARE_NOTE_ADDED",
        "care_note",
        note.id,
        "Added care activity note"
      );
      return note;
    });
  },
};
