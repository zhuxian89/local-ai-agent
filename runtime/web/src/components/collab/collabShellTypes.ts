import type { ReactElement, ReactNode } from "react";
import type { SessionItem } from "../../app/sessionModel";
import type { AgentStatus } from "../../services/agents";
import type { CollabRun } from "../../services/collab";
import type { ActionBarProps } from "../actionBarTypes";

export interface CollabProjectOption {
  id: string;
  name: string;
  path?: string;
}

export interface CollabShellProps {
  rootId: string | null;
  projectName: string;
  projects: CollabProjectOption[];
  onSelectProject?: (rootId: string) => void;
  agents: AgentStatus[];
  isMobile: boolean;
  remotePhone: boolean;
  latestRunEvent: { seq: number; rootId: string; run: CollabRun } | null;
  onWaitingCountChange: (count: number) => void;
  onBindStageSession: (session: SessionItem | null) => void;
  onExit: () => void;
  conversationSessionKey?: string;
  filePreview: ReactNode;
  conversationView: ReactNode;
  composerView: ReactElement<ActionBarProps>;
  onOpenProjectFile: (root: string, path: string) => void;
  /** 侧栏底部的电脑状态、公网访问入口和版本号，由上层与单聊共用同一组件传入 */
  sidebarFooter?: ReactNode;
}
