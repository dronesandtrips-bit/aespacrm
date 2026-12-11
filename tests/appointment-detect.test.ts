import { describe, expect, test } from "bun:test";
import { detectAppointment } from "../src/lib/appointment-detect";

const now = new Date("2026-12-11T20:40:00Z"); // sexta 17:40 SP

describe("detectAppointment", () => {
  test("reconhece pré-agendamento com horário 10:30h", () => {
    const r = detectAppointment(
      "Seu horário foi PRÉ-AGENDADO para terça-feira, 15/12, às 10:30h. Em seguida o Jones confirma com você.",
      now,
    );
    expect(r?.startISO).toBe("2026-12-15T13:30:00.000Z");
  });
  test("reconhece 'Confirmado para ... às 10:30h'", () => {
    expect(detectAppointment("Confirmado para terça-feira, 15/12, às 10:30h.", now)?.startISO).toBe(
      "2026-12-15T13:30:00.000Z",
    );
  });
  test("continua reconhecendo 14h", () => {
    expect(detectAppointment("Fica marcado dia 15/12 às 14h", now)?.startISO).toBe("2026-12-15T17:00:00.000Z");
  });
  test("sem palavra de confirmação não detecta", () => {
    expect(detectAppointment("Prefere 15/12 às 10:30h ou 14/12 às 8:30h?", now)).toBeNull();
  });
});
