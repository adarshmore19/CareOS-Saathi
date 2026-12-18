import {
  ClipboardCheck,
  FileText,
  HeartHandshake,
  Home,
  Landmark,
  Mic,
  Pill,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavSectionId } from "@/lib/navigation";

export const NAV_SECTION_ICONS: Record<NavSectionId, LucideIcon> = {
  overview: Home,
  "elder-dashboard": UserCheck,
  "family-dashboard": Users,
  "caretaker-dashboard": HeartHandshake,
  "my-care": HeartHandshake,
  medications: Pill,
  documents: FileText,
  schemes: Landmark,
  applications: ClipboardCheck,
  voice: Mic,
  family: Users,
  profile: UserCog,
  settings: Settings,
  admin: ShieldCheck,
};
