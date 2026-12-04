BEGIN;
ALTER TABLE inrole.people ADD COLUMN "cardTier" varchar(1) NOT NULL DEFAULT 'C' CHECK ("cardTier" IN ('S','A','B','C'));
UPDATE inrole.people SET "cardTier"=CASE
 WHEN id IN ('wukong','wuzetian','qin','einstein') THEN 'S'
 WHEN id IN ('libai','newton','zhugeliang','caocao','confucius','shakespeare') THEN 'A'
 WHEN id IN ('dufu','sushi','guanyu','socrates','athena','davinci','curie') THEN 'B'
 ELSE 'C' END;
CREATE TABLE inrole.ingot_wallets (
 "userId" uuid PRIMARY KEY REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE, balance bigint NOT NULL DEFAULT 0 CHECK(balance>=0),
 "updatedAt" timestamptz(3) NOT NULL DEFAULT now()
);
CREATE TABLE inrole.economy_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 kind varchar(32) NOT NULL CHECK(kind IN ('EXCHANGE','DRAW','ACTIVITY','TOPIC','ROLE_FIT')), key varchar(100) NOT NULL,
 "copperDelta" bigint NOT NULL, "ingotDelta" bigint NOT NULL, metadata jsonb NOT NULL DEFAULT '{}',
 "createdAt" timestamptz(3) NOT NULL DEFAULT now(), UNIQUE("userId",kind,key)
);
CREATE INDEX ON inrole.economy_events("userId","createdAt",id);
CREATE TRIGGER economy_events_immutable BEFORE UPDATE OR DELETE ON inrole.economy_events FOR EACH ROW EXECUTE FUNCTION inrole.reject_record_change();
CREATE TABLE inrole.starter_grants (
 "userId" uuid PRIMARY KEY REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE, "createdAt" timestamptz(3) NOT NULL DEFAULT now()
);
CREATE TABLE inrole.card_draws (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 key varchar(100) NOT NULL, activity integer NOT NULL CHECK(activity BETWEEN 0 AND 125),
 "sChance" integer NOT NULL CHECK("sChance" IN(40,45,50)), "bonusChance" integer NOT NULL CHECK("bonusChance" IN(0,10,20)),
 "createdAt" timestamptz(3) NOT NULL DEFAULT now(), UNIQUE("userId",key)
);
CREATE INDEX ON inrole.card_draws("userId","createdAt",id);
CREATE TRIGGER card_draws_immutable BEFORE UPDATE OR DELETE ON inrole.card_draws FOR EACH ROW EXECUTE FUNCTION inrole.reject_record_change();
CREATE TABLE inrole.character_cards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "userId" uuid NOT NULL REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "personId" varchar(64) NOT NULL REFERENCES inrole.people(id) ON DELETE RESTRICT ON UPDATE CASCADE, tier varchar(1) NOT NULL CHECK(tier IN('S','A','B','C')),
 source varchar(20) NOT NULL CHECK(source IN('STARTER','DRAW','BONUS')), "drawId" uuid REFERENCES inrole.card_draws(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 position integer, "expiresAt" timestamptz(3), revoked boolean NOT NULL DEFAULT false, "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
 UNIQUE("drawId",position), CHECK((source='STARTER' AND "drawId" IS NULL AND position IS NULL AND "expiresAt" IS NULL) OR (source<>'STARTER' AND "drawId" IS NOT NULL AND position BETWEEN 1 AND 8)),
 CHECK("expiresAt" IS NULL OR "expiresAt">"createdAt")
);
CREATE INDEX ON inrole.character_cards("userId","personId","expiresAt");
CREATE INDEX ON inrole.character_cards("userId","createdAt",id);
CREATE TABLE inrole.daily_topics (
 day date PRIMARY KEY, "topicId" varchar(64) UNIQUE NOT NULL REFERENCES inrole.topics(id) ON DELETE RESTRICT ON UPDATE CASCADE, title varchar(60) NOT NULL,
 description text NOT NULL, "sourceUrl" text, "settledAt" timestamptz(3)
);
CREATE TABLE inrole.daily_prizes (
 day date NOT NULL REFERENCES inrole.daily_topics(day) ON DELETE RESTRICT ON UPDATE CASCADE, "userId" uuid NOT NULL REFERENCES inrole.app_users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 rank integer NOT NULL CHECK(rank BETWEEN 1 AND 3), score integer NOT NULL CHECK(score>0), copper integer NOT NULL CHECK(copper>=0),
 ingots integer NOT NULL CHECK(ingots>=0), "postId" uuid NOT NULL REFERENCES inrole.posts(id) ON DELETE RESTRICT ON UPDATE CASCADE, "createdAt" timestamptz(3) NOT NULL DEFAULT now(),
 PRIMARY KEY(day,"userId"), UNIQUE(day,rank)
);
CREATE TRIGGER daily_prizes_immutable BEFORE UPDATE OR DELETE ON inrole.daily_prizes FOR EACH ROW EXECUTE FUNCTION inrole.reject_record_change();

