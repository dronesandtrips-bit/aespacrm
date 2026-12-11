import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = { target: string; phone: string; remind_at: string; status: string };
type Handler = (args: { request: Request }) => Promise<Response>;
const state = vi.hoisted(() => ({ rows: [] as Row[], handlers: new Map<string, Handler>() }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: (path: string) => (options: { server: { handlers: { POST: Handler } } }) => {
    state.handlers.set(path, options.server.handlers.POST);
    return options;
  },
}));
vi.mock("@/integrations/supabase/server", () => ({
  checkApiKey: () => false,
  requireUserJwt: async () => ({ userId: "test-owner" }),
  PUBLIC_CORS: {},
  jsonResponse: (body: unknown, status = 200) => Response.json(body, { status }),
  getSupabaseAdmin: () => ({ from: (table: string) => {
    expect(table).toBe("crm_appointment_reminders");
    const query = { eq: (_key: string, _value: unknown) => query,
      then: (resolve: (value: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve) };
    return {
      delete: () => query,
      insert: async (rows: Row[]) => { state.rows.push(...rows); return { error: null }; },
    };
  } }),
}));
vi.mock("@/lib/calendar-availability.server", () => ({
  violatesMinLead: () => false,
  findFreeSlots: async () => ({ slots: [] }),
}));

import "../src/routes/api.public.calendar.create-event";
import "../src/routes/api.public.calendar.update-event";
import "../src/routes/api.public.calendar.auto-book";

beforeEach(() => {
  state.rows.length = 0;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-10T22:00:00Z"));
  vi.stubEnv("LOVABLE_API_KEY", "isolated-test-key");
  vi.stubEnv("GOOGLE_CALENDAR_API_KEY", "isolated-test-connection");
  vi.stubEnv("EVOLUTION_API_URL", "");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ id: "test-event" })));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function invoke(path: string, extras: Record<string, unknown> = {}) {
  const handler = state.handlers.get(`/api/public/calendar/${path}`);
  if (!handler) throw new Error(`Handler ausente: ${path}`);
  return handler({ request: new Request(`https://test.invalid/api/public/calendar/${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      title: "Visita de teste", startISO: "2026-12-17T12:00:00Z", durationMinutes: 60,
      reminderMinutes: 60, contactPhone: "5554000000001", ownerPhone: "5554000000002", ...extras,
    }),
  }) });
}

describe("avisos pessoais nos caminhos de agendamento", () => {
  for (const path of ["create-event", "update-event", "auto-book"]) {
    it(`${path}: persiste 48h e 1h apenas para dono, sem alterar os avisos do cliente`, async () => {
      const response = await invoke(path, {
        eventId: "test-event", replaceReminders: true,
        phone: "5554000000001", allowConflict: true, allowSameDay: true,
      });
      expect(response.status).toBe(200);
      expect(state.rows.filter(row => row.target === "owner")).toEqual([
        expect.objectContaining({ phone: "5554000000002", remind_at: "2026-12-17T11:00:00.000Z", status: "pending" }),
        expect.objectContaining({ phone: "5554000000002", remind_at: "2026-12-15T12:00:00.000Z", status: "pending" }),
      ]);
      expect(state.rows.filter(row => row.target === "client")).toEqual([
        expect.objectContaining({ phone: "5554000000001", remind_at: "2026-12-16T12:00:00.000Z", status: path === "auto-book" ? "paused" : "pending" }),
        expect.objectContaining({ phone: "5554000000001", remind_at: "2026-12-17T11:00:00.000Z", status: path === "auto-book" ? "paused" : "pending" }),
      ]);
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  }
});