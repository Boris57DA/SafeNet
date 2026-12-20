import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const { scenarios, choices } = await import(pathToFileURL(process.cwd() + "/js/demo-data.js"));
const db = new PGlite(),
  q = async (sql, v = []) => (await db.query(sql, v)).rows[0]?.x;
const owner = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002";
const as = (id) => db.exec("select set_config('app.uid','" + id + "',false);set role authenticated");
const root = () => db.exec("reset role");
try {
  await db.exec(`create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,raw_app_meta_data jsonb default '{}', email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz default now(),is_anonymous bool default false, deleted_at timestamptz,created_at timestamptz default now());
create function auth.uid() returns uuid language sql as 'select current_setting(''app.uid'')::uuid';
create function auth.jwt() returns jsonb language sql as 'select jsonb_build_object(''is_anonymous'',false)';
insert into auth.users(id,email) values('${owner}','a@example.com'),('${other}','b@example.com');`);
  for (let file of ["schema.sql"]) await db.exec(fs.readFileSync("supabase/" + file, "utf8"));
  await db.exec(
    "insert into radio.owner(key_digest) values(encode(sha256(convert_to('test','UTF8')),'hex'))",
  );
  await as(owner);
  const profile = () => q("select fm_profile() x");
  let run = (await profile()).run;
  assert.equal((await q("select fm_catalog() x")).length, 30);
  assert.equal((await q("select fm_catalog() x"))[0].options[0].is_correct, undefined);
  await assert.rejects(q("select * from radio.catalog"), /permission/);
  await assert.rejects(q("select fm_players() x"), /Not authorised/);
  await q("select fm_edit('Ivan','+359 888 123 000')");
  const editor = (op, id = null, rev = null) =>
    q("select fm_question($1,$2,$3,1,1,$4,1) x", [op, id, rev, JSON.stringify(sample)]);
  const sample = (await q("select fm_practice() x"))[0].content;
  await assert.rejects(editor("add"), /Not authorised/);
  await q("select fm_claim('test')");
  const newId = await editor("add");
  await editor("edit", newId, 1);
  await assert.rejects(editor("delete", newId, 1), /Reload/);
  await editor("delete", newId, 2);
  assert.equal((await profile()).role, "owner");
  await q("select fm_manage($1,'promote')", [other]);
  await as(other);
  assert.equal((await q("select fm_players() x")).length, 2);
  await assert.rejects(q("select fm_manage($1,'delete')", [owner]), /Not authorised/);
  await root();
  await db.exec(
    'update auth.users set raw_app_meta_data=\'{"origin":"radio17_fixture"}\' where id=\'' +
      other +
      "'",
  );
  await as(other);
  assert.equal((await q("select fm_players() x")).length, 1);
  await assert.rejects(q("select fm_manage($1,'reset')", [owner]), /Not authorised/);
  await as(owner);
  await q("select fm_manage($1,'revoke')", [other]);
  await as(other);
  await assert.rejects(q("select fm_players() x"), /Not authorised/);
  await as(owner);
  let answer = (id) => q("select fm_answer($1,$2) x", [run, id]);
  let film = (id, done) => q("select fm_screen($1,$2,$3) x", [run, id, done]);
  const advance = async (i) => {
    await film(i, false);
    await assert.rejects(film(i, true), /in progress/);
    await root();
    await db.exec("update radio.players set started_at=now()-interval '25 seconds'");
    await as(owner);
    assert.equal(await film(i, true), i + 1);
  };
  const state = {
    submitted: true,
    checks: {},
    decisions: Object.fromEntries(
      ["festival", "library", "bus", "poll", "garden", "audio"].map((id) => [id, "hold"]),
    ),
  };
  const news = () => q("select fm_news($1,0) x", [JSON.stringify(state)]);
  await assert.rejects(news(), /campaign/);
  let last;
  for (let i = 0; i < 30; i++) {
    const id = scenarios[i].id,
      opts = choices.filter((x) => x.scenario_id === id);
    const filmNo = i + Math.floor(i / 10);
    await assert.rejects(answer(opts[0].id), /scene/);
    if (i > 0 && i % 10 === 0) await advance(filmNo - 1);
    await advance(filmNo);
    if (i < 29) await assert.rejects(answer(scenarios[i + 1].id * 10 + 1), /locked/);
    if (i % 3 === 0) {
      assert.equal((await answer(opts.find((x) => !x.is_correct).id)).is_correct, false);
      await assert.rejects(film(filmNo + 1, false), /locked/);
    }
    last = await answer(opts.find((x) => x.is_correct).id);
    assert.equal(last.points_earned, i % 3 === 0 ? 0 : 100);
    assert.equal((await profile()).solved, i + 1);
  }
  await assert.rejects(news(), /campaign/);
  await advance(32);
  assert.equal((await news()).revision, 1);
  let rev = 1;
  const move = (l, i, v) => q("select fm_move($1,$2,$3,$4) x", [l, i, v, rev]);
  await assert.rejects(move(4, "verify", "run"), /level 3/);
  for (const [i, id] of ["school", "prize", "update", "macro", "teacher", "remote"].entries()) {
    assert.equal((await move(3, id, i % 2 ? "block" : "allow")).accepted, true);
    rev++;
  }
  for (const id of ["isolate", "report", "revoke", "secure", "restore", "verify"]) {
    assert.equal((await move(4, id, "run")).accepted, true);
    rev++;
  }
  await q("select fm_restart($1)", [last.id]);
  assert.equal((await q("select fm_history() x"))[0].points, 2000);
  assert.equal((await profile()).solved, 0);
  await assert.rejects(answer(1));
  await q("select fm_manage($1,'reset')", [other]);
  await q("select fm_manage($1,'delete')", [other]);
  await as(other);
  await assert.rejects(profile(), /Login/);
  await as(owner);
  await q("select fm_manage($1,'delete')", [owner]);
  await root();
  await db.exec("insert into auth.users(id,email) values ('" + owner + "','else@example.com')");
  await as(owner);
  await assert.rejects(q("select fm_claim('test')"), /Invalid/);
  await root();
  await db.exec("update auth.users set email='a@example.com' where id='" + owner + "'");
  await as(owner);
  await q("select fm_claim('test')");
  assert.equal((await profile()).role, "owner");
  console.log(
    "PASS PostgreSQL: 33 gates, 30 missions, retries, score, role boundaries, ownership, reset, deletion, archive, all four levels",
  );
} catch (e) {
  console.error(e.message, e.position, e.detail, e.where);
  process.exitCode = 1;
} finally {
  await db.close();
}
