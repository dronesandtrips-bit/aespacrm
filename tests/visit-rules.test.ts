import { describe, expect, test } from "bun:test";
import { conflictsWithBuffer, isVisitTime, visitFee, visitSlots } from "../src/lib/visit-rules";

// 15/12/2026 é terça-feira; 00:00 SP = 03:00 UTC
const dayStart = Date.parse("2026-12-15T03:00:00Z");
const sp = (hhmm: string, day = "2026-12-15") => new Date(`${day}T${hhmm}:00-03:00`).toISOString();

describe("visitas pela manhã", () => {
  test("agenda livre oferece 08:30, 09:30 e 10:30", () => {
    expect(visitSlots([], dayStart, 1)).toEqual([sp("08:30"), sp("09:30"), sp("10:30")]);
  });
  test("deixa 1 hora de folga depois de um compromisso", () => {
    const busy = [{ start: sp("08:30"), end: sp("09:30") }];
    expect(visitSlots(busy, dayStart, 1)).toEqual([sp("10:30")]);
  });
  test("tarde (instalações) e fim de semana não são oferecidos", () => {
    expect(isVisitTime(sp("14:00"))).toBe(false);
    expect(isVisitTime(sp("10:30"))).toBe(true);
    expect(isVisitTime(sp("09:00", "2026-12-19"))).toBe(false); // sábado
    expect(visitSlots([], Date.parse("2026-12-19T03:00:00Z"), 2)).toEqual([]);
  });
  test("conflito considera a folga", () => {
    const busy = [{ start: sp("10:30"), end: sp("11:30") }];
    expect(conflictsWithBuffer(sp("09:30"), 60, busy)).toBe(true);
    expect(conflictsWithBuffer(sp("08:30"), 60, busy)).toBe(false);
  });
});

describe("taxa de visita técnica", () => {
  test("até 8 km não cobra; acima de 8 km cobra R$ 125", () => {
    expect(visitFee(8)).toEqual({ required: false, amount: 0 });
    expect(visitFee(8.1)).toEqual({ required: true, amount: 125 });
  });
});
