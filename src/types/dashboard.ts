export type StatCardProps = {
  label: string;
  symbol: string;
  value: string;
  change: string;
  changeClassName: "positive" | "muted";
};

export type Highlight = {
  artClassName: "mirage" | "inferno" | "dust";
  badge: string;
  title: string;
  details: string;
};
