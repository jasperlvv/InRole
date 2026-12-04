import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import { root, state, databaseUrl, connect, migrate, permissions, redact, fail, run } from "./common.mjs";

const origin = "https://inrole.test", secret = randomBytes(48).toString("base64url"), rateSecret = randomBytes(48).toString("base64url"), recoverySecret = randomBytes(48).toString("base64url"), password = randomBytes(24).toString("base64url");
let bootstrap, owner, app, database, created = false;
const servers = [], results = [];
async function start(url) {
 const socket = createServer(); await new Promise(r => socket.listen(0, "127.0.0.1", r)); const port = socket.address().port; await new Promise(r => socket.close(r));
 const server = { url: `http://127.0.0.1:${port}`, logs: "" };
 server.child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(port)], { cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production", DATABASE_URL: url, APP_ORIGIN: origin, SESSION_PASSWORD: secret, RATE_LIMIT_SECRET: rateSecret, RECOVERY_CODE_PEPPER: recoverySecret, TRUSTED_CLIENT_IP_HEADER: "" } });
 servers.push(server); for (const stream of [server.child.stdout, server.child.stderr]) stream.on("data", c => { server.logs += redact(c); });
 for (let i = 0; i < 100; i++) { try { if ((await fetch(server.url + "/live/login")).status === 200) return server.url; } catch {} await delay(200); }
 throw new Error("Economy HTTP server did not start");
}
async function req(base, route, { method = "GET", data, cookie, key, status = 200, badOrigin = false } = {}) {
 const response = await fetch(base + route, { method, headers: { Origin: badOrigin ? "https://wrong.test" : origin, ...(cookie ? { Cookie: cookie } : {}), ...(data !== undefined ? { "Content-Type": "application/json" } : {}), ...(key ? { "Idempotency-Key": key } : {}) }, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(20000) });
 const body = await response.json(); assert.ok((Array.isArray(status) ? status : [status]).includes(response.status), `${method} ${route} (${response.status}): ${JSON.stringify(body)}`); assert.equal(response.headers.get("cache-control"), "no-store");
 return { data: body.data, cookie: (response.headers.get("set-cookie") || "").split(";")[0] };
}
const api = (base, route, options = {}) => req(base, `/api/v1/economy/${route}`, options);
async function scenario(name, fn) { await fn(); results.push({ name, passed: true }); console.log(`PASS ${name}`); }

