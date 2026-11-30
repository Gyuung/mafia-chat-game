import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import { Client } from "pg";
import { createPostgresSessionRuntime } from "../../src/server/auth/postgres-runtime";
import { createParticipantSessions } from "../../src/server/auth/participant-session";
import { createLogoutHandler } from "../../src/server/auth/logout-handler";

test("실제 PostgreSQL 세션 저장·재연결·폐기", { timeout: 60000 }, async (t) => {
  // 운영 설정은 읽지 않습니다. 매 실행마다 새로 만든 로컬 전용 테스트 DB만 허용합니다.
  const databaseUrl = process.env.SESSION_TEST_DATABASE_URL;
  assert.ok(databaseUrl, "SESSION_TEST_DATABASE_URL에 새 로컬 테스트 DB를 설정하세요.");
  let url: URL;
  try { url = new URL(databaseUrl); }
  catch { throw new Error("테스트 DB 주소를 확인하세요."); }
  assert.ok(["postgres:", "postgresql:"].includes(url.protocol)
    && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
    && url.pathname === "/mafia_sessions_test"
    && url.searchParams.toString() === "sslmode=disable" && !url.hash,
  "로컬 mafia_sessions_test DB와 sslmode=disable만 허용합니다.");

  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  const runtimes: ReturnType<typeof createPostgresSessionRuntime>[] = [];
  const hashes: string[] = [];
  function runtime() {
    const value = createPostgresSessionRuntime({ databaseUrl: databaseUrl!, allowInsecureLocal: true });
    runtimes.push(value);
    return value;
  }
  await client.connect();
  try {
    const existing = await client.query("SELECT to_regclass('public.mafia_participant_sessions') AS name");
    assert.equal(existing.rows[0].name, null, "기존 테이블이 있습니다. 새 테스트 DB에서 실행하세요.");
    await t.test("초기 마이그레이션을 실제 서버에 적용", async () => {
      await client.query(await readFile("db/migrations/001_participant_sessions.sql", "utf8"));
      const result = await client.query("SELECT to_regclass('public.mafia_participant_sessions_expiry_idx') AS name");
      assert.ok(result.rows[0].name);
    });

    const first = runtime();
    const second = runtime();
    const hash = randomBytes(32).toString("hex");
    hashes.push(hash);
    const session = { playerId: "integration-me", issuedAt: Date.now(), expiresAt: Date.now() + 60000 };
    await t.test("동일 해시 동시 삽입은 한 건만 성공", async () => {
      const results = await Promise.allSettled([first.store.insert(hash, session), second.store.insert(hash, session)]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(results.filter((result) => result.status === "rejected").length, 1);
      assert.deepEqual(await second.store.find(hash), session);
    });
    await t.test("DB 제약이 잘못된 수명을 거절", async () => {
      await assert.rejects(client.query(
        "INSERT INTO public.mafia_participant_sessions VALUES ($1, $2, $3, $4)",
        [randomBytes(32).toString("hex"), "invalid", 1000, 1000],
      ), (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "23514");
    });
    await t.test("연결 풀을 종료하고 새로 생성해도 세션 유지", async () => {
      await first.close();
      assert.deepEqual(await runtime().store.find(hash), session);
    });
    await t.test("만료 세션은 DB에 남아 있어도 인증 거절", async () => {
      let now = Date.now();
      const auth = createParticipantSessions({ origin: "https://mafia.example", store: second.store, ttlSeconds: 1, now: () => now });
      const cookie = (await auth.issue("expired")).split(";")[0];
      hashes.push(createHash("sha256").update(cookie.split("=")[1]).digest("hex"));
      now += 1000;
      assert.equal(await auth.authenticate(new Request("https://mafia.example", { headers: { cookie } })), null);
    });
    await t.test("로그아웃 후 새 풀에서도 기존 쿠키 인증 불가", async () => {
      const origin = "https://mafia.example";
      const auth = createParticipantSessions({ origin, store: second.store });
      const cookie = (await auth.issue("logout-me")).split(";")[0];
      hashes.push(createHash("sha256").update(cookie.split("=")[1]).digest("hex"));
      const request = new Request(origin, { method: "POST", headers: { cookie, origin } });
      assert.deepEqual(await auth.authenticate(request), { playerId: "logout-me" });
      assert.equal((await createLogoutHandler({ origin, sessions: auth })(request)).status, 204);
      const fresh = createParticipantSessions({ origin, store: runtime().store });
      assert.equal(await fresh.authenticate(request), null);
    });
  } finally {
    // 테스트에서 생성한 행만 정리하며 기존 데이터와 테이블은 삭제하지 않습니다.
    try {
      if (hashes.length) await client.query("DELETE FROM public.mafia_participant_sessions WHERE token_hash = ANY($1::text[])", [hashes]);
    } finally {
      await Promise.allSettled(runtimes.map((value) => value.close()));
      await client.end();
    }
  }
});
