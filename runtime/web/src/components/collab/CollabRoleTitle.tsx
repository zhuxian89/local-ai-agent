// 角色标题：名字 + 一句通俗说明，始终单行；说明太长时省略，不换行。
export function CollabRoleTitle({ role }: { role: "primary" | "reviewer" }) {
  const reviewer = role === "reviewer";
  return (
    <span className="collab-role-title">
      <strong>{reviewer ? "主模型" : "子模型"}</strong>
      <span className="collab-role-hint">{reviewer ? "统筹安排，检查结果" : "动手写代码"}</span>
    </span>
  );
}
