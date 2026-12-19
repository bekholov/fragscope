export type NavigationId = "home" | "clips" | "league" | "profile";

export type NavigationItem = {
  id: NavigationId;
  icon: string;
  label: string;
};
