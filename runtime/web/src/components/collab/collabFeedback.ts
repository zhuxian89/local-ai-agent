import { errorService } from "../../services/error";

export function showToast(message: string, severity: "info" | "error") {
  errorService.report({
    code: severity === "error" ? "view.render_failed" : "view.invalid",
    message,
    severity,
    recoverable: true,
  });
}
