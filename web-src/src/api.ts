// Standalone replacement for the space's RPC action client.
//
// In the Muse space this module exports a proxy that POSTs {action, args}
// to the space server. In the app build there is no server: `api` is the
// local action engine from ./local-actions (same action names, same
// argument and response shapes), backed by localStorage. The UI calls it
// exactly the way it called the RPC client.
import { localActions } from "./local-actions";

export const api = localActions;

// Same helper the SDK client exports: ApiResponse<typeof api, "getDashboard">
// is the resolved return type of that action.
export type ApiResponse<T, K extends keyof T> = T[K] extends (
  args: never,
) => Promise<infer R>
  ? R
  : never;
export type ApiRequest<T, K extends keyof T> = T[K] extends (
  args: infer A,
) => Promise<unknown>
  ? A
  : never;
