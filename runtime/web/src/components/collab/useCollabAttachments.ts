import React, { useState, useRef, useEffect, useCallback } from "react";
import type { PendingAttachment } from "../actionBarTypes";
import { type UploadProgress } from "../../services/upload";
import { buildPendingAttachment } from "../actionBarUtils";
import type { CollabShellProps } from "./collabShellTypes";

export function useCollabAttachments(props: Pick<CollabShellProps, "rootId">) {
  const { rootId } = props;

  const [taskPrompt, setTaskPrompt] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
  const [isDragOverTask, setIsDragOverTask] = useState(false);
  const [startingRun, setStartingRun] = useState(false);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const pendingAttachmentsRef = useRef<PendingAttachment[]>([]);
  useEffect(() => {
    pendingAttachmentsRef.current = pendingAttachments;
  }, [pendingAttachments]);
  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      pendingAttachmentsRef.current.forEach((attachment) => {
        if (attachment.previewUrl) {
          URL.revokeObjectURL(attachment.previewUrl);
        }
      });
    };
  }, []);
  const appendPendingAttachments = useCallback((files: File[]) => {
    if (files.length === 0) return;
    setPendingAttachments((prev) => [...prev, ...files.map(buildPendingAttachment)]);
  }, []);
  const removePendingAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  }, []);
  const clearPendingAttachments = useCallback(() => {
    setPendingAttachments((prev) => {
      prev.forEach((attachment) => {
        if (attachment.previewUrl) {
          URL.revokeObjectURL(attachment.previewUrl);
        }
      });
      return [];
    });
  }, []);
  const handleTaskPaste = useCallback(
    (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (startingRun || !rootId) return;
      const clipboardItems = Array.from(event.clipboardData?.items || []);
      const files = clipboardItems
        .filter((item) => item.kind === "file")
        .map((item) => item.getAsFile())
        .filter((file): file is File => Boolean(file));
      const pastedFiles = files.length > 0 ? files : Array.from(event.clipboardData?.files || []);
      if (pastedFiles.length === 0) return;
      event.preventDefault();
      appendPendingAttachments(pastedFiles);
    },
    [appendPendingAttachments, rootId, startingRun],
  );
  const handleTaskDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (startingRun || !rootId) return;
      if (Array.from(event.dataTransfer?.types || []).includes("Files")) {
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
        if (!isDragOverTask) setIsDragOverTask(true);
      }
    },
    [isDragOverTask, rootId, startingRun],
  );
  const handleTaskDragLeave = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragOverTask(false);
    }
  }, []);
  const handleTaskDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      setIsDragOverTask(false);
      const droppedFiles = Array.from(event.dataTransfer?.files || []);
      const hasFileTransfer = droppedFiles.length > 0 || Array.from(event.dataTransfer?.types || []).includes("Files");
      if (!hasFileTransfer) return;
      event.preventDefault();
      if (startingRun || !rootId) return;
      if (droppedFiles.length > 0) {
        appendPendingAttachments(droppedFiles);
      }
    },
    [appendPendingAttachments, rootId, startingRun],
  );

  return {
    appendPendingAttachments,
    attachmentInputRef,
    clearPendingAttachments,
    handleTaskDragLeave,
    handleTaskDragOver,
    handleTaskDrop,
    handleTaskPaste,
    isDragOverTask,
    pendingAttachments,
    removePendingAttachment,
    setStartingRun,
    setTaskPrompt,
    setUploadProgress,
    startingRun,
    taskPrompt,
    uploadAbortRef,
    uploadProgress,
  };
}