-- Preserve historical 10-copper grants. New grants are 20; no historical rows are rewritten.
ALTER TABLE inrole.coin_operations DROP CONSTRAINT coin_operation_shape;
ALTER TABLE inrole.coin_operations ADD CONSTRAINT coin_operation_shape CHECK (
 (kind='DAILY_GRANT' AND amount IN(10,20) AND "recipientId" IS NULL AND "personId" IS NULL AND "postId" IS NULL AND "requestId" IS NULL AND "grantDay" IS NOT NULL AND "grantDay"=("createdAt" AT TIME ZONE 'Asia/Shanghai')::date)
 OR (kind='PERSON_TIP' AND "personId" IS NOT NULL AND "postId" IS NULL AND "recipientId" IS NULL AND "grantDay" IS NULL AND "requestId" IS NOT NULL)
 OR (kind='POST_GIFT' AND "postId" IS NOT NULL AND "recipientId" IS NOT NULL AND "recipientId"<>"actorId" AND "personId" IS NULL AND "grantDay" IS NULL AND "requestId" IS NOT NULL)
);

-- Owner-only helper. It is intentionally not executable by the application role.
CREATE FUNCTION inrole.economy_adjust(p_user uuid,p_copper bigint,p_ingots bigint,p_kind varchar,p_key varchar,p_meta jsonb DEFAULT '{}') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE event_id uuid:=gen_random_uuid();
BEGIN
 PERFORM id FROM inrole.app_users WHERE id=p_user AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 INSERT INTO inrole.ingot_wallets("userId") VALUES(p_user) ON CONFLICT DO NOTHING;
 PERFORM "userId" FROM inrole.wallets WHERE "userId"=p_user FOR UPDATE;
 PERFORM "userId" FROM inrole.ingot_wallets WHERE "userId"=p_user FOR UPDATE;
 IF NOT EXISTS(SELECT 1 FROM inrole.wallets WHERE "userId"=p_user AND balance+p_copper>=0)
 OR NOT EXISTS(SELECT 1 FROM inrole.ingot_wallets WHERE "userId"=p_user AND balance+p_ingots>=0) THEN
  RAISE EXCEPTION 'Insufficient balance' USING ERRCODE='P0002'; END IF;
 INSERT INTO inrole.economy_events(id,"userId",kind,key,"copperDelta","ingotDelta",metadata) VALUES(event_id,p_user,p_kind,p_key,p_copper,p_ingots,p_meta);
 UPDATE inrole.wallets SET balance=balance+p_copper,"updatedAt"=clock_timestamp() WHERE "userId"=p_user;
 UPDATE inrole.ingot_wallets SET balance=balance+p_ingots,"updatedAt"=clock_timestamp() WHERE "userId"=p_user;
 RETURN event_id;
END $$;

