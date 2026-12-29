import type { LucideIcon } from "lucide-react";

export type NavigationId = "home" | "matches" | "clips" | "growth" | "friends" | "league" | "profile" | "help";

export type NavigationItem = {
  id: NavigationId;
  icon: LucideIcon;
  label: string;
};
