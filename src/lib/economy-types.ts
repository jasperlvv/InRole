export type EconomyEntryDTO = { id: string; kind: string; amount: string; createdAt: string; postId: string | null };
export type EconomyDTO = { balance: string; day: string; claimed: boolean; entries: EconomyEntryDTO[]; nextCursor: string | null };
export type DailyTopicDTO = {
  day: string; topicId: string; title: string; description: string; sourceUrl: string | null; today: string; settled: boolean;
  ranking: { userId: string; handle: string; score: number; likes: number; commenters: number; postId: string; rank: number; reward: number }[];
  recent: { day: string; title: string }[];
};
