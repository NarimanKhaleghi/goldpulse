/**
 * GoldPulse Worker entrypoint.
 * - fetch: public cached snapshot API (users never trigger upstream scraping)
 * - scheduled: the single central collection pipeline (Cron Trigger * * * * *)
 */
import { handleApi } from "./api/routes.ts";
import { runCycle } from "./cron/cycle.ts";
import { SnapshotStore } from "./storage/durable.ts";
import type { WorkerEnv } from "./storage/index.ts";

export { SnapshotStore };

const JSON_HDR = { "content-type": "application/json; charset=utf-8" };

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    try {
      return await handleApi(request, env, ctx);
    } catch (e) {
      return new Response(
        JSON.stringify({ error: "UNHANDLED", message: String((e as Error).message).slice(0, 140) }),
        { status: 500, headers: JSON_HDR }
      );
    }
  },

  async scheduled(_ctrl: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      runCycle(env).catch((e) => {
        // never throw out of the scheduled handler: the next cron tick retries
        console.error("cycle failed:", String((e as Error).message ?? e));
      })
    );
  },
} satisfies ExportedHandler<WorkerEnv>;
