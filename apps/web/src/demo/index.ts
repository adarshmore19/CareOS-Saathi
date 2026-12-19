export {
  DEMO_ACCESS_TOKEN,
  DEMO_ROLE_COOKIE_NAME,
  DEMO_SESSION_CHANGE_EVENT,
  DEMO_SESSION_STORAGE_KEY,
  enterDemoMode,
  exitDemoMode,
  getActiveDemoUser,
  getApplicationMode,
  getDemoSession,
  isDemoModeActive,
  switchDemoAccount,
} from "@/demo/auth/demo-auth";

export {
  DEMO_ADMIN_USER_ID,
  DEMO_CARETAKER_USER_ID,
  DEMO_ELDER_USER_ID,
  DEMO_FAMILY_USER_ID,
  DEMO_USERS,
  findDemoUser,
  getDemoUserByRole,
} from "@/demo/auth/demo-users";

export {
  DEMO_DATA_RESET_EVENT,
  DEMO_DB_STORAGE_KEY,
  loadDemoDatabase,
  resetDemoDatabase,
} from "@/demo/storage/demo-storage";

export {
  demoApi,
  handleDemoApiRequest,
  handleDemoBlobRequest,
  handleDemoUploadRequest,
  setDemoLatencyMs,
} from "@/demo/api/demo-api-client";

export type {
  ApplicationMode,
  ApplicationServices,
  DemoActivityLogItem,
  DemoAdminAnalytics,
  DemoCareNote,
  DemoDatabaseState,
  DemoRole,
  DemoSession,
  DemoUser,
} from "@/demo/types/demo-types";
