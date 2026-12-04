"use client";
import { useEffect, useId, useRef, useState, type Dispatch, type SetStateAction } from "react";
import Image from "next/image";
import type { ImageDTO } from "@/lib/community-types";
import { mediaSelectionError } from "@/lib/composer-rules";
import { authRequest } from "@/data/auth-api";
import { api } from "./live-shared";
import { Modal } from "./modal";
import { Icon } from "./icon";
import s from "./creation-studio.module.css";

type PendingMedia = { id: string; file: File; url: string; status: "uploading" | "error"; error?: string };
export function LiveMediaEditor({ value, onChange, onBlockedChange, disabled = false }: { value: ImageDTO[]; onChange: Dispatch<SetStateAction<ImageDTO[]>>; onBlockedChange: (blocked: boolean) => void; disabled?: boolean }) {
  const [pending, setPending] = useState<PendingMedia[]>([]), [error, setError] = useState(""), [dragging, setDragging] = useState(false), [view, setView] = useState<ImageDTO | null>(null);
  const [removed, setRemoved] = useState<{ item: ImageDTO; index: number } | null>(null);
  const input = useRef<HTMLInputElement>(null), local = useRef<PendingMedia[]>([]), ready = useRef(value), controllers = useRef(new Map<string, AbortController>()), mounted = useRef(true), dragDepth = useRef(0), busy = useRef(false), id = useId();
  useEffect(() => { ready.current = value; }, [value]);
  useEffect(() => { mounted.current = true; const activeControllers = controllers.current; return () => { mounted.current = false; activeControllers.forEach(controller => controller.abort()); local.current.forEach(item => URL.revokeObjectURL(item.url)); }; }, []);
  function update(items: PendingMedia[]) { local.current = items; setPending(items); onBlockedChange(items.length > 0); }
  async function upload(item: PendingMedia) {
    const controller = new AbortController(); controllers.current.set(item.id, controller);
    try {
      const data = new FormData(); data.append("file", item.file);
      const result = await authRequest<ImageDTO>(api("media"), "POST", data, controller.signal);
      if (!mounted.current || controller.signal.aborted || !local.current.some(value => value.id === item.id)) return;
      ready.current = [...ready.current, result]; onChange(ready.current);
      update(local.current.filter(value => value.id !== item.id)); URL.revokeObjectURL(item.url);
    } catch (issue) {
      if (mounted.current && !controller.signal.aborted) update(local.current.map(value => value.id === item.id ? { ...value, status: "error", error: issue instanceof Error ? issue.message : "上传失败，请重试。" } : value));
    } finally { controllers.current.delete(item.id); }
  }
  async function add(files: File[]) {
    if (busy.current || disabled || !files.length) return;
    const issue = mediaSelectionError(files, [...ready.current, ...local.current.map(item => ({ kind: item.file.type.startsWith("video/") ? "video" as const : "image" as const }))]);
    if (issue) { setError(issue); return; }
    setError(""); busy.current = true;
    const next = files.map(file => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file), status: "uploading" as const }));
    update([...local.current, ...next]);
    try { for (const item of next) { if (mounted.current && local.current.some(value => value.id === item.id)) await upload(item); } }
    finally { busy.current = false; }
  }
  function removePending(item: PendingMedia) { controllers.current.get(item.id)?.abort(); update(local.current.filter(value => value.id !== item.id)); URL.revokeObjectURL(item.url); }
  function move(index: number, direction: number) {
    const next = [...ready.current], other = index + direction;
    if (other < 0 || other >= next.length) return;
    [next[index], next[other]] = [next[other], next[index]]; ready.current = next; onChange(next);
  }
  function undoRemove() {
    if (!removed) return;
    const issue = mediaSelectionError([{ name: "已移除的附件", type: removed.item.kind === "video" ? "video/mp4" : "image/jpeg", size: 1 }], [...ready.current, ...local.current.map(item => ({ kind: item.file.type.startsWith("video/") ? "video" as const : "image" as const }))]);
    if (issue) { setError("暂时无法恢复这个附件，请先移除新添加的附件，再点击撤销。"); return; }
    const next = [...ready.current]; next.splice(Math.min(removed.index, next.length), 0, removed.item); ready.current = next; onChange(next); setRemoved(null); setError("");
  }
  const full = value.length + pending.length >= 6 || [...value].some(item => item.kind === "video") || pending.some(item => item.file.type.startsWith("video/"));
  return <section className={s.media} aria-labelledby={`${id}-heading`} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (!disabled) void add(Array.from(e.dataTransfer.files)); }}><div className={s.sectionTitle}><h2 id={`${id}-heading`}>图片与视频</h2><span>可选</span></div><input ref={input} className="sr-only" tabIndex={-1} id={`${id}-input`} aria-label="添加图片或视频" name="attachments" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" multiple disabled={disabled || full} onChange={e => { void add(Array.from(e.target.files || [])); e.target.value = ""; }} />
    <div className={s.mediaGrid}>{value.map((item, index) => <figure className={s.mediaTile} key={item.id}>{item.kind === "video" ? <video src={item.url} controls playsInline preload="metadata" aria-label={`待发布视频${index + 1}`} /> : <button type="button" className={s.thumbnail} onClick={() => setView(item)} aria-label={`放大预览图片${index + 1}`}><Image src={item.url} alt={`待发布图片${index + 1}`} width={item.width || 640} height={item.height || 480} unoptimized /></button>}<figcaption><span>{item.kind === "video" ? "视频" : `图片 ${index + 1}`}</span><div>{item.kind !== "video" && value.length > 1 && <><button type="button" disabled={disabled || index === 0} aria-label={`将图片${index + 1}前移`} onClick={() => move(index, -1)}>←</button><button type="button" disabled={disabled || index === value.length - 1} aria-label={`将图片${index + 1}后移`} onClick={() => move(index, 1)}>→</button></>}<button type="button" disabled={disabled} aria-label={`移除${item.kind === "video" ? "视频" : `图片${index + 1}`}`} onClick={() => { setRemoved({ item, index }); ready.current = ready.current.filter(value => value.id !== item.id); onChange(ready.current); }}><Icon name="close" size={15} /></button></div></figcaption></figure>)}
      {pending.map(item => <figure key={item.id} className={s.mediaTile}>{item.file.type.startsWith("video/") ? <video src={item.url} muted playsInline preload="metadata" aria-label={item.file.name} /> : <Image src={item.url} alt={`本机预览：${item.file.name}`} width={640} height={480} unoptimized />}<div className={s.uploadState} role="status">{item.status === "uploading" ? <><span className={s.spinner} />上传中…</> : <span>上传未完成</span>}</div><figcaption><span title={item.file.name}>{item.file.name}</span><button type="button" aria-label={`移除${item.file.name}`} onClick={() => removePending(item)}><Icon name="close" size={15} /></button></figcaption>{item.status === "error" && <div className={s.uploadError}><p role="alert">{item.error}</p><button type="button" disabled={disabled || pending.some(item => item.status === "uploading")} onClick={() => { update(local.current.map(value => value.id === item.id ? { ...value, status: "uploading", error: undefined } : value)); void upload(item); }}>重新上传</button></div>}</figure>)}
    </div><button type="button" className={s.uploadArea} data-dragging={dragging} disabled={disabled || full || pending.some(item => item.status === "uploading")} onClick={() => input.current?.click()} onDragEnter={e => { e.preventDefault(); dragDepth.current++; setDragging(true); }} onDragOver={e => e.preventDefault()} onDragLeave={e => { e.preventDefault(); dragDepth.current--; if (dragDepth.current <= 0) setDragging(false); }} onDrop={e => { e.preventDefault(); e.stopPropagation(); dragDepth.current = 0; setDragging(false); void add(Array.from(e.dataTransfer.files)); }}><span className={s.uploadIcon}><Icon name="image" size={24} /></span><strong>{full ? "附件已添加完成" : value.length ? "继续添加图片" : "点击选择，或把文件拖到这里"}</strong><small>最多6张图片，每张5MB；或1个30MB以内的视频</small></button>
    {removed && <p className={s.undo} role="status">已从这篇帖子中移除{removed.item.kind === "video" ? "视频" : "图片"}<button type="button" onClick={undoRemove} disabled={disabled}>撤销移除</button></p>}{error && <p className={s.fieldError} role="alert">{error}</p>}{pending.some(item => item.status === "error") && <p className={s.fieldError}>请重试或移除未完成的附件后再发布。</p>}
    {view && <Modal title="图片预览" wide onDismiss={() => setView(null)}><Image className={s.enlarged} src={view.url} alt="待发布图片大图预览" width={view.width || 1200} height={view.height || 900} unoptimized /></Modal>}
  </section>;
}
