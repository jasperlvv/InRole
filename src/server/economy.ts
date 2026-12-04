import "server-only";
import type { DailyTopicDTO, EconomyDTO } from "@/lib/economy-types";
import { database } from "./database";
import { authorize, optionalActor } from "./authorization";
import { communityWrite } from "./community-write";
import { ApiProblem, hasDatabaseCode, invalid } from "./errors";
import { inputObject } from "./request-security";
import { text, timelineCursor, timelineQuery } from "./community-input";

const todaySQL = () => database().$queryRaw<{ day: string }[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day`;
function dayInput(value: unknown) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) invalid("day", "日期需为有效的YYYY-MM-DD。");
  return value;
}
export async function economySummary(parameters: URLSearchParams): Promise<{ data: EconomyDTO }> {
  const actor = (await authorize("user"))!, query = timelineQuery(parameters, "economy", []), db = database(), [clock] = await todaySQL();
  const [wallet, ledger] = await Promise.all([
    db.$queryRaw<{ balance: string; claimed: boolean }[]>`SELECT w.balance::text AS balance,EXISTS(SELECT 1 FROM inrole.coin_operations WHERE "actorId"=${actor.userId}::uuid AND "grantDay"=${clock.day}::date) AS claimed FROM inrole.wallets w WHERE w."userId"=${actor.userId}::uuid`,
    db.$queryRaw<{ id: string; kind: string; amount: string; createdAt: Date; postId: string | null }[]>`
      WITH ledger AS(
       SELECT e.id,o.kind::text AS kind,e.delta::text AS amount,e."createdAt",o."postId" FROM inrole.coin_entries e JOIN inrole.coin_operations o ON o.id=e."operationId" WHERE e."userId"=${actor.userId}::uuid
       UNION ALL SELECT id,kind,("copperDelta"+5*"ingotDelta")::text,"createdAt",NULL::uuid FROM inrole.economy_events WHERE "userId"=${actor.userId}::uuid)
      SELECT * FROM ledger WHERE (${!query.after} OR ("createdAt",id)<(${query.after?.at ?? new Date(0)}::timestamptz,${query.after?.id ?? "00000000-0000-4000-8000-000000000000"}::uuid)) ORDER BY "createdAt" DESC,id DESC LIMIT ${query.limit + 1}`,
  ]);
  const rows = ledger.slice(0, query.limit), nextCursor = ledger.length > query.limit ? timelineCursor(rows.at(-1)!, query, "economy") : null;
  return { data: { ...wallet[0], day: clock.day, entries: rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString() })), nextCursor } };
}
export async function dailyTopic(parameters: URLSearchParams): Promise<{ data: DailyTopicDTO }> {
  for (const key of parameters.keys()) if (key !== "day" || parameters.getAll(key).length !== 1) invalid("query", "仅支持一个day日期参数。");
  const [today] = await todaySQL(), day = parameters.has("day") ? dayInput(parameters.get("day")) : today.day, db = database();
  if (day > today.day) throw new ApiProblem(404, "NOT_FOUND", "话题尚未开放。");
  const topic = await db.dailyTopic.findUnique({ where: { day: new Date(day) } });
  if (!topic) throw new ApiProblem(404, "NOT_FOUND", "当天没有每日话题。");
  const [ranking, recent, actor] = await Promise.all([
    topic.settledAt ? db.$queryRaw<DailyTopicDTO["ranking"]>`SELECT p."userId",u.handle,p.score,0::int AS likes,0::int AS commenters,p."postId",p.rank,(p.copper+5*p.ingots)::int AS reward FROM inrole.daily_prizes p JOIN inrole.app_users u ON u.id=p."userId" JOIN inrole.posts post ON post.id=p."postId" WHERE p.day=${day}::date AND u.status='ACTIVE' AND post.visibility='VISIBLE' ORDER BY p.rank`
    : db.$queryRaw<DailyTopicDTO["ranking"]>`SELECT *,0::int AS reward FROM inrole.topic_ranking(${day}::date)`,
    db.dailyTopic.findMany({ where: { day: { lte: new Date(today.day) } }, orderBy: { day: "desc" }, take: 7, select: { day: true, title: true } }), optionalActor(),
  ]);
  return { data: { day, topicId: topic.topicId, title: topic.title, description: topic.description, sourceUrl: topic.sourceUrl, today: today.day, settled: Boolean(topic.settledAt), ranking: ranking.filter(row => !actor?.blockedUserIds?.includes(row.userId)), recent: recent.map(r => ({ ...r, day: r.day.toISOString().slice(0, 10) })) } };
}
export async function settleTopic(request: Request) {
  const body = await inputObject(request, ["day"]), day = dayInput(body.day);
  try { return await communityWrite(request, "preferences", async (tx, actor) => {
    const [result] = await tx.$queryRaw<{ settled: boolean }[]>`SELECT inrole.settle_daily_topic(${actor.userId}::uuid,${day}::date) AS settled`;
    return { data: result };
  }); } catch (error) {
    if (hasDatabaseCode(error, "P0004")) throw new ApiProblem(404, "NOT_FOUND", "当天没有每日话题。");
    if (hasDatabaseCode(error, "P0005")) throw new ApiProblem(409, "CONFLICT", "话题仍在进行，次日才可结算。");
    if (["P0006", "55P03"].some(code => hasDatabaseCode(error, code))) throw new ApiProblem(409, "CONFLICT", "奖励正在结算，请稍后再试。");
    throw error;
  }
}
export async function dailyAdmin(request: Request) {
  const body = await inputObject(request, ["action", "day", "title", "description", "sourceUrl", "reason"]);
  const reason = text(body.reason, "reason", 500, 5);
  return communityWrite(request, "preferences", async (tx, actor) => {
    if (actor.role !== "ADMIN") throw new ApiProblem(403, "FORBIDDEN", "需要管理员权限。");
    if (body.action !== "topic") invalid("action", "不支持此操作。");
    const day = dayInput(body.day), [clock] = await tx.$queryRaw<{ day: string }[]>`SELECT (clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date::text AS day`;
    if (day < clock.day) throw new ApiProblem(409, "CONFLICT", "已结束的话题不能修改。");
    const title = text(body.title, "title", 40, 2), description = text(body.description, "description", 1000, 10), sourceUrl = text(body.sourceUrl ?? "", "sourceUrl", 2000);
    if (sourceUrl) { try { const u = new URL(sourceUrl); if (u.protocol !== "https:" || u.username || u.password) throw new Error(); } catch { invalid("sourceUrl", "来源需为HTTPS网址。"); } }
    const topicId = `daily-${day}`;
    await tx.topic.upsert({ where: { id: topicId }, create: { id: topicId, name: `${day} · ${title}`, description }, update: { name: `${day} · ${title}`, description } });
    await tx.dailyTopic.upsert({ where: { day: new Date(day) }, create: { day: new Date(day), topicId, title, description, sourceUrl: sourceUrl || null }, update: { title, description, sourceUrl: sourceUrl || null } });
    await tx.moderationAction.create({ data: { actorId: actor.userId, action: "daily.topic", targetType: "topic", targetId: topicId, reason, nextState: { title, description, sourceUrl } } });
    return { data: { saved: true } };
  }, false);
}
