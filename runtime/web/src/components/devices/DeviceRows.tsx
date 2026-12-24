import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import type { SessionRow } from "../sessionHierarchy";
import "./devices.css";

export function DeviceRows({ rows, render, search }: {
  rows: SessionRow[]; render: (row: SessionRow) => ReactNode; search?: boolean;
}) {
  const { locale } = useI18n();
  if (search) return <>{rows.map(render)}</>;
  const ordinary: SessionRow[] = [];
  const devices: SessionRow[] = [];
  let inDevice = false;
  let count = 0;
  let running = false;
  for (const row of rows) {
    if (row.type === "session" && row.depth === 0) {
      inDevice = row.session.source === "device_collaboration";
      if (inDevice) {
        count++;
        running ||= !!row.session.pending;
      }
    }
    (inDevice ? devices : ordinary).push(row);
  }
  return <>
    {ordinary.map(render)}
    {count > 0 && <details className="device-group">
      <summary>{running && <i className="workspace-group-live"/>}
        {locale === "en-US" ? "Device collaboration" : "设备协作"}<small>{count}</small>
      </summary>
      {devices.map(render)}
    </details>}
  </>;
}