CREATE FUNCTION inrole.ensure_daily_topic(p_day date) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE titles text[]:=ARRAY['如果古人也有朋友圈','该不该把工作交给人工智能','历史上的选择，今天再选一次','一件穿越千年的日常用品','名气和实力，谁更重要','如果给你的时代写一句广告','你的角色如何看待内卷'];
 descriptions text[]:=ARRAY['用人物的口吻，写下他最想分享的一条动态。结合人物经历，谈谈古今相通的心情。','站在你扮演人物的立场，聊聊机器能替人做什么，又有什么值得亲自做。此为讨论议题，不代表即时新闻。','挑一个人物经历过的选择，讲讲他会怎样解释自己的决定。请区分史实与想象。','从纸、书、钟表、手机里选一件，讲讲它会怎样改变人物的生活。','有人追求青史留名，有人只想做好眼前的事。你的人物会怎样回答？','用一句有角色辨识度的广告词，介绍你所在的时代，再解释它的来历。','用人物的经历回应今天的压力。你会选择竞争、合作，还是另辟蹊径？'];
 n integer:=((p_day-date '2026-01-01')%7+7)%7+1; tid varchar:='daily-'||p_day::text;
BEGIN
 INSERT INTO inrole.topics(id,name,description) VALUES(tid,to_char(p_day,'MM.DD')||' · '||titles[n]||' '||to_char(p_day,'YYYY'),descriptions[n]) ON CONFLICT(id) DO NOTHING;
 INSERT INTO inrole.daily_topics(day,"topicId",title,description) VALUES(p_day,tid,titles[n],descriptions[n]) ON CONFLICT(day) DO NOTHING;
END $$;
SELECT inrole.ensure_daily_topic(d::date) FROM generate_series((current_timestamp AT TIME ZONE 'Asia/Shanghai')::date-7,(current_timestamp AT TIME ZONE 'Asia/Shanghai')::date+366,interval '1 day') d;

CREATE OR REPLACE FUNCTION inrole.claim_daily(p_actor uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE op uuid; day date:=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
 PERFORM id FROM inrole.app_users WHERE id=p_actor AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 PERFORM inrole.ensure_daily_topic(day); PERFORM inrole.ensure_daily_topic(day+1);
 INSERT INTO inrole.ingot_wallets("userId") VALUES(p_actor) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM inrole.starter_grants WHERE "userId"=p_actor) THEN
  INSERT INTO inrole.character_cards("userId","personId",tier,source)
   SELECT p_actor,p.id,p."cardTier",'STARTER' FROM inrole.people p JOIN inrole.interest_tags i ON i.id=p."primaryInterestId"
   WHERE p.active AND i.active ORDER BY CASE WHEN p.id IN('libai','wukong','newton') THEN 0 ELSE 1 END,p.id LIMIT 3;
  IF FOUND THEN INSERT INTO inrole.starter_grants("userId") VALUES(p_actor); END IF;
 END IF;
 SELECT id INTO op FROM inrole.coin_operations WHERE "actorId"=p_actor AND "grantDay"=day;
 IF op IS NOT NULL THEN RETURN op; END IF;
 op:=gen_random_uuid();
 INSERT INTO inrole.coin_operations(id,kind,"actorId",amount,"grantDay","createdAt") VALUES(op,'DAILY_GRANT',p_actor,20,day,clock_timestamp());
 INSERT INTO inrole.coin_entries(id,"operationId","userId",delta) VALUES(gen_random_uuid(),op,p_actor,20);
 UPDATE inrole.wallets SET balance=balance+20,"updatedAt"=clock_timestamp() WHERE "userId"=p_actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet' USING ERRCODE='23514'; END IF;
 RETURN op;
END $$;

