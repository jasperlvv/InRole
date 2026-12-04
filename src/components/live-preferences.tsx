"use client";
import { useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PersonDTO } from "@/lib/api-types";
import type { CatalogDTO, PreferencesDTO } from "@/lib/community-types";
import { authRequest } from "@/data/auth-api";
import { liveReturnTo } from "@/lib/live-auth-rules";
import { api, Failure, LiveShell, useResource } from "./live-shared";
import { FigureAvatar, useMutation } from "./live-stage";
import { Icon, type IconName } from "./icon";
import s from "./interest-studio.module.css";

const themes: Record<string, { icon: IconName; color: string; description: string }> = {
  literature: { icon: "quote", color: "#5261b6", description: "诗词、散文与一千种表达自己的方式" },
  mythology: { icon: "spark", color: "#8966a9", description: "神仙也有日常，传说也可以有新答案" },
  science: { icon: "globe", color: "#387c93", description: "让好奇心说话，从苹果聊到宇宙" },
  "history-cn": { icon: "people", color: "#946b4b", description: "跨过朝代的距离，听听古人的心事" },
  "history-world": { icon: "globe", color: "#577d6b", description: "不同文明里的相遇与奇妙共鸣" },
  philosophy: { icon: "comment", color: "#697198", description: "给习以为常的生活，多问一个为什么" },
  film: { icon: "video", color: "#976a79", description: "镜头落下之后，故事还可以继续" },
  games: { icon: "layout", color: "#627eab", description: "跳出既定设定，聊聊角色自己的想法" },
  humor: { icon: "sun", color: "#987c35", description: "认真生活，也给自己留一点好笑的事" },
};
export function LivePreferences({ onboarding = false, next = "/live" }: { onboarding?: boolean; next?: string }) {
  const prefs = useResource<PreferencesDTO>(api("preferences")), catalog = useResource<CatalogDTO>(api("catalog")), people = useResource<PersonDTO[]>("/api/v1/people?limit=50");
  const [selection, setSelection] = useState<string[] | null>(null), [validation, setValidation] = useState(""), mutation = useMutation(), router = useRouter(), grid = useRef<HTMLDivElement>(null);
  const selected = selection ?? prefs.data?.interestIds ?? [];
  async function save(skip = false, temporary = false) {
    if (!skip && !temporary && onboarding && !selected.length) { setValidation("选至少一项兴趣，或者点击“先随便逛逛”。"); grid.current?.querySelector("input")?.focus(); return; }
    await mutation.run(async () => {
      await authRequest(api("preferences"), "PUT", { interestIds: skip ? [] : selected, finishOnboarding: onboarding && !temporary });
      if (onboarding && !temporary) router.replace(liveReturnTo(next)); else prefs.reload();
    }, temporary ? "选择已暂存，下次可以继续。" : "喜好已保存。");
  }
  return <LiveShell><section className={s.page}><div className={s.topline}><Link href="/live"><Icon name="back" size={16} />{onboarding ? "去广场看看" : "返回广场"}</Link>{onboarding && <span>账号已就绪，接下来认识你</span>}</div><header className={s.heading}><div><span className={s.kicker}>{onboarding ? "欢迎入戏" : "为你推荐"}</span><h1>{onboarding ? "你对什么故事感兴趣？" : "让广场更懂你的喜好"}</h1><p>选1～5个你喜欢的方向。发帖时人物仍可自由选择，以后也能随时调整。</p></div><div className={s.headingPortraits} aria-hidden="true">{people.data?.slice(0, 3).map(person => <FigureAvatar key={person.id} person={person} />)}</div></header><Failure error={prefs.error || catalog.error} />{(prefs.loading || catalog.loading) && (!prefs.data || !catalog.data) && <div className={s.skeletonGrid} aria-label="正在读取兴趣" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div key={i} />)}</div>}
    {prefs.data && catalog.data && <><div className={s.grid} ref={grid} role="group" aria-label="兴趣方向，最多选择5项">{catalog.data.interests.map(tag => {
      const theme = themes[tag.id] || { icon: "spark" as const, color: "#5261b6", description: "发现不同人物的视角，认识更多有趣的想法" };
      const figures = people.data?.filter(person => person.interest.id === tag.id).slice(0, 3) || [];
      return <label key={tag.id} className={s.interest} style={{ "--interest-color": theme.color } as CSSProperties} data-selected={selected.includes(tag.id)}><input className="sr-only" type="checkbox" name="interestIds" value={tag.id} checked={selected.includes(tag.id)} disabled={mutation.pending || (!selected.includes(tag.id) && selected.length >= 5)} onChange={() => { setValidation(""); setSelection(selected.includes(tag.id) ? selected.filter(id => id !== tag.id) : [...selected, tag.id]); }} /><span className={s.cardTop}><span className={s.interestIcon}><Icon name={theme.icon} size={23} /></span><span className={s.check}>{selected.includes(tag.id) && <Icon name="check" size={15} />}</span></span><span className={s.interestTitle}>{tag.name}</span><span className={s.interestDescription}>{theme.description}</span><span className={s.examples}>{figures.length ? <><span>{figures.map(person => <FigureAvatar key={person.id} person={person} />)}</span><small>{figures.map(person => person.name).join("、")}</small></> : <small>从这个方向，发现新的话题</small>}</span></label>;
    })}</div><footer className={s.footer}><div className={s.selection}><strong>已选 <span>{selected.length}</span>/5</strong><div>{selected.map(id => <button type="button" key={id} disabled={mutation.pending} aria-label={`取消${catalog.data!.interests.find(tag => tag.id === id)?.name || "兴趣"}`} onClick={() => setSelection(selected.filter(item => item !== id))}>{catalog.data!.interests.find(tag => tag.id === id)?.name}<Icon name="close" size={12} /></button>)}{!selected.length && <p>跟着好奇心选就好，没有标准答案。</p>}</div></div>{selected.length >= 5 && <p className={s.limit} role="status">已经选满5项，取消一项即可更换。</p>}{validation && <p className={s.validation} role="alert">{validation}</p>}{mutation.feedback}<div className={s.footerActions}>{onboarding ? <div><button type="button" className={s.skip} disabled={mutation.pending} onClick={() => void save(true)}>先随便逛逛</button><button type="button" className={s.skip} disabled={mutation.pending} onClick={() => void save(false, true)}>稍后继续</button></div> : <p>只影响推荐内容，不限制你的发言身份。</p>}<button type="button" className="button button-accent" disabled={mutation.pending} onClick={() => void save()}>{mutation.pending ? "正在保存…" : onboarding ? "开启我的广场" : "保存喜好"}<Icon name="arrow" size={17} /></button></div></footer></>}
  </section></LiveShell>;
}
