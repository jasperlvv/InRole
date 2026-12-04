"use client";
import Link from "next/link";
import type { DailyTopicDTO } from "@/lib/economy-types";
import { useResource } from "./live-shared";
import s from "./live-economy.module.css";
export function DailyTopicBanner() {
  const daily = useResource<DailyTopicDTO>("/api/v1/economy/daily");
  return <Link className={s.banner} href="/live/daily"><div><small>每日话题</small><strong>{daily.data?.title || "今天，换个身份聊点什么？"}</strong></div><span>参与讨论 →</span></Link>;
}
