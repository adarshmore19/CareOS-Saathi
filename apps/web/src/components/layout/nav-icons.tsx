import {
  ClipboardCheck,
  FileText,
  HeartHandshake,
  Home,
  Landmark,
  Pill,
  UserCheck,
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
  family: Users,
};
