import { createConfiguredLogout } from "../../../../server/auth/configured-logout";

export const runtime = "nodejs";

const logout = createConfiguredLogout({
  origin: process.env.SESSION_ORIGIN,
  databaseUrl: process.env.SESSION_DATABASE_URL,
});

export async function POST(request: Request): Promise<Response> {
  return logout(request);
}
