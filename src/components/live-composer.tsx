"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent, type SetStateAction } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { PersonDTO } from "@/lib/api-types";
import type { CatalogDTO, PreferencesDTO, ImageDTO } from "@/lib/community-types";
import { draftMedia, pollIssue } from "@/lib/composer-rules";
import { authRequest, readAccount } from "@/data/auth-api";
import { api, Failure, useResource } from "./live-shared";
import { FigureAvatar, useMutation } from "./live-stage";
import { LivePersonPicker } from "./live-person-picker";
import { LiveTopicPicker } from "./live-topic-picker";
import { LiveMediaEditor } from "./live-media-editor";
import { Icon } from "./icon";
import s from "./creation-studio.module.css";

type Draft = { personId: string; body: string; topicIds: string[]; media: ImageDTO[]; pollQuestion: string; pollOptions: string[]; duration: number; pollEnabled: boolean };
const initialDraft = (): Draft => ({ personId: "", body: "", topicIds: [], media: [], pollQuestion: "", pollOptions: ["", ""], duration: 1, pollEnabled: false });
export function LiveComposer({ quoteId = "", initialPersonId = "", initialTopicId = "", onPublished }: { quoteId?: string; initialPersonId?: string; initialTopicId?: string; onPublished?: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => ({ ...initialDraft(), personId: initialPersonId, topicIds: initialTopicId ? [initialTopicId] : [] }));
  const [handle, setHandle] = useState(""), [ready, setReady] = useState(false), [saved, setSaved] = useState(false), [storageError, setStorageError] = useState(""), [accountError, setAccountError] = useState<unknown>(null), [uploadBlocked, setUploadBlocked] = useState(false), [validation, setValidation] = useState("");
  const catalog = useResource<CatalogDTO>(api("catalog")), prefs = useResource<PreferencesDTO>(api("preferences")), mutation = useMutation(), router = useRouter();
  const key = useRef({ id: "", payload: "" }), published = useRef(false), writing = useRef<HTMLTextAreaElement>(null), character = useRef<HTMLDivElement>(null);
  const latestDraft = useRef(draft);
  useEffect(() => { latestDraft.current = draft; }, [draft]);
  const person = useResource<PersonDTO>(`/api/v1/people/${encodeURIComponent(draft.personId || "libai")}`);
  useEffect(() => {
    const controller = new AbortController();
    let restoredAccount = false;
    const load = () => { if (restoredAccount) return; void readAccount(controller.signal).then(account => {
      if (controller.signal.aborted || restoredAccount) return;
      let restored = initialDraft();
      try {
        const value = JSON.parse(sessionStorage.getItem(`inrole.live.draft.${account.handle}`) || "null");
        if (value && typeof value === "object") {
          restored = { personId: typeof value.personId === "string" ? value.personId : "", body: typeof value.body === "string" ? value.body : "", topicIds: Array.isArray(value.topicIds) ? [...new Set<string>(value.topicIds.filter((id: unknown) => typeof id === "string" && /^[a-z0-9-]{1,64}$/.test(id)))].slice(0, 3) : [], media: draftMedia(value.media), pollQuestion: typeof value.pollQuestion === "string" ? value.pollQuestion : "", pollOptions: Array.isArray(value.pollOptions) ? value.pollOptions.filter((item: unknown) => typeof item === "string").slice(0, 4) : typeof value.pollOptions === "string" && value.pollOptions ? value.pollOptions.split("\n").slice(0, 4) : ["", ""], duration: [1, 3, 7].includes(value.duration) ? value.duration : 1, pollEnabled: value.pollEnabled === true || Boolean(value.pollQuestion) };
          if (typeof value.key?.id === "string" && typeof value.key?.payload === "string") key.current = value.key;
        }
      } catch { setStorageError("浏览器暂时无法读取草稿，你仍可以继续写作。"); }
      setDraft({ ...restored, personId: initialPersonId || restored.personId, topicIds: [...new Set([...(initialTopicId ? [initialTopicId] : []), ...restored.topicIds])].slice(0, 3) });
      restoredAccount = true; setHandle(account.handle); setReady(true); setAccountError(null);
    }).catch(error => { if (!controller.signal.aborted) { setAccountError(error); setReady(true); } }); };
    load(); window.addEventListener("online", load); window.addEventListener("inrole:retry", load);
    return () => { controller.abort(); window.removeEventListener("online", load); window.removeEventListener("inrole:retry", load); };
  }, [initialPersonId, initialTopicId]);
  useEffect(() => {
    if (!handle) return;
    const persist = () => { if (published.current) return; try { sessionStorage.setItem(`inrole.live.draft.${handle}`, JSON.stringify({ ...latestDraft.current, key: key.current })); } catch {} };
    window.addEventListener("pagehide", persist);
    return () => { persist(); window.removeEventListener("pagehide", persist); };
  }, [handle]);
  useEffect(() => {
    if (!handle || !ready || published.current) return;
    const timer = window.setTimeout(() => {
      try { sessionStorage.setItem(`inrole.live.draft.${handle}`, JSON.stringify({ ...draft, key: key.current })); setSaved(true); setStorageError(""); }
      catch { setStorageError("草稿暂时无法保存到浏览器，请在离开前复制正文。"); }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, handle, ready]);
  useEffect(() => {
    if (!uploadBlocked && !storageError) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [uploadBlocked, storageError]);
  function change<K extends keyof Draft>(field: K, value: Draft[K]) { setDraft(previous => ({ ...previous, [field]: value })); setSaved(false); setValidation(""); }
  const changeMedia = useCallback((value: SetStateAction<ImageDTO[]>) => { setDraft(previous => ({ ...previous, media: typeof value === "function" ? value(previous.media) : value })); setSaved(false); }, []);
  const count = Array.from(draft.body).length;
  const selectedPerson = draft.personId && person.data?.id === draft.personId ? person.data : null;
  async function submit(event: FormEvent) {
    event.preventDefault(); if (mutation.pending) return;
    if (!draft.personId) { setValidation("先选择这条帖子的扮演人物。"); character.current?.querySelector("button")?.focus(); return; }
    if (count > 500) { setValidation("正文最多500字，请精简后再发布。"); writing.current?.focus(); return; }
    if (uploadBlocked) { setValidation("还有附件未上传完成，请等待、重试或移除。"); return; }
    if (draft.pollEnabled) { const issue = pollIssue(draft.pollQuestion, draft.pollOptions); if (issue) { setValidation(issue); document.getElementById("studio-poll-question")?.focus(); return; } }
    if (!draft.body.trim() && !draft.media.length && !draft.pollEnabled && !quoteId) { setValidation("写一句话，或添加图片、视频、投票，再发布你的帖子。"); writing.current?.focus(); return; }
    const payload = { personId: draft.personId, body: draft.body, topicIds: draft.topicIds, mediaIds: draft.media.map(item => item.id), quotePostId: quoteId || null, poll: draft.pollEnabled ? { question: draft.pollQuestion, options: draft.pollOptions.map(value => value.trim()), durationDays: draft.duration } : null };
    const serialized = JSON.stringify(payload); if (key.current.payload !== serialized) key.current = { id: crypto.randomUUID(), payload: serialized };
    try { sessionStorage.setItem(`inrole.live.draft.${handle}`, JSON.stringify({ ...draft, key: key.current })); } catch { /* Keep the pending request in memory for retries. */ }
    await mutation.run(async () => {
      const post = await authRequest<{ id: string }>(api("posts"), "POST", payload, undefined, { "Idempotency-Key": key.current.id });
      published.current = true; try { sessionStorage.removeItem(`inrole.live.draft.${handle}`); } catch {} onPublished?.(); router.push(`/live/posts/${post.id}`);
    }, "帖子已发布。");
  }
  return <div className={s.studio}><div className={s.topline}><Link href="/live"><Icon name="back" size={16} />返回广场</Link><span role="status"><span className={s.statusDot} />{saved ? "草稿已保存在此标签页" : handle ? "正在保存草稿…" : "自由选择人物，每次都能换个口吻"}</span></div><header className={s.heading}><div><h1>{quoteId ? "让故事有个新回应" : "写下这一刻"}</h1><p>借一个人物的口吻，表达你自己的想法。</p></div><span className={s.headingMotif} aria-hidden="true">“</span></header><Failure error={accountError || catalog.error} />{!ready && <div className={s.loading} role="status">正在打开你的创作空间…</div>}{ready && !handle && <section className={s.loginPrompt}><h2>你的下一句台词，值得被听见。</h2><Link className="button button-accent" href="/live/login?next=%2Flive%2Fcompose">登录后开始写作</Link></section>}
    {handle && <div className={s.columns}><form onSubmit={submit} className={s.canvas} aria-label="发布新帖子"><div className={s.character} ref={character}><LivePersonPicker value={draft.personId} onChange={id => change("personId", id)} recentIds={prefs.data?.recentPeople} disabled={mutation.pending} /></div><div className={s.writing}><label className="sr-only" htmlFor="studio-body">帖子正文</label><textarea id="studio-body" name="body" ref={writing} value={draft.body} rows={7} maxLength={2000} disabled={mutation.pending} onChange={e => change("body", e.target.value)} placeholder={selectedPerson ? `如果是${selectedPerson.name}，会怎样说起今天的事…` : "今天有什么想说的？一句小事，也可以是故事的开场…"} aria-describedby="studio-word-count" aria-invalid={count > 500} /><div className={s.writingMeta}><span><Icon name="globe" size={14} />发布后所有人可见</span><span id="studio-word-count" data-over={count > 500}>{count}<i>/500</i></span></div></div>
      <div className={s.additions}><LiveMediaEditor value={draft.media} onChange={changeMedia} onBlockedChange={setUploadBlocked} disabled={mutation.pending} /><LiveTopicPicker topics={catalog.data?.topics || []} value={draft.topicIds} onChange={ids => change("topicIds", ids)} loading={catalog.loading} disabled={mutation.pending} /><section className={s.pollSection}><div className={s.sectionTitle}><h2><Icon name="poll" size={17} />听听大家怎么选</h2><button type="button" className={s.textButton} aria-expanded={draft.pollEnabled} disabled={mutation.pending} onClick={() => change("pollEnabled", !draft.pollEnabled)}>{draft.pollEnabled ? "移除投票" : "添加投票"}</button></div>{draft.pollEnabled && <fieldset className={s.pollEditor} disabled={mutation.pending}><legend className="sr-only">单选投票</legend><label htmlFor="studio-poll-question">投票问题</label><input id="studio-poll-question" name="poll-question" maxLength={100} value={draft.pollQuestion} onChange={e => change("pollQuestion", e.target.value)} placeholder="你会怎样选择…" /><div className={s.pollOptions}>{draft.pollOptions.map((value, index) => <div key={index}><span aria-hidden="true">{String.fromCharCode(65 + index)}</span><label className="sr-only" htmlFor={`studio-option-${index}`}>选项{index + 1}</label><input id={`studio-option-${index}`} name={`option-${index + 1}`} maxLength={120} value={value} onChange={e => change("pollOptions", draft.pollOptions.map((item, i) => i === index ? e.target.value : item))} placeholder={`填写选项${index + 1}…`} />{draft.pollOptions.length > 2 && <button type="button" aria-label={`移除选项${index + 1}`} onClick={() => change("pollOptions", draft.pollOptions.filter((_, i) => i !== index))}><Icon name="close" size={16} /></button>}</div>)}</div><div className={s.pollBottom}><button type="button" className={s.textButton} disabled={draft.pollOptions.length >= 4} onClick={() => change("pollOptions", [...draft.pollOptions, ""])}><Icon name="plus" size={15} />添加选项</button><label>持续时间<select name="duration" value={draft.duration} onChange={e => change("duration", Number(e.target.value))}><option value={1}>1天</option><option value={3}>3天</option><option value={7}>7天</option></select></label></div></fieldset>}</section>{quoteId && <Link className={s.quoteLink} href={`/live/posts/${quoteId}`}><Icon name="quote" size={17} />正在引用一篇帖子，查看原帖<Icon name="arrow" size={15} /></Link>}</div>
      <footer className={s.publishFooter}>{storageError && <p role="alert" className={s.fieldError}>{storageError}</p>}{validation && <p role="alert" className={s.fieldError}>{validation}</p>}{mutation.feedback}<div><p>{uploadBlocked ? "附件准备中，完成后即可发布" : "每次发言，都有新的可能。"}</p><button className="button button-accent" type="submit" disabled={mutation.pending || uploadBlocked}>{mutation.pending ? <><span className={s.spinner} />正在发布…</> : <>发布帖子<Icon name="arrow" size={17} /></>}</button></div></footer>
    </form><aside className={s.preview}><details open><summary>发布后的样子<Icon name="eye" size={16} /></summary><article className={s.previewPost}><div className={s.previewIdentity}>{selectedPerson ? <FigureAvatar person={selectedPerson} /> : <span className={s.previewAvatar}><Icon name="user" size={21} /></span>}<div><strong>{selectedPerson?.name || "先选一位人物"}</strong><small>@{handle} <span>用户扮演</span></small></div></div><p className={`${s.previewBody} ${!draft.body ? s.previewPlaceholder : ""}`}>{draft.body || "你写下的文字，会在这里变成一条新故事。"}</p>{draft.media.length > 0 && <div className={s.previewMedia}>{draft.media.slice(0, 4).map(item => item.kind === "video" ? <video key={item.id} src={item.url} controls playsInline preload="metadata" aria-label="帖子视频预览" /> : <Image key={item.id} src={item.url} alt="帖子图片预览" width={320} height={240} unoptimized />)}</div>}{draft.media.length > 4 && <p className={s.hint}>还有{draft.media.length - 4}张图片</p>}{draft.topicIds.length > 0 && <div className={s.previewTopics}>{draft.topicIds.map(id => <span key={id}># {catalog.data?.topics.find(topic => topic.id === id)?.name || "已选话题"}</span>)}</div>}{draft.pollEnabled && <div className={s.previewPoll}><strong>{draft.pollQuestion || "一个等大家回答的问题"}</strong>{draft.pollOptions.filter(Boolean).map((option, i) => <span key={i}>{option}</span>)}</div>}<div className={s.previewActions} aria-hidden="true"><Icon name="heart" size={16} /><Icon name="comment" size={16} /><Icon name="coin" size={16} /><Icon name="share" size={16} /></div></article><p className={s.previewNote}>这是当前内容的预览。选中的人物只用于这条发言，你随时可以换一个。</p></details></aside></div>}
  </div>;
}
