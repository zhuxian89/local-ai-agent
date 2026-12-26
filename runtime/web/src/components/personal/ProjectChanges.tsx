import React, { useEffect, useState } from "react";
import { fetchGitStatus, type GitStatusPayload } from "../../services/git";
import type { WorkspaceProps } from "./PersonalWorkspace";

type Row = { name: string; id: string; data?: GitStatusPayload; error?: string };
export function ProjectChanges({
  en,
  projects,
  only,
}: {
  en: boolean;
  projects: WorkspaceProps["projects"];
  only: boolean;
}) {
  const [rows, update] = useState<Row[]>([]);
  const [refresh, bump] = useState(0);
  const [busy, loading] = useState(false);
  const key = JSON.stringify(projects.map(({ id, name }) => ({ id, name })));
  useEffect(() => {
    let active = true;
    loading(true);
    const targets: Row[] = JSON.parse(key);
    Promise.all(
      targets.map(async (p) => {
        try {
          return { ...p, data: await fetchGitStatus(p.id) };
        } catch (err) {
          return { ...p, error: (err as Error).message };
        }
      }),
    ).then((items) => {
      if (active) {
        update(items);
        loading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [key, refresh]);
  const dirty = rows.filter((r) => r.data?.available && r.data.dirty_count > 0);
  const pending = rows.filter((r) => r.error || !r.data);
  return (
    <>
      <div className="pt-line">
        <b>{en ? `${dirty.length} projects with changes` : `${dirty.length} 个项目有未提交改动`}</b>
        <button disabled={busy} onClick={() => bump((x) => x + 1)}>
          {busy ? (en ? "Reading…" : "读取中…") : en ? "Refresh" : "刷新"}
        </button>
      </div>
      {rows.map(({ id, name, data, error }) =>
        error ? (
          <p key={id} role="alert">
            {name} · {error}
          </p>
        ) : !data?.available ? (
          only ? null : (
            <p key={id}>
              {name} · {en ? "No repository" : "非 Git 仓库"}
            </p>
          )
        ) : only && !data.dirty_count ? null : (
          <details key={id} className="pt-section">
            <summary>
              {name}　{data.branch} · {data.dirty_count} {en ? "files" : "个文件"}
            </summary>
            {data.items.map((item) => (
              <div className="pt-list" key={item.path + item.status + String(item.staged)}>
                <b>
                  {item.status} {item.staged ? (en ? "Staged" : "已暂存") : ""}
                </b>
                <span>{item.display_path || item.path}</span>
              </div>
            ))}
          </details>
        ),
      )}
      <small>
        {en ? "Read-only · Projects on this backend" : "只读 · 当前后台的项目"} {rows.length}　
        {pending.length > 0 &&
          (en ? `${pending.length} could not be read` : `${pending.length} 个项目未读到状态`)}
      </small>
    </>
  );
}
