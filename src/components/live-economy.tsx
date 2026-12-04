"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { authRequest } from "@/data/auth-api";
import type { DailyTopicDTO, EconomyDTO } from "@/lib/economy-types";
import { LiveShell, PageHeading, Failure, useResource, useLiveSession } from "./live-shared";
import { useMutation } from "./live-stage";
import s from "./live-economy.module.css";

const endpoint = (path: string) => `/api/v1/economy/${path}`;
const names: Record<string, string> = { DAILY_GRANT: "每日元宝", PERSON_TIP: "支持人物", POST_GIFT: "帖子赠送", TOPIC: "话题热榜奖励", EXCHANGE: "历史兑换", DRAW: "历史消费", ACTIVITY: "历史奖励", ROLE_FIT: "历史奖励", CURRENCY_MERGE: "余额合并" };
function timestamp(value: string) { return new Date(value).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }); }
function Screen({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <LiveShell><div className={s.page}><PageHeading title={title} subtitle={subtitle} />{children}</div></LiveShell>;
}
function useRefresh() { return () => window.dispatchEvent(new Event("inrole:retry")); }
export function LiveEconomyWallet() {
  return <Screen title="我的元宝" subtitle="一份欣赏，送给值得回应的好故事。"><WalletContent /></Screen>;
}
function WalletContent() {
  const resource = useResource<EconomyDTO>(endpoint("wallet")), refresh = useRefresh(), claim = useMutation(), session = useLiveSession();
  const [extra, setExtra] = useState<EconomyDTO["entries"]>([]), [cursor, setCursor] = useState<string | null | undefined>(), more = useMutation();
  const data = resource.data, next = cursor === undefined ? data?.nextCursor : cursor;
  function reload() { setExtra([]); setCursor(undefined); refresh(); }
  return <><Failure error={resource.error} />{resource.loading && <p role="status">正在读取钱包…</p>}{data && <>
    <div className="wallet-hero"><span>元宝余额</span><h2>{data.balance}<small>元宝</small></h2><Link href="/live">去帖子下送一份欣赏 ↗</Link></div>
    <section className={s.panel}><div className={s.sectionHeading}><div><h2>每日20元宝</h2><p>北京时间 {data.day} · 每天一次，余额累积</p></div><button className="button button-outline" disabled={claim.pending} onClick={() => { if (session.ensureLogin()) void claim.run(async () => { await authRequest("/api/v1/community/claim", "POST", {}); reload(); }, "今日元宝领取状态已确认。"); }}>{data.claimed ? "已领取 · 刷新" : "领取20元宝"}</button></div>{claim.feedback}</section>
    <section className={s.panel}><h2>收支明细</h2><p>记录每日领取、赠送和话题奖励，只有你可以查看。</p><div className={s.ledger}>{[...data.entries, ...extra].filter((row, i, all) => all.findIndex(item => item.id === row.id) === i).map(row => <article key={row.id}><div><strong>{names[row.kind] || "历史记录"}</strong><small>{timestamp(row.createdAt)}</small>{row.postId && <Link href={`/live/posts/${row.postId}`}>查看帖子 ↗</Link>}</div><strong>{BigInt(row.amount) > 0 ? "+" : ""}{row.amount} 元宝</strong></article>)}</div>{next && <button className="button button-outline" disabled={more.pending} onClick={() => void more.run(async () => { const page = await authRequest<EconomyDTO>(endpoint(`wallet?cursor=${encodeURIComponent(next)}`)); setExtra(old => [...old, ...page.entries]); setCursor(page.nextCursor); })}>查看更多流水</button>}{more.feedback}</section>
  </>}</>;
}
export function LiveDailyTopic({ day }: { day?: string }) {
  return <Screen title="今日，聊点什么" subtitle="当古今人物来到同一个话题，答案自然不会只有一种。"><DailyContent day={day} /></Screen>;
}
function DailyContent({ day }: { day?: string }) {
  const resource = useResource<DailyTopicDTO>(endpoint(`daily${day ? `?day=${encodeURIComponent(day)}` : ""}`)), mutation = useMutation(), session = useLiveSession(), refresh = useRefresh(), data = resource.data;
  return <><Failure error={resource.error} />{resource.loading && <p role="status">正在翻开今日话题…</p>}{data && <><section className={s.dailyHero}><span className={s.kicker}>每日话题 / {data.day}</span><h2>{data.title}</h2><p>{data.description}</p>{data.sourceUrl && <a href={data.sourceUrl} target="_blank" rel="noreferrer">阅读话题来源 ↗</a>}<div className={s.actions}>{data.day === data.today && <Link className="button button-accent" href={`/live/compose?topic=${encodeURIComponent(data.topicId)}`}>带着角色来回答 ↗</Link>}<Link className="button button-outline" href={`/live/topics/${data.topicId}`}>看看大家怎么说</Link></div></section><section className={s.panel}><div className={s.sectionHeading}><div><h2>{data.settled ? "话题获奖榜" : "话题热榜"}</h2><p>{data.day === data.today ? "今日进行中，热度实时变化" : data.settled ? "奖励已发往获奖账号的小金库" : "话题已结束，可以结算奖励"}</p></div>{data.day < data.today && !data.settled && <button className="button button-outline" disabled={mutation.pending} onClick={() => { if (session.ensureLogin()) void mutation.run(async () => { await authRequest(endpoint("settle"), "POST", { day: data.day }); refresh(); }, "结算完成，奖励已发放。"); }}>结算奖励</button>}</div>{mutation.feedback}<div className={s.ranking}>{data.ranking.map(row => <article key={row.userId}><b>{row.rank.toString().padStart(2, "0")}</b><div><Link href={`/live/users/${row.handle}`}>@{row.handle}</Link><small>{data.settled ? `奖励 ${row.reward} 元宝` : `${row.likes}位点赞 · ${row.commenters}位评论`}</small></div><strong>{row.score}<small>热度</small></strong><Link href={`/live/posts/${row.postId}`}>看发言 ↗</Link></article>)}</div>{data.ranking.length === 0 && <p className={s.empty}>榜单等待第一段被人回应的精彩发言。</p>}<p className={s.note}>当日发布、至少20字的话题帖才参评。按实际账号汇总：不同他人的点赞各计1分、有效评论各计2分；同一互动账号在该贴主名下只计一次同类互动，自赞、自评及封禁/隐藏内容不计分。次日可由任何登录用户触发一次结算，前三名分别获得20/10/5元宝；至少1热度才上榜，同分按代表帖ID排序。</p></section><section className={s.panel}><h2>最近的话题</h2><div className={s.history}>{data.recent.map(t => <Link key={t.day} href={`/live/daily?day=${t.day}`} aria-current={t.day === data.day ? "page" : undefined}><small>{t.day}</small><span>{t.title}</span><b>↗</b></Link>)}</div></section></>}</>;
}

export function LiveDailyAdmin() {
  return <Screen title="每日话题管理" subtitle="为大家准备一个值得讨论的问题。"><AdminContent /></Screen>;
}
function AdminContent() {
  const admin = useResource<unknown>("/api/v1/community/admin"), mutation = useMutation(), daily = useResource<DailyTopicDTO>(endpoint("daily"));
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const payload = Object.fromEntries(new FormData(event.currentTarget));
    await mutation.run(async () => { await authRequest(endpoint("admin"), "POST", payload); daily.reload(); }, "话题已保存。");
  }
  if (admin.loading) return <p>正在检查管理员权限…</p>;
  if (admin.error) return <Failure error={admin.error} />;
  return <>{mutation.feedback}<section className={s.panel}><h2>编辑每日话题</h2><p>可编辑今天和未来的话题；涉及当下事件时填写可核验的来源。</p><Failure error={daily.error} /><form className={s.adminForm} onSubmit={save} key={daily.data?.day}><input type="hidden" name="action" value="topic" /><label>日期<input required type="date" name="day" defaultValue={daily.data?.day} /></label><label>标题<input required name="title" maxLength={40} defaultValue={daily.data?.title} /></label><label>讨论引导<textarea required name="description" minLength={10} maxLength={1000} defaultValue={daily.data?.description} /></label><label>来源（可选）<input type="url" name="sourceUrl" placeholder="https://" defaultValue={daily.data?.sourceUrl || ""} /></label><label>修改理由<input required name="reason" minLength={5} maxLength={500} /></label><button className="button button-accent" disabled={mutation.pending}>保存话题</button></form></section></>;
}
