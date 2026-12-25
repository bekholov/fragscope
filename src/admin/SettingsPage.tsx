import { useState } from "react";
import { useLoad } from "../useLoad";
import { adminApi, type Notice, type SwitchName } from "./api";
import { switchNames } from "./format";
import { Failure, Page } from "./parts";
import { useAction } from "./useAction";

function SwitchRow({ name, enabled, onChange }: {
  name: SwitchName;
  enabled: boolean;
  onChange: () => void;
}) {
  const { busy, error, run } = useAction();
  const { title, off } = switchNames[name];
  return (
    <li>
      <div>
        <strong id={`switch-${name}`}>{title}</strong>
        <p>{off}</p>
        {error && <p className="is-error" role="alert">{error}</p>}
      </div>
      <button
        type="button"
        role="switch"
        className="switch"
        aria-checked={enabled}
        aria-labelledby={`switch-${name}`}
        disabled={busy}
        onClick={() => void run(() => adminApi.setSwitch(name, !enabled)).then((worked) => {
          if (worked) onChange();
        })}
      />
    </li>
  );
}

const languages = [["uz", "O‘zbekcha"], ["ru", "Ruscha"], ["en", "Inglizcha"]] as const;

function NoticeForm({ saved, onChange }: { saved: Notice; onChange: () => void }) {
  const [notice, setNotice] = useState(saved);
  const { busy, error, run } = useAction();
  const complete = languages.every(([language]) => notice[language].trim());
  const save = (enabled: boolean) =>
    void run(() => adminApi.setNotice({ ...notice, enabled })).then((worked) => {
      if (worked) onChange();
    });
  return (
    <form
      className="notice-form"
      onSubmit={(event) => {
        event.preventDefault();
        save(true);
      }}
    >
      <p>
        {saved.enabled
          ? "Hozir saytda va mini app’da ko‘rinib turibdi."
          : "Hozir ko‘rinmayapti. Uchala tilda yozib, ko‘rsatishni bosing."}
      </p>
      {languages.map(([language, label]) => (
        <label key={language}>
          {label}
          <textarea
            rows={2}
            maxLength={300}
            lang={language}
            value={notice[language]}
            onChange={(event) => setNotice({ ...notice, [language]: event.target.value })}
          />
        </label>
      ))}
      {error && <p className="is-error" role="alert">{error}</p>}
      <div className="row-actions">
        <button type="submit" disabled={busy || !complete}>
          {saved.enabled ? "O‘zgarishni saqlash" : "Ko‘rsatish"}
        </button>
        {saved.enabled && (
          <button type="button" className="quiet" disabled={busy} onClick={() => save(false)}>
            Yashirish
          </button>
        )}
      </div>
    </form>
  );
}

export function SettingsPage() {
  const { data, error, loading, reload } = useLoad(adminApi.settings);
  return (
    <Page title="Sozlamalar" loading={loading} reload={reload}>
      {error && <Failure code={error} onRetry={reload} />}
      {data && (
        <>
          <ul className="switches">
            {(Object.keys(switchNames) as SwitchName[]).map((name) => (
              <SwitchRow key={name} name={name} enabled={data.switches[name]} onChange={reload} />
            ))}
          </ul>
          <h2 className="group-title">Hammaga e’lon</h2>
          <NoticeForm saved={data.notice} onChange={reload} />
        </>
      )}
    </Page>
  );
}
