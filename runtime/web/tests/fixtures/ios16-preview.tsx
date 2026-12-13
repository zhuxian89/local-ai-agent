import React from "react";
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import "../../src/components/remoteui/remoteDesign.css";
import "../../src/layout/remotePhone.css";
import "../../src/services/remoteUi";
import { applyGlowConfig, GLOW_DEFAULT } from "../../src/services/remoteGlow";
import { DocumentViewer } from "../../src/components/DocumentViewer";
import { MarkdownViewer } from "../../src/components/MarkdownViewer";
import { I18nProvider } from "../../src/i18n";

document.documentElement.dataset.device = "phone";
applyGlowConfig({ ...GLOW_DEFAULT, color: "custom", fx: "orbit" });
const chart = (source: string) => ["```mermaid", source, "```"].join("\n");

createRoot(document.getElementById("root")!).render(
  <I18nProvider>
    <div className="remote-glow-frame remote-status-activity" data-glow-active="">
      <div className="session-activity" data-activity-kind="error">Error</div>
    </div>
    <button className="remote-phone-new-btn">New</button>
    <MarkdownViewer variant="document" content={[
      "`example`",
      chart('graph TD\n A-->B\n click A "https://example.org"'),
      chart('C4Context\n Person(a, "Alice")'),
    ].join("\n\n")} />
    <DocumentViewer path="sample.pdf" root="fixture" kind="pdf" />
  </I18nProvider>,
);
