export type SelectedFile = { name: string; type: string; size: number };
export type ExistingMedia = { kind?: "image" | "video" };

export function mediaSelectionError(files: SelectedFile[], existing: ExistingMedia[]): string | null {
  if (!files.length) return null;
  const imageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  const videoTypes = ["video/mp4", "video/webm"];
  for (const file of files) {
    if (![...imageTypes, ...videoTypes].includes(file.type)) return `“${file.name}”的格式暂不支持，请选择 JPG、PNG、WebP、GIF、MP4 或 WebM。`;
    if (file.size <= 0) return `“${file.name}”是空文件，请重新选择。`;
    const maximum = file.type.startsWith("video/") ? 30 : 5;
    if (file.size > maximum * 1024 * 1024) return `“${file.name}”超过${maximum}MB，请压缩后再上传。`;
  }
  const count = files.length + existing.length;
  if (files.some(file => videoTypes.includes(file.type)) || existing.some(item => item.kind === "video")) {
    if (count > 1) return "每篇帖子可以添加一段视频，图片和视频请分开发帖。";
  } else if (count > 6) return "每篇帖子最多6张图片，请减少选择后再试。";
  return null;
}

export function pollIssue(question: string, options: string[]): string | null {
  if (!question.trim()) return "请写一个投票问题。";
  if (Array.from(question.trim()).length > 100) return "投票问题最多100字。";
  const values = options.map(option => option.trim());
  if (values.length < 2 || values.length > 4 || values.some(option => !option || Array.from(option).length > 60)) return "请填写2～4个选项，每项1～60字。";
  if (new Set(values.map(value => value.normalize("NFKC").toLocaleLowerCase())).size !== values.length) return "投票选项不能重复。";
  return null;
}

export function draftMedia(value: unknown): { id: string; url: string; width: number | null; height: number | null; kind?: "image" | "video" }[] {
  if (!Array.isArray(value)) return [];
  const valid = value.filter(item => item && typeof item === "object" && typeof item.id === "string" && /^[0-9a-f-]{36}$/i.test(item.id) && item.url === `/api/v1/community/media/${item.id}` && (item.kind === undefined || ["image", "video"].includes(item.kind)));
  const unique = valid.filter((item, index) => valid.findIndex(value => value.id === item.id) === index).slice(0, 6);
  if (unique.some(item => item.kind === "video") && unique.length !== 1) return [];
  return unique.map(item => ({ id: item.id, url: item.url, width: Number.isFinite(item.width) ? item.width : null, height: Number.isFinite(item.height) ? item.height : null, ...(item.kind ? { kind: item.kind } : {}) }));
}
