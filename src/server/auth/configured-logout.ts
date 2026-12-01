import { createLogoutHandler } from "./logout-handler";
import { createParticipantSessions } from "./participant-session";
import { createPostgresSessionRuntime } from "./postgres-runtime";

type Options = {
  origin?: string;
  databaseUrl?: string;
  createRuntime?: typeof createPostgresSessionRuntime;
};

// 서버 인스턴스마다 한 번 구성하고 요청 사이에서 연결 풀만 재사용합니다.
export function createConfiguredLogout({ origin, databaseUrl, createRuntime = createPostgresSessionRuntime }: Options) {
  const unavailable = () => Response.json({ error: "service-unavailable" }, { status: 503,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  if (!origin || !databaseUrl) return async () => unavailable();
  let sessions: ReturnType<typeof createParticipantSessions> | undefined;
  try {
    return createLogoutHandler({ origin, sessions: {
      async revoke(request) {
        // 출처 검사를 통과한 요청에서만 풀을 만들며 평문 로컬 DB는 공개 라우트에서 허용하지 않습니다.
        if (!sessions) {
          const runtime = createRuntime({ databaseUrl });
          sessions = createParticipantSessions({ origin, store: runtime.store });
        }
        return sessions.revoke(request);
      },
    } });
  } catch { return async () => unavailable(); }
}
