import { describe, it, expect } from "vitest";
import { clientReminderTimes } from "../src/lib/reminder-schedule";

const now = new Date("2026-12-07T12:00:00Z");
describe("clientReminderTimes", () => {
  it("compromisso daqui a dias: véspera (24h antes) + 1h antes", () => {
    const start = new Date("2026-12-10T17:00:00Z");
    expect(clientReminderTimes(start, 60, now).map((d) => d.toISOString())).toEqual([
      "2026-12-09T17:00:00.000Z",
      "2026-12-10T16:00:00.000Z",
    ]);
  });
  it("compromisso no mesmo dia: só o lembrete de 1h antes", () => {
    const start = new Date("2026-12-07T20:00:00Z");
    expect(clientReminderTimes(start, 60, now).map((d) => d.toISOString())).toEqual([
      "2026-12-07T19:00:00.000Z",
    ]);
  });
});
