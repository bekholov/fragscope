import type { LucideIcon } from "lucide-react";

export type NavigationId = "home" | "matches" | "clips" | "friends" | "league" | "profile" | "help";

export type NavigationItem = {
  id: NavigationId;
  icon: LucideIcon;
  label: string;
};
