import type { Highlight } from "../../types/dashboard";

function HighlightCard({
  artClassName,
  badge,
  title,
  details,
}: Highlight) {
  return (
    <div className="highlight-card">
      <div className={`clip-art ${artClassName}`}>
        <span>{badge}</span>
        <div className="play">▶</div>
      </div>
      <div className="clip-info">
        <strong>{title}</strong>
        <small>{details}</small>
      </div>
    </div>
  );
}

export default HighlightCard;
