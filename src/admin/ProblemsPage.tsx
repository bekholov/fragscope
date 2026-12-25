import type { useLoad } from "../useLoad";
import { adminApi, type QueuedClip } from "./api";
import { agoFrom, errorName, momentPlace } from "./format";
import { ConfirmButton, Failure, Page } from "./parts";
import { ProblemList } from "./ProblemList";
import { useAction } from "./useAction";

function QueuedClipRow({ clip, onChange }: { clip: QueuedClip; onChange: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <li>
      <div>
        <strong>{clip.recording ? "Yozilyapti" : "Navbatda"}</strong>
        <span className="place">{momentPlace(clip)}</span>
        <p>{clip.userName ?? "Ismsiz foydalanuvchi"}, {agoFrom(clip.createdAt)}</p>
        {(error || clip.errorCode) && (
          <p className={error ? "is-error" : ""} role={error ? "alert" : undefined}>
            {error ?? errorName(clip.errorCode)}
          </p>
        )}
      </div>
      {!clip.recording && (
        <ConfirmButton
          label="Bekor qilish"
          question="Navbatdan olinsinmi?"
          busy={busy}
          onConfirm={() => void run(() => adminApi.cancelClip(clip.id)).then((worked) => {
            if (worked) onChange();
          })}
        />
      )}
    </li>
  );
}

export function ProblemsPage({ problems, onOpenUser }: {
  problems: ReturnType<typeof useLoad<Awaited<ReturnType<typeof adminApi.problems>>>>;
  onOpenUser: (id: string) => void;
}) {
  const { data, error, loading, reload } = problems;
  return (
    <Page title="Muammolar" loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && (
        <>
          {data.problems.length > 0
            ? <ProblemList problems={data.problems} onOpenUser={onOpenUser} onChange={reload} />
            : <p className="empty">Muammo yo‘q.</p>}
          <h2 className="group-title">Kliplar navbati</h2>
          {data.queue.length > 0
            ? (
              <ul className="clips">
                {data.queue.map((clip) => (
                  <QueuedClipRow key={clip.id} clip={clip} onChange={reload} />
                ))}
              </ul>
            )
            : <p className="empty">Navbat bo‘sh.</p>}
        </>
      )}
    </Page>
  );
}