-- Activity comes from persisted, visible, unique interactions, never client counters.
CREATE FUNCTION inrole.daily_activity(p_user uuid,p_day date) RETURNS jsonb
LANGUAGE sql STABLE SET search_path=pg_catalog,inrole AS $$
 WITH bounds AS(SELECT p_day::timestamp AT TIME ZONE 'Asia/Shanghai' AS start_at,(p_day+1)::timestamp AT TIME ZONE 'Asia/Shanghai' AS end_at),
 counts AS(SELECT
  (SELECT count(*)::int FROM inrole.coin_operations WHERE "actorId"=p_user AND "grantDay"=p_day) AS login,
  (SELECT least(3,count(DISTINCT btrim(p.body)))::int FROM inrole.posts p,bounds b WHERE p."authorId"=p_user AND p.visibility='VISIBLE' AND length(btrim(p.body))>=20 AND p."createdAt">=b.start_at AND p."createdAt"<b.end_at) AS posts,
  (SELECT least(5,count(DISTINCT c."postId"))::int FROM inrole.comments c JOIN inrole.posts p ON p.id=c."postId" JOIN inrole.app_users u ON u.id=p."authorId",bounds b WHERE c."authorId"=p_user AND p."authorId"<>p_user AND u.status='ACTIVE' AND c.visibility='VISIBLE' AND p.visibility='VISIBLE' AND length(btrim(c.body))>=5 AND c."createdAt">=b.start_at AND c."createdAt"<b.end_at) AS comments,
  (SELECT least(3,count(DISTINCT o."recipientId"))::int FROM inrole.coin_operations o JOIN inrole.app_users u ON u.id=o."recipientId",bounds b WHERE o."actorId"=p_user AND o.kind='POST_GIFT' AND u.status='ACTIVE' AND o."createdAt">=b.start_at AND o."createdAt"<b.end_at) AS gifts,
  (SELECT least(1,count(*))::int FROM inrole.posts p JOIN inrole.post_topics pt ON pt."postId"=p.id JOIN inrole.daily_topics dt ON dt."topicId"=pt."topicId",bounds b WHERE p."authorId"=p_user AND dt.day=p_day AND p.visibility='VISIBLE' AND length(btrim(p.body))>=20 AND p."createdAt">=b.start_at AND p."createdAt"<b.end_at) AS topic,
  (SELECT least(1,count(*))::int FROM inrole.economy_events WHERE "userId"=p_user AND kind='ROLE_FIT' AND key=p_day::text) AS fit),
 scored AS(SELECT *,login*10+posts*15+comments*5+gifts*5+topic*10+fit*20 AS score FROM counts)
 SELECT to_jsonb(scored)||jsonb_build_object('sChance',CASE WHEN score>=80 THEN 50 WHEN score>=40 THEN 45 ELSE 40 END,'bonusChance',CASE WHEN score>=80 THEN 20 WHEN score>=40 THEN 10 ELSE 0 END,
 'claimedRewards',coalesce((SELECT jsonb_agg((metadata->>'threshold')::int) FROM inrole.economy_events WHERE "userId"=p_user AND kind='ACTIVITY' AND key LIKE p_day::text||':%'),'[]'::jsonb)) FROM scored;
$$;

CREATE FUNCTION inrole.exchange_ingots(p_user uuid,p_amount integer,p_key varchar) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE previous inrole.economy_events;
BEGIN
 IF p_amount IS NULL OR p_amount<1 OR p_amount>10000 OR p_key IS NULL OR p_key!~'^[A-Za-z0-9_-]{16,100}$' THEN RAISE EXCEPTION 'Invalid exchange' USING ERRCODE='23514'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_user AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 SELECT * INTO previous FROM inrole.economy_events WHERE "userId"=p_user AND kind='EXCHANGE' AND key=p_key;
 IF FOUND THEN
  IF previous."ingotDelta"<>p_amount THEN RAISE EXCEPTION 'Idempotency mismatch' USING ERRCODE='P0003'; END IF;
  RETURN previous.id;
 END IF;
 RETURN inrole.economy_adjust(p_user,-5*p_amount::bigint,p_amount::bigint,'EXCHANGE',p_key);
END $$;

-- Uniform rejection sampling of cryptographic UUID bits; no client-side randomness.
CREATE FUNCTION inrole.secure_pick(p_size integer) RETURNS integer
LANGUAGE plpgsql VOLATILE SET search_path=pg_catalog,inrole AS $$
DECLARE n bigint; ceiling bigint;
BEGIN
 IF p_size IS NULL OR p_size<1 OR p_size>1000000 THEN RAISE EXCEPTION 'Invalid pool'; END IF;
 ceiling:=(4294967296/p_size)*p_size;
 LOOP
  n:=('x'||substr(replace(gen_random_uuid()::text,'-',''),1,8))::bit(32)::bigint;
  IF n<ceiling THEN RETURN (n%p_size)::int; END IF;
 END LOOP;
END $$;

CREATE FUNCTION inrole.draw_cards(p_user uuid,p_key varchar) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE did uuid; activity jsonb; tiers text[]; ids varchar[]; perm integer[]; tier text; person_id varchar; expiry timestamptz;
 idx integer; j integer; swap integer; bonus boolean; stamp timestamptz(3):=clock_timestamp();
