import assert from "node:assert/strict";
import test from "node:test";
import { createConfiguredLogout } from "../src/server/auth/configured-logout";
import { createParticipantSessions, type ParticipantSession } from "../src/server/auth/participant-session";

const origin = "https://mafia.example";
const databaseUrl = "postgres://user:SECRET@db.example/mafia";
function request(headers: Record<string, string> = {}, method = "POST") {
  return new Request(`${origin}/api/session/logout`, { method, headers: { origin, ...headers } });
}

test("설정 누락·잘못된 출처는 연결 없이 503 반환", async () => {
  for (const config of [{}, { origin }, { databaseUrl }, { origin: `${origin}/`, databaseUrl }]) {
    const handler = createConfiguredLogout({ ...config, createRuntime() { throw new Error("must not connect"); } });
    const response = await handler(request());
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("set-cookie"), null);
    assert.deepEqual(await response.json(), { error: "service-unavailable" });
  }
});

test("메서드와 출처는 연결 풀 생성 전에 검증", async () => {
  let created = 0;
  const handler = createConfiguredLogout({ origin, databaseUrl, createRuntime() { created++; throw new Error("must not connect"); } });
  assert.equal((await handler(request({}, "GET"))).status, 405);
  assert.equal((await handler(request({ origin: "https://evil.example" }))).status, 403);
  assert.equal((await handler(new Request(origin, { method: "POST" }))).status, 403);
  assert.equal(created, 0);
});

test("동시 요청 간 세션·풀을 재사용하고 서버 폐기 실행", async () => {
  const rows = new Map<string, ParticipantSession>();
  let created = 0;
  let deletes = 0;
  const store = {
    async insert(key: string, row: ParticipantSession) { rows.set(key, row); },
    async find(key: string) { return rows.get(key) ?? null; },
    async delete(key: string) { deletes++; rows.delete(key); },
  };
  const auth = createParticipantSessions({ origin, store });
  const cookie = (await auth.issue("me")).split(";")[0];
  const handler = createConfiguredLogout({ origin, databaseUrl, createRuntime(options) {
    created++;
    assert.deepEqual(options, { databaseUrl });
    return { store, async close() {} };
  } });
  assert.equal(created, 0);
  const results = await Promise.all([handler(request({ cookie })), handler(request({ cookie }))]);
  assert.ok(results.every((response) => response.status === 204));
  assert.equal(created, 1);
  assert.equal(deletes, 2);
  assert.equal(await auth.authenticate(request({ cookie })), null);
  assert.match(results[0].headers.get("set-cookie")!, /Max-Age=0$/u);
});

test("풀 생성 실패는 비밀값 없는 500이며 다음 요청에서 재구성", async () => {
  let calls = 0;
  const handler = createConfiguredLogout({ origin, databaseUrl, createRuntime() {
    calls++;
    if (calls === 1) throw new Error("SECRET configuration");
    return { store: { async insert() {}, async find() { return null; }, async delete() {} }, async close() {} };
  } });
  const failed = await handler(request());
  assert.equal(failed.status, 500);
  assert.equal(failed.headers.get("set-cookie"), null);
  assert.deepEqual(await failed.json(), { error: "internal-error" });
  assert.equal((await handler(request())).status, 204);
});

test("공개 연결은 평문 DB를 허용하지 않고 오류 상세 비노출", async () => {
  const handler = createConfiguredLogout({ origin, databaseUrl: "postgres://user:SECRET@localhost/mafia?sslmode=disable" });
  const response = await handler(request());
  assert.equal(response.status, 500);
  assert.equal(await response.text(), JSON.stringify({ error: "internal-error" }));
});
