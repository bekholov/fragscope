import { useCallback, useState } from "react";
import { useLoad } from "../useLoad";
import { adminApi } from "./api";
import { agoFrom, logText } from "./format";
import { Failure, Page } from "./parts";

export function LogPage() {
  // The last entry of every page before this one.
  const [path, setPath] = useState<string[]>([]);
  const before = path.at(-1) ?? null;
  const { data, error, loading, reload } = useLoad(
    useCallback((signal: AbortSignal) => adminApi.log(before, signal), [before]),
  );
  const last = data?.entries.at(-1);
  return (
    <Page title="Jurnal" loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && (data.entries.length > 0
        ? (
          <ul className="log">
            {data.entries.map((entry) => (
              <li key={entry.id}>
                <strong>{logText(entry)}</strong>
                <p>{agoFrom(entry.createdAt)}, Telegram ID {entry.adminId}</p>
              </li>
            ))}
          </ul>
        )
        : <p className="empty">Paneldan hali hech narsa o‘zgartirilmagan.</p>)}
      {data && (before || data.hasNext) && (
        <div className="pages">
          <button type="button" disabled={!before} onClick={() => setPath(path.slice(0, -1))}>
            Yangiroq
          </button>
          <button
            type="button"
            disabled={!data.hasNext || !last}
            onClick={() => last && setPath([...path, last.id])}
          >
            Eskiroq
          </button>
        </div>
      )}
    </Page>
  );
}
