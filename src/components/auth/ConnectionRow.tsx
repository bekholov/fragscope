import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";

type ConnectionRowProps = {
  icon: ReactNode;
  title: string;
  status: ReactNode;
  problem?: boolean;
  /** Unfinished connections start open, so the next step is in sight. */
  open?: boolean;
  children?: ReactNode;
};

function ConnectionRow({ icon, title, status, problem, open, children }: ConnectionRowProps) {
  const head = (
    <>
      <span className="connection-icon" aria-hidden="true">{icon}</span>
      <span className="connection-text">
        <strong>{title}</strong>
        <small className={problem ? "is-problem" : undefined}>{status}</small>
      </span>
    </>
  );
  if (!children) return <div className="connection"><div className="connection-head">{head}</div></div>;
  return (
    <details className="connection" open={open}>
      <summary className="connection-head">
        {head}
        <Ellipsis className="connection-more" size={22} aria-hidden="true" />
      </summary>
      <div className="connection-body">{children}</div>
    </details>
  );
}

export default ConnectionRow;
