"use client";
import { useId, useState } from "react";
import type { CatalogDTO } from "@/lib/community-types";
import { Icon } from "./icon";
import s from "./creation-studio.module.css";

export function LiveTopicPicker({ topics, value, onChange, disabled = false, loading = false }: { topics: CatalogDTO["topics"]; value: string[]; onChange: (ids: string[]) => void; disabled?: boolean; loading?: boolean }) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), id = useId();
  const matches = topics.filter(topic => `${topic.name} ${topic.description}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  function toggle(topicId: string) { onChange(value.includes(topicId) ? value.filter(item => item !== topicId) : [...value, topicId]); }
  return <section className={s.topics} aria-labelledby={`${id}-heading`}>
    <div className={s.sectionTitle}><h2 id={`${id}-heading`}>带上话题</h2><span>{value.length}/3</span><button type="button" className={s.textButton} disabled={disabled} aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen(!open)}><Icon name={open ? "close" : "plus"} size={16} />{open ? "收起" : value.length ? "更换话题" : "添加话题"}</button></div>
    <div className={s.selectedTopics}>{value.map(topicId => <button type="button" key={topicId} disabled={disabled} onClick={() => toggle(topicId)} aria-label={`移除话题：${topics.find(t => t.id === topicId)?.name || "已保存的话题"}`}><span># {topics.find(t => t.id === topicId)?.name || "已保存的话题"}</span><Icon name="close" size={13} /></button>)}{!value.length && <p className={s.hint}>选一个话题，让同频的人更容易遇见你。</p>}</div>
    {open && <div id={`${id}-panel`} className={s.topicPanel}><label className={s.search}><Icon name="search" size={18} /><span className="sr-only">搜索话题</span><input type="search" name="topic-search" autoComplete="off" value={query} maxLength={80} onChange={e => setQuery(e.target.value)} placeholder="搜索话题，例如诗词、日常…" /></label><fieldset className={s.topicList}><legend className="sr-only">可选话题，最多三项</legend>{matches.map(topic => <label key={topic.id} className={s.topicOption} data-selected={value.includes(topic.id)}><input className="sr-only" type="checkbox" name="topicIds" value={topic.id} checked={value.includes(topic.id)} disabled={disabled || (!value.includes(topic.id) && value.length >= 3)} onChange={() => toggle(topic.id)} /><span className={s.topicHash}>#</span><span><strong>{topic.name}</strong><small>{topic.description}</small></span><span className={s.selectionMark}>{value.includes(topic.id) && <Icon name="check" size={14} />}</span></label>)}</fieldset>{loading && <p role="status" className={s.hint}>正在读取话题…</p>}{!loading && !matches.length && <p className={s.hint}>没有找到匹配的话题，试试其他关键词。</p>}{value.length === 3 && <p className={s.hint} role="status">已选满3个，取消一项即可更换。</p>}</div>}
  </section>;
}
