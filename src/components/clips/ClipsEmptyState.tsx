type ClipsEmptyStateProps = {
  title?: string;
  description?: string;
};

function ClipsEmptyState({
  title = "No clips yet",
  description = "Your gaming highlights will appear here.",
}: ClipsEmptyStateProps) {
  return (
    <div className="clips-empty">
      <div className="empty-icon">▶</div>
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
  );
}

export default ClipsEmptyState;
