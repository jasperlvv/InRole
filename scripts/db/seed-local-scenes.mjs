// Local preview fiction only. Never called by app startup or production deployment.
// --check validates the pack without a database; default is read-only; --apply appends.
import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { root, loadEnvironment, state, databaseUrl, connect, fail } from "./common.mjs";

const pack = JSON.parse(await fs.readFile(path.join(root, "scripts/db/fixtures/local-community-scenes.json"), "utf8"));
const catalog = JSON.parse(await fs.readFile(path.join(root, "prisma/catalog.json"), "utf8"));
const apply = process.argv.includes("--apply"), checkOnly = process.argv.includes("--check");
const bio = "本地预览的剧情示例账号。内容为虚构角色互动，不代表真实用户活动；不提供登录凭据。";
const uuid = key => {
  const hex = createHash("sha256").update(`${pack.version}:${key}`).digest("hex").slice(0, 32).split("");
  hex[12] = "5"; hex[16] = "8";
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
};
const actors = new Map(pack.actors.map(actor => [actor.handle, actor]));
const people = new Set(catalog.people.map(person => person.id)), topics = new Set(catalog.topics.map(topic => topic.id));
const keys = new Set();
for (const actor of pack.actors) {
  if (!/^[a-z0-9_]{3,20}$/.test(actor.handle) || !actor.handle.startsWith("scene_") || !actor.displayName.startsWith("剧情示例·") || Array.from(actor.displayName).length > 20) throw new Error("Invalid labeled scene actor");
}
if (actors.size !== pack.actors.length) throw new Error("Duplicate scene actor");
for (const post of pack.posts) {
  if (!post.key || keys.has(post.key)) throw new Error("Duplicate scene key");
  keys.add(post.key);
  if (!actors.has(post.actor) || !people.has(post.personId) || !post.body.startsWith("【剧情示例】") || Array.from(post.body).length > 500 || !post.topics.length || post.topics.length > 3 || post.topics.some(id => !topics.has(id))) throw new Error(`Invalid scene: ${post.key}`);
  for (const comment of post.comments) if (!actors.has(comment.actor) || !people.has(comment.personId) || !comment.body.trim() || Array.from(comment.body).length > 500) throw new Error(`Invalid comment: ${post.key}`);
}
const summary = { version: pack.version, actors: pack.actors.length, posts: pack.posts.length, comments: pack.posts.reduce((n, post) => n + post.comments.length, 0) };
let client, transaction = false;
try {
  console.log(JSON.stringify({ pack: summary, mode: checkOnly ? "check" : apply ? "apply" : "dry-run" }));
  if (!checkOnly) {
    loadEnvironment();
    const config = await state();
    const expected = new URL(databaseUrl(config, "inrole_dev", "inrole_migrator"));
    const actual = new URL(process.env.DIRECT_URL);
    if (["hostname", "port", "pathname", "username", "password"].some(key => actual[key] !== expected[key]) || actual.searchParams.get("schema") !== "inrole") throw new Error("Scene import requires this machine's registered local development database and migration account");
    const app = new URL(process.env.DATABASE_URL);
    if (["hostname", "port", "pathname"].some(key => app[key] !== expected[key])) throw new Error("Application and import targets do not match the local development database");
    client = await connect(actual.href);
    await client.query(apply ? "BEGIN" : "BEGIN READ ONLY"); transaction = true;
    if (apply) await client.query("SELECT pg_advisory_xact_lock(hashtext('inrole.local.scenes.2026-11-28'))");
    const target = (await client.query("SELECT current_database() AS database,current_user AS role")).rows[0];
    if (target.database !== "inrole_dev" || target.role !== "inrole_migrator") throw new Error("Unexpected local database identity");
    const activePeople = new Set((await client.query("SELECT id FROM inrole.people WHERE active")).rows.map(row => row.id));
    const activeTopics = new Set((await client.query("SELECT id FROM inrole.topics WHERE active")).rows.map(row => row.id));
    for (const post of pack.posts) if (!activePeople.has(post.personId) || post.comments.some(comment => !activePeople.has(comment.personId)) || post.topics.some(id => !activeTopics.has(id))) throw new Error("A scene references an unavailable catalog item; import the local public catalog first");
    for (const actor of pack.actors) {
      const existing = (await client.query('SELECT id,handle,status,role FROM inrole.app_users WHERE id=$1 OR handle=$2', [uuid(`actor:${actor.handle}`), actor.handle])).rows;
      if (existing.some(row => row.id !== uuid(`actor:${actor.handle}`) || row.handle !== actor.handle || row.status !== "ACTIVE" || row.role !== "USER")) throw new Error("Scene actor identity collision or changed account status; existing accounts were not modified");
    }
    const existingIds = new Set((await client.query("SELECT id FROM inrole.posts WHERE id=ANY($1::uuid[])", [pack.posts.map(post => uuid(`post:${post.key}`))])).rows.map(row => row.id));
    console.log(JSON.stringify({ target: { database: target.database, host: actual.hostname, port: actual.port }, plannedNewPosts: pack.posts.filter(post => !existingIds.has(uuid(`post:${post.key}`))).length }));
    if (!apply) {
      await client.query("ROLLBACK"); transaction = false;
      console.log("Read-only plan complete. Add --apply to append labeled local fiction.");
    } else {
      const tables = ["app_users", "posts", "comments", "post_topics", "post_likes", "wallets", "coin_operations", "coin_entries", "password_credentials"];
      async function fingerprints() {
        const snapshots = {};
        for (const table of tables) snapshots[table] = (await client.query(`SELECT md5(row_to_json(t)::text) AS digest FROM inrole."${table}" t`)).rows.map(row => row.digest);
        return snapshots;
      }
      const before = await fingerprints();
      const inserted = { actors: 0, posts: 0, comments: 0, postTopics: 0 };
      const now = Date.now(), links = [];
      for (const actor of pack.actors) {
        const result = await client.query('INSERT INTO inrole.app_users (id,handle,"displayName",bio,"onboardingCompletedAt","updatedAt") VALUES ($1,$2,$3,$4,now(),now()) ON CONFLICT (id) DO NOTHING RETURNING id', [uuid(`actor:${actor.handle}`), actor.handle, actor.displayName, bio]);
        inserted.actors += result.rowCount;
      }
      for (const [index, post] of pack.posts.entries()) {
        const id = uuid(`post:${post.key}`), createdAt = new Date(now - (12 + index * 7) * 60_000);
        const result = await client.query('INSERT INTO inrole.posts (id,"authorId","personId",body,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$5) ON CONFLICT (id) DO NOTHING RETURNING id', [id, uuid(`actor:${post.actor}`), post.personId, post.body, createdAt]);
        links.push({ key: post.key, id, url: `http://localhost:3110/live/posts/${id}` });
        if (!result.rowCount) continue; // Never refill comments or reset a previously edited/hidden/deleted scene.
        inserted.posts++;
        for (const topicId of post.topics) {
          const link = await client.query('INSERT INTO inrole.post_topics ("postId","topicId") VALUES ($1,$2)', [id, topicId]);
          inserted.postTopics += link.rowCount;
        }
        for (const [replyIndex, comment] of post.comments.entries()) {
          await client.query('INSERT INTO inrole.comments (id,"postId","authorId","personId",body,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$6,$6)', [uuid(`comment:${post.key}:${replyIndex}`), id, uuid(`actor:${comment.actor}`), comment.personId, comment.body, new Date(createdAt.getTime() + (replyIndex + 1) * 60_000)]);
          inserted.comments++;
        }
      }
      const after = await fingerprints();
      for (const table of tables) {
        const remaining = [...after[table]];
        for (const digest of before[table]) {
          const index = remaining.indexOf(digest);
          if (index < 0) throw new Error(`Existing ${table} data changed; rolling back scene import`);
          remaining.splice(index, 1);
        }
        if (!["app_users", "posts", "comments", "post_topics"].includes(table) && remaining.length) throw new Error(`Unexpected ${table} additions; rolling back scene import`);
      }
      await client.query("COMMIT"); transaction = false;
      const receipt = { checkedAt: new Date().toISOString(), target: "local inrole_dev", pack: summary, inserted, preservedExistingRows: true, noCredentialsLikesOrWalletChanges: true, beforeCounts: Object.fromEntries(tables.map(table => [table, before[table].length])), afterCounts: Object.fromEntries(tables.map(table => [table, after[table].length])), links };
      const receiptPath = path.join(root, ".tmp", "local-scenes", `import-${Date.now()}.json`);
      try { await fs.mkdir(path.dirname(receiptPath), { recursive: true }); await fs.writeFile(receiptPath, JSON.stringify(receipt, null, 2)); } catch { console.error("Import committed; local receipt could not be saved."); }
      console.log(JSON.stringify({ inserted, preservedExistingRows: true, noCredentialsLikesOrWalletChanges: true, receipt: path.relative(root, receiptPath), links }));
    }
  }
} catch (error) { if (transaction) await client?.query("ROLLBACK"); fail(error); }
finally { await client?.end(); }
