import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vite-plus/test";
import getNotifications from "@/fetchers/notification/get-notifications";
import markNotificationAsRead from "@/fetchers/notification/mark-notification-as-read";
import type { Notification } from "@/types/notification";
import { useBoardNotifications } from "./use-board-notifications";

vi.mock("@/fetchers/notification/get-notifications", () => ({
  default: vi.fn(),
}));
vi.mock("@/fetchers/notification/mark-notification-as-read", () => ({
  default: vi.fn(),
}));

afterEach(cleanup);

function notification(
  id: string,
  fields: Partial<Notification> = {},
): Notification {
  return {
    id,
    resourceId: "task-a",
    resourceType: "task",
    isRead: false,
    type: "task_comment",
    userId: "user-a",
    title: null,
    content: null,
    eventData: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...fields,
  };
}

it("uses the inbox cache and marks only the opened task's unread notifications", async () => {
  let inbox = [
    notification("comment"),
    notification("assignment", { type: "task_assignee_changed" }),
    notification("other", { resourceId: "task-b" }),
    notification("read", { isRead: true }),
    notification("workspace", { resourceType: "workspace" }),
  ];
  vi.mocked(getNotifications).mockImplementation(async () => inbox);
  vi.mocked(markNotificationAsRead).mockImplementation(async (id) => {
    const item = inbox.find((entry) => entry.id === id);
    if (!item) throw new Error("Notification missing");
    const updated = { ...item, isRead: true };
    inbox = inbox.map((entry) => (entry.id === id ? updated : entry));
    return updated;
  });
  const client = new QueryClient();
  const { result, rerender } = renderHook(
    ({ taskId }) => useBoardNotifications("workspace-a", taskId),
    {
      initialProps: { taskId: undefined as string | undefined },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await waitFor(() =>
    expect(result.current.get("task-a")).toEqual(["comment", "assignment"]),
  );

  rerender({ taskId: "task-a" });
  await waitFor(() => expect(result.current.has("task-a")).toBe(false));
  expect(result.current.get("task-b")).toEqual(["other"]);
  expect(inbox.filter((item) => !item.isRead).map((item) => item.id)).toEqual([
    "other",
    "workspace",
  ]);

  inbox = [notification("new"), ...inbox];
  await client.invalidateQueries({
    queryKey: ["notifications", "workspace-a"],
  });
  await waitFor(() => expect(result.current.get("task-a")).toEqual(["new"]));

  await markNotificationAsRead("new");
  await client.invalidateQueries({
    queryKey: ["notifications", "workspace-a"],
  });
  await waitFor(() => expect(result.current.has("task-a")).toBe(false));
});
