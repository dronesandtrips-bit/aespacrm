import { describe, it, expect } from "vitest";
import { clientReminderTimes, ownerReminderTimes } from "../src/lib/reminder-schedule";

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

describe("ownerReminderTimes", () => {
  it("dono recebe 48h antes além do aviso normal de 1h", () => {
    expect(ownerReminderTimes(new Date("2026-12-17T12:00:00Z"), 60, now).map(d => d.toISOString())).toEqual([
      "2026-12-17T11:00:00.000Z",
      "2026-12-15T12:00:00.000Z",
    ]);
  });
  it("menos de 48h mantém somente o aviso normal", () => {
    expect(ownerReminderTimes(new Date("2026-12-08T12:00:00Z"), 60, now).map(d => d.toISOString())).toEqual([
      "2026-12-08T11:00:00.000Z",
    ]);
  });
  it("48h exatas não criam aviso vencido imediato", () => {
    expect(ownerReminderTimes(new Date("2026-12-09T12:00:00Z"), 60, now).map(d => d.toISOString())).toEqual([
      "2026-12-09T11:00:00.000Z",
    ]);
  });
  it("antecedência escolhida igual a 48h não duplica o aviso", () => {
    expect(ownerReminderTimes(new Date("2026-12-17T12:00:00Z"), 2880, now).map(d => d.toISOString())).toEqual([
      "2026-12-15T12:00:00.000Z",
    ]);
  });
  it("reagendamento recalcula os dois horários sem conservar a data antiga", () => {
    const oldStart = new Date("2026-12-17T12:00:00Z");
    const newStart = new Date("2026-12-18T17:00:00Z");
    expect(ownerReminderTimes(newStart, 60, now).map(d => d.toISOString())).toEqual([
      "2026-12-18T16:00:00.000Z", "2026-12-16T17:00:00.000Z",
    ]);
    expect(ownerReminderTimes(newStart, 60, now)).not.toEqual(ownerReminderTimes(oldStart, 60, now));
  });
});