BEGIN
 IF p_key IS NULL OR p_key!~'^[A-Za-z0-9_-]{16,100}$' THEN RAISE EXCEPTION 'Invalid key' USING ERRCODE='23514'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_user AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 SELECT id INTO did FROM inrole.card_draws WHERE "userId"=p_user AND key=p_key;
 IF did IS NOT NULL THEN RETURN did; END IF;
 -- Lock pools against concurrent catalog deactivation. A missing pool never charges.
 PERFORM p.id FROM inrole.people p JOIN inrole.interest_tags i ON i.id=p."primaryInterestId" WHERE p.active AND i.active ORDER BY p.id FOR SHARE OF p,i;
 FOREACH tier IN ARRAY ARRAY['S','A','B','C'] LOOP
  IF NOT EXISTS(SELECT 1 FROM inrole.people p JOIN inrole.interest_tags i ON i.id=p."primaryInterestId" WHERE p.active AND i.active AND p."cardTier"=tier) THEN RAISE EXCEPTION 'Incomplete card pool' USING ERRCODE='P0004'; END IF;
 END LOOP;
 activity:=inrole.daily_activity(p_user,(stamp AT TIME ZONE 'Asia/Shanghai')::date);
 tiers:=ARRAY['B','B','C','C','C','A',CASE WHEN inrole.secure_pick(100)<(activity->>'sChance')::int THEN 'S' ELSE 'A' END];
 bonus:=inrole.secure_pick(100)<(activity->>'bonusChance')::int;
 -- Shuffle the four permanent positions independently of rarity.
 perm:=ARRAY[1,2,3,4,5,6,7];
 FOR idx IN REVERSE 7..2 LOOP j:=inrole.secure_pick(idx)+1; swap:=perm[idx]; perm[idx]:=perm[j]; perm[j]:=swap; END LOOP;
 did:=gen_random_uuid();
 INSERT INTO inrole.card_draws(id,"userId",key,activity,"sChance","bonusChance","createdAt") VALUES(did,p_user,p_key,(activity->>'score')::int,(activity->>'sChance')::int,(activity->>'bonusChance')::int,stamp);
 PERFORM inrole.economy_adjust(p_user,0,-1,'DRAW',did::text);
 FOR idx IN 1..(CASE WHEN bonus THEN 8 ELSE 7 END) LOOP
  tier:=CASE WHEN idx=8 THEN 'B' ELSE tiers[idx] END;
  SELECT array_agg(p.id ORDER BY p.id) INTO ids FROM inrole.people p JOIN inrole.interest_tags i ON i.id=p."primaryInterestId" WHERE p.active AND i.active AND p."cardTier"=tier;
  person_id:=ids[inrole.secure_pick(array_length(ids,1))+1];
  expiry:=CASE WHEN idx=8 OR idx=ANY(perm[1:4]) THEN NULL ELSE stamp+make_interval(days=>CASE WHEN inrole.secure_pick(2)=0 THEN 1 ELSE 3 END) END;
  INSERT INTO inrole.character_cards("userId","personId",tier,source,"drawId",position,"expiresAt","createdAt") VALUES(p_user,person_id,tier,CASE WHEN idx=8 THEN 'BONUS' ELSE 'DRAW' END,did,idx,expiry,stamp);
 END LOOP;
 RETURN did;
END $$;

