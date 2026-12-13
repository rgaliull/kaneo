import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import markNotificationAsRead from "@/fetchers/notification/mark-notification-as-read";
import useGetNotifications from "@/hooks/queries/notification/use-get-notifications";

export function useBoardNotifications(workspaceId: string, taskId?: string) {
  const queryClient = useQueryClient();
  const { data: notifications } = useGetNotifications(workspaceId);
  const unreadByTask = useMemo(() => {
    const byTask = new Map<string, string[]>();
    for (const notification of notifications ?? []) {
      const { id, isRead, resourceId, resourceType } = notification;
      if (isRead || resourceType !== "task" || !resourceId) continue;
      const unread = byTask.get(resourceId);
      if (unread) unread.push(id);
      else byTask.set(resourceId, [id]);
    }
    return byTask;
  }, [notifications]);

  const { mutate: markAsRead } = useMutation({
    mutationFn: (ids: string[]) =>
      Promise.allSettled(ids.map(markNotificationAsRead)),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  // Capture the Inbox snapshot once per opening, including when it loads late.
  const markedOpening = useRef<string>(undefined);
  useEffect(() => {
    if (!taskId) {
      markedOpening.current = undefined;
      return;
    }
    const opening = JSON.stringify([workspaceId, taskId]);
    if (!notifications || markedOpening.current === opening) return;
    markedOpening.current = opening;
    const unread = unreadByTask.get(taskId);
    if (unread?.length) markAsRead(unread);
  }, [markAsRead, notifications, taskId, unreadByTask, workspaceId]);

  return unreadByTask;
}
