import type { LucideIcon } from "lucide-react";

export type StatCardProps = {
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
};

export type Highlight = {
  artClassName: "mirage" | "inferno" | "dust";
  badge: string;
  title: string;
  details: string;
};
