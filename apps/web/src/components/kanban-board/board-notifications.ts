import { createContext } from "react";

export const BoardNotifications = createContext<ReadonlyMap<
  string,
  readonly string[]
> | null>(null);
