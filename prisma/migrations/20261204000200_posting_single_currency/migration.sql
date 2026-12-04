BEGIN;
-- Keep historical ledgers. Former copper becomes the sole yuanbao unit.
ALTER TABLE inrole.economy_events DROP CONSTRAINT economy_events_kind_check;
ALTER TABLE inrole.economy_events ADD CONSTRAINT economy_events_kind_check CHECK(kind IN('EXCHANGE','DRAW','ACTIVITY','TOPIC','ROLE_FIT','CURRENCY_MERGE'));
LOCK TABLE inrole.wallets,inrole.ingot_wallets IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO inrole.economy_events("userId",kind,key,"copperDelta","ingotDelta",metadata)
 SELECT "userId",'CURRENCY_MERGE','single-yuanbao-v1',balance*5,-balance,jsonb_build_object('oldIngotValue',5)
 FROM inrole.ingot_wallets WHERE balance>0;
UPDATE inrole.wallets w SET balance=w.balance+i.balance*5,"updatedAt"=clock_timestamp()
 FROM inrole.ingot_wallets i WHERE i."userId"=w."userId" AND i.balance>0;
UPDATE inrole.ingot_wallets SET balance=0,"updatedAt"=clock_timestamp() WHERE balance>0;

CREATE OR REPLACE FUNCTION inrole.claim_daily(p_actor uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE op uuid; day date:=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
 PERFORM id FROM inrole.app_users WHERE id=p_actor AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 PERFORM inrole.ensure_daily_topic(day); PERFORM inrole.ensure_daily_topic(day+1);
 SELECT id INTO op FROM inrole.coin_operations WHERE "actorId"=p_actor AND "grantDay"=day;
 IF op IS NOT NULL THEN RETURN op; END IF;
 op:=gen_random_uuid();
 INSERT INTO inrole.coin_operations(id,kind,"actorId",amount,"grantDay","createdAt") VALUES(op,'DAILY_GRANT',p_actor,20,day,clock_timestamp());
 INSERT INTO inrole.coin_entries(id,"operationId","userId",delta) VALUES(gen_random_uuid(),op,p_actor,20);
 UPDATE inrole.wallets SET balance=balance+20,"updatedAt"=clock_timestamp() WHERE "userId"=p_actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet' USING ERRCODE='23514'; END IF;
 RETURN op;
END $$;

CREATE OR REPLACE FUNCTION inrole.economy_adjust(p_user uuid,p_copper bigint,p_ingots bigint,p_kind varchar,p_key varchar,p_meta jsonb DEFAULT '{}') RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE event_id uuid:=gen_random_uuid();
BEGIN
 IF p_ingots IS DISTINCT FROM 0 OR p_kind IS DISTINCT FROM 'TOPIC' OR p_copper IS NULL OR p_copper NOT IN(5,10,20) THEN
  RAISE EXCEPTION 'Unsupported money operation' USING ERRCODE='23514'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_user AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 PERFORM "userId" FROM inrole.wallets WHERE "userId"=p_user FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Missing wallet' USING ERRCODE='23514'; END IF;
 INSERT INTO inrole.economy_events(id,"userId",kind,key,"copperDelta","ingotDelta",metadata) VALUES(event_id,p_user,p_kind,p_key,p_copper,0,p_meta);
 UPDATE inrole.wallets SET balance=balance+p_copper,"updatedAt"=clock_timestamp() WHERE "userId"=p_user;
 RETURN event_id;
END $$;

CREATE OR REPLACE FUNCTION inrole.settle_daily_topic(p_actor uuid,p_day date) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$
DECLARE winner record; winners jsonb; finished timestamptz; amount integer;
BEGIN
 IF p_day IS NULL OR p_day>=(clock_timestamp() AT TIME ZONE 'Asia/Shanghai')::date THEN RAISE EXCEPTION 'Topic still open' USING ERRCODE='P0005'; END IF;
 PERFORM id FROM inrole.app_users WHERE id=p_actor AND status='ACTIVE' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Inactive account' USING ERRCODE='23514'; END IF;
 IF NOT pg_try_advisory_xact_lock(724221,p_day-date '2000-01-01') THEN RAISE EXCEPTION 'Settlement busy' USING ERRCODE='P0006'; END IF;
 SELECT "settledAt" INTO finished FROM inrole.daily_topics WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown day' USING ERRCODE='P0004'; END IF;
 IF finished IS NOT NULL THEN RETURN false; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r)),'[]') INTO winners FROM inrole.topic_ranking(p_day) r WHERE rank<=3;
 PERFORM u.id FROM inrole.app_users u WHERE u.id IN(SELECT r."userId" FROM jsonb_to_recordset(winners) AS r("userId" uuid)) ORDER BY u.id FOR UPDATE NOWAIT;
 PERFORM p.id FROM inrole.posts p WHERE p.id IN(SELECT r."postId" FROM jsonb_to_recordset(winners) AS r("postId" uuid)) ORDER BY p.id FOR SHARE NOWAIT;
 FOR winner IN SELECT r.* FROM jsonb_to_recordset(winners) AS r("userId" uuid,"postId" uuid,rank integer,score integer)
  JOIN inrole.app_users u ON u.id=r."userId" AND u.status='ACTIVE' JOIN inrole.posts p ON p.id=r."postId" AND p.visibility='VISIBLE' LOOP
  amount:=CASE winner.rank WHEN 1 THEN 20 WHEN 2 THEN 10 ELSE 5 END;
  INSERT INTO inrole.daily_prizes(day,"userId",rank,score,copper,ingots,"postId") VALUES(p_day,winner."userId",winner.rank,winner.score,amount,0,winner."postId");
  PERFORM inrole.economy_adjust(winner."userId",amount,0,'TOPIC',p_day::text,jsonb_build_object('rank',winner.rank,'score',winner.score));
 END LOOP;
 UPDATE inrole.daily_topics SET "settledAt"=clock_timestamp() WHERE day=p_day;
 RETURN true;
END $$;

-- Retired data remains, but former write capabilities cannot be used again.
CREATE OR REPLACE FUNCTION inrole.exchange_ingots(p_user uuid,p_amount integer,p_key varchar) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$ BEGIN RAISE EXCEPTION 'Feature removed' USING ERRCODE='0A000'; END $$;
CREATE OR REPLACE FUNCTION inrole.draw_cards(p_user uuid,p_key varchar) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$ BEGIN RAISE EXCEPTION 'Feature removed' USING ERRCODE='0A000'; END $$;
CREATE OR REPLACE FUNCTION inrole.claim_activity(p_user uuid,p_threshold integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$ BEGIN RAISE EXCEPTION 'Feature removed' USING ERRCODE='0A000'; END $$;
CREATE OR REPLACE FUNCTION inrole.award_role_fit(p_admin uuid,p_post uuid,p_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,inrole AS $$ BEGIN RAISE EXCEPTION 'Feature removed' USING ERRCODE='0A000'; END $$;
COMMIT;