try {
 const config = await state(); bootstrap = await connect(databaseUrl(config, "postgres", "inrole_bootstrap")); database = `inrole_verify_${randomUUID().replaceAll("-", "")}`;
 await bootstrap.query(`CREATE DATABASE ${pg.escapeIdentifier(database)} OWNER inrole_migrator`); created = true;
 await bootstrap.query(`REVOKE ALL ON DATABASE ${pg.escapeIdentifier(database)} FROM PUBLIC`); await bootstrap.query(`GRANT CONNECT ON DATABASE ${pg.escapeIdentifier(database)} TO inrole_app`);
 const direct = databaseUrl(config, database, "inrole_migrator"), application = databaseUrl(config, database, "inrole_app");
 owner = await connect(direct); await migrate(direct); await permissions(direct); app = await connect(application);
 const catalog = JSON.parse(await fs.readFile(path.join(root, "prisma/catalog.json"), "utf8"));
 for (const tag of catalog.interests) await owner.query("INSERT INTO inrole.interest_tags(id,name) VALUES($1,$2)", [tag.id, tag.name]);
 for (const p of catalog.people) await owner.query('INSERT INTO inrole.people(id,name,bio,"primaryInterestId","legacyAvatarPath","updatedAt") VALUES($1,$2,$3,$4,$5,now())', [p.id,p.name,p.bio,p.primaryInterestId,p.legacyAvatarPath]);
 await scenario("legacy balances merge at their existing value, with immutable history and repeat safety", async () => {
  const id=randomUUID(),op=randomUUID();
  await owner.query('INSERT INTO inrole.app_users(id,handle,"displayName","updatedAt") VALUES($1,\'legacy_wallet\',\'Legacy\',now())',[id]);
  await owner.query('INSERT INTO inrole.wallets("userId",balance,"updatedAt") VALUES($1,10,now())',[id]);
  await owner.query('INSERT INTO inrole.ingot_wallets("userId",balance) VALUES($1,2)',[id]);
  await owner.query('INSERT INTO inrole.coin_operations(id,kind,"actorId",amount,"grantDay") VALUES($1,\'DAILY_GRANT\',$2,20,(clock_timestamp() AT TIME ZONE \'Asia/Shanghai\')::date)',[op,id]);
  await owner.query('INSERT INTO inrole.coin_entries(id,"operationId","userId",delta) VALUES($1,$2,$3,20)',[randomUUID(),op,id]);
  const exchange=randomUUID();await owner.query('INSERT INTO inrole.economy_events(id,"userId",kind,key,"copperDelta","ingotDelta") VALUES($1,$2,\'EXCHANGE\',\'historical-exchange\',-10,2)',[exchange,id]);
  const sql=await fs.readFile(path.join(root,'prisma/migrations/20261204000200_posting_single_currency/migration.sql'),'utf8');
  for(let i=0;i<2;i++)await owner.query(sql);
  assert.equal((await owner.query('SELECT balance::text AS value FROM inrole.wallets WHERE "userId"=$1',[id])).rows[0].value,'20');
  assert.equal((await owner.query('SELECT balance::text AS value FROM inrole.ingot_wallets WHERE "userId"=$1',[id])).rows[0].value,'0');
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM inrole.economy_events WHERE "userId"=$1 AND kind=\'CURRENCY_MERGE\'',[id])).rows[0].n,1);
  assert.equal((await owner.query('SELECT "copperDelta"::text AS c,"ingotDelta"::text AS i FROM inrole.economy_events WHERE id=$1',[exchange])).rows[0].c,'-10');
 });
 const first=await start(application),second=await start(application),users=[];
 for(const handle of ['single_a','single_b','single_c','single_d','single_admin']){
  const signup=await req(first,'/api/v1/auth/register',{method:'POST',data:{handle,password},status:201});
  const user=(await owner.query('SELECT id FROM inrole.app_users WHERE handle=$1',[handle])).rows[0];
  await req(first,'/api/v1/community/preferences',{method:'PUT',data:{interestIds:[],finishOnboarding:true},cookie:signup.cookie});users.push({...user,handle,cookie:signup.cookie});
 }
 const [a,b,c,d,admin]=users;await owner.query("UPDATE inrole.app_users SET role='ADMIN' WHERE id=$1",[admin.id]);
 const wallet=async who=>(await api(first,'wallet',{cookie:who.cookie})).data;
 const write=async(who,personId,body,key=randomUUID())=>req(first,'/api/v1/community/posts',{method:'POST',cookie:who.cookie,key,data:{personId,body},status:201});
 const day=(await wallet(a)).day,yesterday=new Date(new Date(day).getTime()-86400000).toISOString().slice(0,10);
 let post;
 await scenario("retired pages and APIs are removed, not just hidden buttons",async()=>{
  for(const [route,method] of [['cards','GET'],['owned','GET'],['latest','GET'],['draw','POST'],['exchange','POST'],['rewards','POST']])await api(first,route,{method,cookie:a.cookie,data:method==='POST'?{}:undefined,key:randomUUID(),status:404});
  for(const page of ['draw','cards','rewards','economy-admin'])assert.equal((await fetch(first+'/live/'+page)).status,404);
 });
 await scenario("new users receive twenty once without cards or a second currency wallet",async()=>{
  await Promise.all(Array.from({length:6},(_,i)=>req(i%2?first:second,'/api/v1/community/claim',{method:'POST',data:{},cookie:a.cookie})));
  const data=await wallet(a);assert.equal(data.balance,'20');assert.equal(data.claimed,true);assert.deepEqual(Object.keys(data).sort(),['balance','claimed','day','entries','nextCursor'].sort());
  for(const table of ['character_cards','card_draws','starter_grants','ingot_wallets'])assert.equal((await owner.query('SELECT count(*)::int AS n FROM inrole.'+table+' WHERE "userId"=$1',[a.id])).rows[0].n,0);
 });
 await scenario("every available character can post and comment without ownership",async()=>{
  for(const person of ['dufu','wuzetian','zeus'])await write(a,person,'人物现在可以自由选择，不需要先抽到卡片才能参与讨论。');
  const key=randomUUID();post=(await write(b,'curie','我想用新的视角分享一个故事，也欢迎不同人物来回应。',key)).data;
  assert.equal((await write(b,'curie','我想用新的视角分享一个故事，也欢迎不同人物来回应。',key)).data.id,post.id);
  await req(first,'/api/v1/community/posts/'+post.id+'/comments',{method:'POST',cookie:c.cookie,key:randomUUID(),data:{personId:'athena',body:'自由选择另一位人物来回应'},status:201});
  assert.equal((await req(first,'/api/v1/community/posts/'+post.id)).data.person.id,'curie');
  await owner.query("UPDATE inrole.people SET active=false WHERE id='zeus'");
  await req(first,'/api/v1/community/posts',{method:'POST',cookie:c.cookie,key:randomUUID(),data:{personId:'zeus',body:'不可使用停用人物'},status:409});
  await owner.query("UPDATE inrole.people SET active=true WHERE id='zeus'");
 });
 await scenario("single-currency gifting stays atomic, idempotent and prevents overdrafts",async()=>{
  const responses=await Promise.all([first,second].map(base=>fetch(base+'/api/v1/community/posts/'+post.id+'/gift',{method:'POST',headers:{Origin:origin,Cookie:a.cookie,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({amount:15})})));
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);assert.equal((await wallet(a)).balance,'5');assert.equal((await wallet(b)).balance,'35');
  const key=randomUUID(),options={method:'POST',cookie:a.cookie,key,data:{amount:5}};
  const tip=await req(first,'/api/v1/community/people/libai/tip',options);assert.equal((await req(second,'/api/v1/community/people/libai/tip',options)).data.id,tip.data.id);assert.equal((await wallet(a)).balance,'0');
  await req(first,'/api/v1/community/posts/'+post.id+'/gift',{method:'POST',cookie:b.cookie,key:randomUUID(),data:{amount:1},status:409});
 });
 await scenario("wallet and topic writes require account, exact origin and administrator authority",async()=>{
  await api(first,'wallet',{status:401});await api(first,'wallet?userId='+b.id,{cookie:a.cookie,status:400});
  await api(first,'settle',{method:'POST',data:{day:yesterday},status:401});
  await api(first,'settle',{method:'POST',data:{day:yesterday},cookie:a.cookie,badOrigin:true,status:403});
  await api(first,'admin',{method:'POST',cookie:a.cookie,data:{action:'topic',reason:'不允许越权修改每日话题'},status:403});
  await api(first,'admin',{method:'POST',cookie:admin.cookie,data:{action:'tier',reason:'人物等级功能已经取消'},status:400});
  await api(first,'daily?day=2026-02-30',{status:400});
 });
 const topicPosts=[];
 for(const who of [a,b,c]){
  const id=randomUUID();await owner.query('INSERT INTO inrole.posts(id,"authorId","personId",body,"createdAt","updatedAt") VALUES($1,$2,\'libai\',\'昨天的话题下留下了一段认真而完整的想法，希望得到不同角色的回应。\',$3::date+interval \'4 hours\',now())',[id,who.id,yesterday]);
  await owner.query('INSERT INTO inrole.post_topics("postId","topicId") SELECT $1,"topicId" FROM inrole.daily_topics WHERE day=$2',[id,yesterday]);topicPosts.push(id);
 }
 for(const [user,pid] of [[a,topicPosts[0]],[d,topicPosts[0]],[admin,topicPosts[0]],[a,topicPosts[1]],[b,topicPosts[2]]])await owner.query('INSERT INTO inrole.post_likes("userId","postId","createdAt") VALUES($1,$2,$3::date+interval \'5 hours\')',[user.id,pid,yesterday]);
 for(let i=0;i<3;i++)await owner.query('INSERT INTO inrole.comments(id,"postId","authorId","personId",body,"createdAt","updatedAt") VALUES($1,$2,$3,\'newton\',\'同一账号的重复评论不会重复计热度\',$4::date+interval \'6 hours\',now())',[randomUUID(),topicPosts[0],d.id,yesterday]);
 await scenario("daily heat retains unique accounts and excludes self, banned and hidden content",async()=>{
  let rows=(await api(first,'daily?day='+yesterday)).data.ranking;assert.equal(rows[0].score,4);assert.equal(rows[0].likes,2);assert.equal(rows[0].commenters,1);
  await owner.query("UPDATE inrole.app_users SET status='BANNED' WHERE id=$1",[d.id]);
  rows=(await api(first,'daily?day='+yesterday)).data.ranking;assert.equal(rows.find(r=>r.userId===a.id).score,1);
  await owner.query("UPDATE inrole.app_users SET status='ACTIVE' WHERE id=$1",[d.id]);
  await owner.query("UPDATE inrole.posts SET visibility='HIDDEN' WHERE id=$1",[topicPosts[0]]);assert.ok(!(await api(first,'daily?day='+yesterday)).data.ranking.some(r=>r.userId===a.id));
  await owner.query("UPDATE inrole.posts SET visibility='VISIBLE' WHERE id=$1",[topicPosts[0]]);
 });
 await scenario("topic prizes pay twenty, ten and five yuanbao only once across instances",async()=>{
  const ranking=(await api(first,'daily?day='+yesterday)).data.ranking,before={};for(const who of [a,b,c])before[who.id]=BigInt((await wallet(who)).balance);
  await Promise.all([api(first,'settle',{method:'POST',cookie:admin.cookie,data:{day:yesterday},status:[200,409]}),api(second,'settle',{method:'POST',cookie:c.cookie,data:{day:yesterday},status:[200,409]})]);
  await api(first,'settle',{method:'POST',cookie:admin.cookie,data:{day:yesterday}});
  for(const r of ranking){const who=users.find(u=>u.id===r.userId);assert.equal(BigInt((await wallet(who)).balance)-before[r.userId],BigInt([20,10,5][r.rank-1]));}
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM inrole.economy_events WHERE kind=\'TOPIC\' AND key=$1',[yesterday])).rows[0].n,3);
  const settled=(await api(first,'daily?day='+yesterday)).data;assert.equal(settled.settled,true);assert.deepEqual(settled.ranking.map(r=>r.reward),[20,10,5]);
  await api(first,'settle',{method:'POST',cookie:admin.cookie,data:{day},status:409});
 });
 await scenario("topic reward insert failure rolls back balances and settlement together",async()=>{
  const earlier=new Date(new Date(day).getTime()-2*86400000).toISOString().slice(0,10),pid=randomUUID();
  await owner.query('INSERT INTO inrole.posts(id,"authorId","personId",body,"createdAt","updatedAt") VALUES($1,$2,\'libai\',\'另一日的话题也留下了足够完整的公开发言，用于检验结算失败能够整体回滚。\',$3::date+interval \'4 hours\',now())',[pid,b.id,earlier]);
  await owner.query('INSERT INTO inrole.post_topics("postId","topicId") SELECT $1,"topicId" FROM inrole.daily_topics WHERE day=$2',[pid,earlier]);
  await owner.query('INSERT INTO inrole.post_likes("userId","postId","createdAt") VALUES($1,$2,$3::date+interval \'5 hours\')',[a.id,pid,earlier]);const before=(await wallet(b)).balance;
  await owner.query("CREATE FUNCTION inrole.test_topic_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test rollback'; END $$; CREATE TRIGGER test_topic_fail BEFORE INSERT ON inrole.economy_events FOR EACH ROW EXECUTE FUNCTION inrole.test_topic_fail()");
  try{await api(first,'settle',{method:'POST',cookie:admin.cookie,data:{day:earlier},status:500});}finally{await owner.query('DROP TRIGGER test_topic_fail ON inrole.economy_events; DROP FUNCTION inrole.test_topic_fail()');}
  assert.equal((await wallet(b)).balance,before);assert.equal((await api(first,'daily?day='+earlier)).data.settled,false);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM inrole.daily_prizes WHERE day=$1',[earlier])).rows[0].n,0);
  await api(first,'settle',{method:'POST',cookie:admin.cookie,data:{day:earlier}});assert.equal(BigInt((await wallet(b)).balance),BigInt(before)+20n);
 });
 await scenario("topic administration remains audited and history cannot be rewritten",async()=>{
  const data={action:'topic',day,title:'历史人物如何看待今天',description:'请用人物的经历和语气，聊聊今天的生活和选择。',reason:'为今天准备新的讨论方向'};
  await api(first,'admin',{method:'POST',cookie:admin.cookie,data});assert.equal((await api(first,'daily')).data.title,data.title);
  await api(first,'admin',{method:'POST',cookie:admin.cookie,data:{...data,day:yesterday},status:409});
  assert.ok((await owner.query("SELECT count(*)::int AS n FROM inrole.moderation_actions WHERE action='daily.topic'")).rows[0].n>0);
 });
 await scenario("retired database capabilities are revoked and normalized ledger balances reconcile",async()=>{
  const operations=[['SELECT inrole.draw_cards($1,$2)',[a.id,randomUUID()]],['SELECT inrole.exchange_ingots($1,1,$2)',[a.id,randomUUID()]],['SELECT inrole.claim_activity($1,20)',[a.id]],['SELECT inrole.award_role_fit($1,$2,\'retired\')',[admin.id,post.id]],['SELECT inrole.daily_activity($1,current_date)',[a.id]],['UPDATE inrole.wallets SET balance=1000 WHERE "userId"=$1',[a.id]],['SELECT inrole.economy_adjust($1,20,0,\'TOPIC\',\'forged\')',[a.id]]];
  for(const [sql,args] of operations)await assert.rejects(app.query(sql,args),e=>e.code==='42501');
  await assert.rejects(owner.query('SELECT inrole.draw_cards($1,$2)',[a.id,randomUUID()]),e=>e.code==='0A000');
  const mismatch=await owner.query('SELECT w."userId" FROM inrole.wallets w WHERE w.balance<>(SELECT coalesce(sum(delta),0) FROM inrole.coin_entries e WHERE e."userId"=w."userId")+(SELECT coalesce(sum("copperDelta"+5*"ingotDelta"),0) FROM inrole.economy_events e WHERE e."userId"=w."userId")');assert.equal(mismatch.rowCount,0);
  assert.equal((await owner.query('SELECT count(*)::int AS n FROM inrole.ingot_wallets WHERE balance<>0')).rows[0].n,0);
  const data=await wallet(a),page=await api(first,'wallet?limit=1',{cookie:a.cookie});assert.equal(page.data.entries.length,1);const next=await api(first,'wallet?limit=1&cursor='+page.data.nextCursor,{cookie:a.cookie});assert.notEqual(next.data.entries[0].id,page.data.entries[0].id);assert.ok(data.entries.some(e=>e.kind==='TOPIC'));
 });
 await scenario("production feed stays centered on posting with daily-topic and yuanbao pages",async()=>{
  const html=await(await fetch(first+'/')).text();assert.match(html,/每日话题/);assert.ok(!/人物抽卡|活跃奖励|我的卡片/.test(html));
  for(const route of ['wallet','daily','daily-admin']){const response=await fetch(first+'/live/'+route);assert.equal(response.status,200);assert.ok(!/人物抽卡|卡池等级|活跃奖励/.test(await response.text()));}
 });
 await run(process.execPath,['node_modules/prisma/build/index.js','migrate','diff','--from-config-datasource','--to-schema','prisma/schema.prisma','--exit-code'],{env:{...process.env,DIRECT_URL:direct}});
 await fs.writeFile(path.join(root,'docs/verification/2026-12-04-posting-result.json'),JSON.stringify({date:'2026-12-04',scenarios:results.length,results,browserVerified:false,deployed:false},null,2)+'\n');
 console.log(`Single-currency posting verification passed: ${results.length} scenarios`);
} catch (error) { fail(error); }
finally {
 for (const s of servers) if (s.child.exitCode === null) { const stopped = new Promise(r => s.child.once("exit", r)); s.child.kill(); await stopped; }
 await app?.end(); await owner?.end();
 if (bootstrap) { if (created && /^inrole_verify_[a-f0-9]{32}$/.test(database)) await bootstrap.query(`DROP DATABASE ${pg.escapeIdentifier(database)} WITH (FORCE)`); await bootstrap.end(); }
 await fs.mkdir(path.join(root, ".tmp/economy"), { recursive: true }); for (let i = 0; i < servers.length; i++) await fs.writeFile(path.join(root, `.tmp/economy/server-${i}.log`), servers[i].logs);
}
