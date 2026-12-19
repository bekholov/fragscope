import type { StatCardProps } from "../../types/dashboard";

function StatCard({
  label,
  symbol,
  value,
  change,
  changeClassName,
}: StatCardProps) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <span className="stat-symbol">{symbol}</span>
      </div>
      <strong>{value}</strong>
      <small className={changeClassName}>{change}</small>
    </div>
  );
}

export default StatCard;