CREATE FUNCTION inrole.claim_activity(p_user uuid,p_threshold integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE day date:=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date; op uuid; score integer;
BEGIN
 IF p_threshold IS NULL OR p_threshold NOT IN(20,50,80) THEN RAISE EXCEPTION 'Invalid reward' USING ERRCODE='23514'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_user AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 SELECT id INTO op FROM inrole.economy_events WHERE "userId"=p_user AND kind='ACTIVITY' AND key=day::text||':'||p_threshold::text;
 IF op IS NOT NULL THEN RETURN op; END IF;
 score:=(inrole.daily_activity(p_user,day)->>'score')::int;
 IF score<p_threshold THEN RAISE EXCEPTION 'Activity too low' USING ERRCODE='P0005'; END IF;
 RETURN inrole.economy_adjust(p_user,CASE WHEN p_threshold=20 THEN 5 ELSE 0 END,CASE WHEN p_threshold=20 THEN 0 ELSE 1 END,'ACTIVITY',day::text||':'||p_threshold::text,jsonb_build_object('threshold',p_threshold));
END $$;

CREATE FUNCTION inrole.topic_ranking(p_day date)
RETURNS TABLE("userId" uuid,handle varchar,score integer,likes integer,commenters integer,"postId" uuid,rank integer)
LANGUAGE sql STABLE SET search_path=pg_catalog,inrole AS $$
 WITH candidates AS(SELECT p.* FROM inrole.posts p JOIN inrole.post_topics pt ON pt."postId"=p.id JOIN inrole.daily_topics dt ON dt."topicId"=pt."topicId" JOIN inrole.app_users u ON u.id=p."authorId"
 WHERE dt.day=p_day AND u.status='ACTIVE' AND p.visibility='VISIBLE' AND length(btrim(p.body))>=20 AND p."createdAt">=p_day::timestamp AT TIME ZONE 'Asia/Shanghai' AND p."createdAt"<(p_day+1)::timestamp AT TIME ZONE 'Asia/Shanghai'),
 interactions AS(
 SELECT p."authorId",l."userId",'like' AS kind FROM candidates p JOIN inrole.post_likes l ON l."postId"=p.id JOIN inrole.app_users u ON u.id=l."userId" WHERE l."userId"<>p."authorId" AND u.status='ACTIVE' AND l."createdAt"<(p_day+1)::timestamp AT TIME ZONE 'Asia/Shanghai'
 UNION SELECT p."authorId",c."authorId",'comment' FROM candidates p JOIN inrole.comments c ON c."postId"=p.id JOIN inrole.app_users u ON u.id=c."authorId" WHERE c."authorId"<>p."authorId" AND c.visibility='VISIBLE' AND length(btrim(c.body))>=5 AND u.status='ACTIVE' AND c."createdAt"<(p_day+1)::timestamp AT TIME ZONE 'Asia/Shanghai'),
 totals AS(SELECT "authorId",count(DISTINCT "userId") FILTER(WHERE kind='like')::int AS likes,count(DISTINCT "userId") FILTER(WHERE kind='comment')::int AS commenters FROM interactions GROUP BY "authorId"),
 scored AS(SELECT t.*,t.likes+2*t.commenters AS score,(SELECT id FROM candidates p WHERE p."authorId"=t."authorId" ORDER BY p."createdAt",p.id LIMIT 1) AS post_id FROM totals t)
 SELECT s."authorId",u.handle,s.score,s.likes,s.commenters,s.post_id,row_number() OVER(ORDER BY s.score DESC,s.post_id)::int FROM scored s JOIN inrole.app_users u ON u.id=s."authorId" WHERE s.score>0 ORDER BY s.score DESC,s.post_id LIMIT 50;
$$;

CREATE FUNCTION inrole.settle_daily_topic(p_actor uuid,p_day date) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE winner record; winners jsonb; finished timestamptz; coins integer; gold integer;
BEGIN
 IF p_day IS NULL OR p_day>=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date THEN RAISE EXCEPTION 'Topic still open' USING ERRCODE='P0005'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_actor AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 -- The caller is locked by authorization. Nonblocking day/winner locks avoid opposite-account settlement deadlocks.
 IF NOT pg_try_advisory_xact_lock(724221, p_day-date '2000-01-01') THEN RAISE EXCEPTION 'Settlement busy' USING ERRCODE='P0006'; END IF;
 SELECT "settledAt" INTO finished FROM inrole.daily_topics WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown day' USING ERRCODE='P0004'; END IF;
 IF finished IS NOT NULL THEN RETURN false; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO winners FROM inrole.topic_ranking(p_day) r WHERE rank<=3;
 PERFORM u.id FROM inrole.app_users u WHERE u.id IN(SELECT r."userId" FROM jsonb_to_recordset(winners) AS r("userId" uuid)) ORDER BY u.id FOR UPDATE NOWAIT;
 PERFORM p.id FROM inrole.posts p WHERE p.id IN(SELECT r."postId" FROM jsonb_to_recordset(winners) AS r("postId" uuid)) ORDER BY p.id FOR SHARE NOWAIT;
 -- Snapshot once, then recheck visibility and account state under locks.
 FOR winner IN SELECT r.* FROM jsonb_to_recordset(winners) AS r("userId" uuid,"postId" uuid,rank integer,score integer)
  JOIN inrole.app_users u ON u.id=r."userId" AND u.status='ACTIVE' JOIN inrole.posts p ON p.id=r."postId" AND p.visibility='VISIBLE' LOOP
  coins:=CASE winner.rank WHEN 1 THEN 20 WHEN 2 THEN 10 ELSE 5 END; gold:=CASE winner.rank WHEN 1 THEN 3 WHEN 2 THEN 2 ELSE 1 END;
  INSERT INTO inrole.daily_prizes(day,"userId",rank,score,copper,ingots,"postId") VALUES(p_day,winner."userId",winner.rank,winner.score,coins,gold,winner."postId");
  PERFORM inrole.economy_adjust(winner."userId",coins,gold,'TOPIC',p_day::text,jsonb_build_object('rank',winner.rank,'score',winner.score));
 END LOOP;
 UPDATE inrole.daily_topics SET "settledAt"=clock_timestamp() WHERE day=p_day;
 RETURN true;
END $$;

-- Exact once, human-reviewed fit award. The audit and currency award share one transaction.
CREATE FUNCTION inrole.award_role_fit(p_admin uuid,p_post uuid,p_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE recipient uuid; op uuid; day date:=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
 PERFORM id FROM inrole.app_users WHERE id=p_admin AND status='ACTIVE' AND role='ADMIN' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Admin required' USING ERRCODE='42501'; END IF;
 IF p_reason IS NULL OR length(btrim(p_reason))<5 OR length(p_reason)>500 THEN RAISE EXCEPTION 'Reason required' USING ERRCODE='23514'; END IF;
 SELECT p."authorId" INTO recipient FROM inrole.posts p JOIN inrole.app_users u ON u.id=p."authorId" WHERE p.id=p_post AND p.visibility='VISIBLE' AND u.status='ACTIVE' AND p."createdAt">=day::timestamp AT TIME ZONE 'Asia/Shanghai' AND length(btrim(p.body))>=20 FOR SHARE OF p;
 IF recipient IS NULL OR recipient=p_admin THEN RAISE EXCEPTION 'Unavailable post' USING ERRCODE='P0005'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=recipient FOR UPDATE NOWAIT;
 SELECT id INTO op FROM inrole.economy_events WHERE "userId"=recipient AND kind='ROLE_FIT' AND key=day::text;
 IF op IS NOT NULL THEN RETURN op; END IF;
 op:=inrole.economy_adjust(recipient,5,0,'ROLE_FIT',day::text,jsonb_build_object('postId',p_post));
 INSERT INTO inrole.moderation_actions(id,"actorId",action,"targetType","targetId",reason,"nextState") VALUES(gen_random_uuid(),p_admin,'post.role-fit','post',p_post::text,p_reason,jsonb_build_object('copper',5,'activity',20));
 RETURN op;
END $$;

CREATE FUNCTION inrole.cleanup_closed_economy() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
BEGIN
 IF NEW.status='CLOSED' AND OLD.status<>'CLOSED' THEN UPDATE inrole.character_cards SET revoked=true WHERE "userId"=NEW.id; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER closed_economy AFTER UPDATE OF status ON inrole.app_users FOR EACH ROW EXECUTE FUNCTION inrole.cleanup_closed_economy();
REVOKE ALL ON FUNCTION inrole.economy_adjust(uuid,bigint,bigint,varchar,varchar,jsonb),inrole.ensure_daily_topic(date),inrole.daily_activity(uuid,date),inrole.secure_pick(integer),inrole.exchange_ingots(uuid,integer,varchar),inrole.draw_cards(uuid,varchar),inrole.claim_activity(uuid,integer),inrole.topic_ranking(date),inrole.settle_daily_topic(uuid,date),inrole.award_role_fit(uuid,uuid,text),inrole.cleanup_closed_economy() FROM PUBLIC;
COMMIT;
