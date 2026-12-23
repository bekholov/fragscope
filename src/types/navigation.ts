import type { LucideIcon } from "lucide-react";

export type NavigationId = "home" | "matches" | "clips" | "league" | "profile";

export type NavigationItem = {
  id: NavigationId;
  icon: LucideIcon;
  label: string;
};
