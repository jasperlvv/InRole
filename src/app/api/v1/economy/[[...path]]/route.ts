import { apiRoute, optionsFor } from "@/server/http";
import { ApiProblem, invalid } from "@/server/errors";
import * as economy from "@/server/economy";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path || [], resource = path.length === 1 ? path[0] : "";
  const routes: Record<string, string[]> = { wallet: ["GET", "HEAD"], daily: ["GET", "HEAD"], settle: ["POST"], admin: ["POST"] };
  if (!routes[resource]) return apiRoute<never>([request.method], async () => { throw new ApiProblem(404, "NOT_FOUND", "接口不存在。"); })(request);
  const allowed = routes[resource];
  if (request.method === "OPTIONS") return optionsFor(allowed)();
  return apiRoute<unknown>(allowed, async req => {
    const p = new URL(req.url).searchParams;
    if (!["wallet", "daily"].includes(resource) && p.size) invalid("query", "此接口不接受查询参数。");
    if (resource === "wallet") return economy.economySummary(p);
    if (resource === "daily") return economy.dailyTopic(p);
    if (resource === "settle") return economy.settleTopic(req);
    return economy.dailyAdmin(req);
  })(request);
}
export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const OPTIONS = handle;
