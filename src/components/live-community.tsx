"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PageInfo } from "@/lib/api-types";
import type { PostDTO, CommentDTO } from "@/lib/community-types";
import { authEnvelope, authRequest } from "@/data/auth-api";
import { api, Failure, LiveShell, useResource } from "./live-shared";
import s from "./live-community.module.css";
import { StageFeed, StagePostCard, FigureAvatar, ReportDialog } from "./live-stage";
import { BlockButton } from "./live-controls";
import { StagePerson } from "./live-figures";
import { LivePersonPicker } from "./live-person-picker";

function useAction(reload?: () => void) {
  const [pending, setPending] = useState(false), [error, setError] = useState<unknown>(null), [notice, setNotice] = useState("");
  const busy = useRef(false);
  async function run(action: () => Promise<unknown>, success = "已保存。") {
    if (busy.current) return; busy.current = true; setPending(true); setError(null); setNotice("");
    try { await action(); setNotice(success); reload?.(); } catch (error) { setError(error); }
    finally { busy.current = false; setPending(false); }
  }
  return { pending, run, feedback: <><Failure error={error} />{notice && <p className={s.notice} role="status">{notice}</p>}</> };
}
export { LivePreferences } from "./live-preferences";
function Identity({ person, author }: Pick<PostDTO, "person" | "author">) {
  return <div className={s.row}><FigureAvatar person={person} /><Link href={`/live/people/${person.id}`}><strong>{person.name}</strong></Link><Link href={`/live/users/${author.handle}`}>· @{author.handle}</Link><span className={s.muted}>用户扮演</span></div>;
}
export { LiveComposer } from "./live-composer";
export function PostCard({ post, refresh }: { post: PostDTO; refresh: () => void }) { return <StagePostCard post={post} refresh={refresh} />; }
export function LiveFeed(props: { filter?: string; heading?: string; intro?: React.ReactNode }) { return <StageFeed {...props} />; }
export function LivePost({ id }: { id: string }) {
  const [reportComment, setReportComment] = useState<string | null>(null);
  const post = useResource<PostDTO>(api(`posts/${id}`));
  const [comments, setComments] = useState<CommentDTO[]>([]), [page, setPage] = useState<PageInfo | undefined>(), [commentError, setCommentError] = useState<unknown>(null), [version, setVersion] = useState(0), [open, setOpen] = useState(false), [personId, setPerson] = useState(""), [body, setBody] = useState("");
  const key = useRef({ payload: "", id: "" }), action = useAction(() => { post.reload(); setVersion(v => v + 1); });
  useEffect(() => { const controller = new AbortController(); void authEnvelope<CommentDTO[]>(api(`posts/${id}/comments`), "GET", undefined, controller.signal).then(result => { if (!controller.signal.aborted) { setComments(result.data); setPage(result.meta.page); setCommentError(null); } }).catch(error => { if (!controller.signal.aborted) { setComments([]); setCommentError(error); } }); const retry = () => setVersion(v => v + 1); window.addEventListener("inrole:retry", retry); window.addEventListener("online", retry); return () => { controller.abort(); window.removeEventListener("inrole:retry", retry); window.removeEventListener("online", retry); }; }, [id, version]);
  async function more() { if (!page?.nextCursor) return; try { const result = await authEnvelope<CommentDTO[]>(api(`posts/${id}/comments?cursor=${encodeURIComponent(page.nextCursor!)}`)); setComments(previous => [...previous, ...result.data]); setPage(result.meta.page); } catch (error) { setCommentError(error); } }
  return <LiveShell><h1>这一出戏</h1><Failure error={post.error} />{post.loading && <p role="status">正在加载帖子…</p>}{post.data && <><PostCard post={post.data} refresh={post.reload} /><section className={s.card}><h2>接着说</h2><Failure error={commentError} />{comments.map(comment => <article className={s.card} key={comment.id}><Identity person={comment.person} author={comment.author} /><p className={s.body}>{comment.body}</p>{comment.mine && <button disabled={action.pending} onClick={() => void action.run(() => authRequest(api(`comments/${comment.id}`), "DELETE", {}), "评论已删除。")}>删除评论</button>}{!comment.mine && <BlockButton handle={comment.author.handle} />} {!comment.mine && <button className="text-action" onClick={() => setReportComment(comment.id)}>举报评论</button>}</article>)}{page?.hasMore && <button disabled={action.pending} onClick={() => void more()}>更多评论</button>}{!commentError && comments.length === 0 && <p>还没有评论，来接第一句。</p>}<button aria-expanded={open} onClick={() => setOpen(!open)}>写评论</button>{open && <form onSubmit={e => { e.preventDefault(); if (!personId) return; const payload = JSON.stringify({ personId, body }); if (key.current.payload !== payload) key.current = { payload, id: crypto.randomUUID() }; void action.run(async () => { await authRequest(api(`posts/${id}/comments`), "POST", { personId, body }, undefined, { "Idempotency-Key": key.current.id }); setBody(""); setOpen(false); key.current = { payload: "", id: "" }; }, "评论已发布。"); }}><LivePersonPicker value={personId} onChange={setPerson} label="评论时扮演的人物" disabled={action.pending} /><label>评论内容<textarea required rows={3} value={body} onChange={e => setBody(e.target.value)} /></label><button className={s.primary} disabled={action.pending || !personId}>发布评论</button></form>}{action.feedback}</section></>}{reportComment && <ReportDialog kind="comment" targetId={reportComment} onDismiss={() => setReportComment(null)} />}</LiveShell>;
}
export function LivePerson({ id }: { id: string }) { return <StagePerson id={id} />; }

export function LivePublicUser({ handle }: { handle: string }) {
  const user = useResource<{ handle: string; displayName: string; bio: string }>(api(`users/${encodeURIComponent(handle)}`));
  if (!user.data) return <LiveShell><h1>公开主页</h1><Failure error={user.error} />{user.loading && <p role="status">正在加载公开资料…</p>}</LiveShell>;
  return <LiveFeed filter={`&author=${encodeURIComponent(handle)}`} heading={`${user.data.displayName} · @${handle}`} intro={<><p>{user.data.bio}</p><BlockButton handle={handle} /></>} />;
}
