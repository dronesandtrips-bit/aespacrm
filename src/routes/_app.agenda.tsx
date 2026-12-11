// Agenda — lista os compromissos do Google Agenda conectado e permite
// editar (título, data/hora, duração, local, descrição) ou cancelar.
// Aditivo: não altera o fluxo de agendamento pelo WhatsWeb.
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CalendarDays,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Bot,
  CheckCircle2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  UserPlus,
} from "lucide-react";
import { authFetch } from "@/lib/auth-fetch";
import { AgendaWeekView } from "@/components/AgendaWeekView";
import { contactsDb, type Contact } from "@/lib/db";
import { unresolved, closureDate, agendaEntryView, type ClosureEvent, type ClosureStatus } from "@/lib/agenda-closure";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";


const DEFAULT_OWNER_PHONE = "5554991495959";

export const Route = createFileRoute("/_app/agenda")({
  validateSearch: (search: Record<string, unknown>): { view?: "semana" | "lista" | "pendentes" } => (search.view ? { view: agendaEntryView(search.view) } : {}),
  component: AgendaPage,
  head: () => ({
    meta: [
      { title: "Agenda | ZapCRM" },
      {
        name: "description",
        content: "Gerencie compromissos, lembretes e confirmações da agenda do ZapCRM.",
      },
      { property: "og:title", content: "Agenda | ZapCRM" },
      {
        property: "og:description",
        content: "Gerencie compromissos, lembretes e confirmações da agenda do ZapCRM.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type CalEvent = {
  id: string;
  title: string;
  description: string;
  location: string;
  htmlLink: string | null;
  start: string | null;
  end: string | null;
  allDay: boolean;
  pending?: boolean;
  reminder?: {
    contactPhone: string;
    contactName: string;
    ownerPhone: string;
    reminderMinutes: number | null;
  } | null;
};

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function durationOf(e: CalEvent): string {
  if (!e.start || !e.end) return "60";
  const mins = Math.round((new Date(e.end).getTime() - new Date(e.start).getTime()) / 60000);
  const allowed = [15, 30, 60, 90, 120, 240];
  const nearest = allowed.reduce((a, b) => (Math.abs(b - mins) < Math.abs(a - mins) ? b : a), 60);
  return String(nearest);
}

function AgendaPage() {
  const search = Route.useSearch();
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadInFlight = useRef(false);
  const [editing, setEditing] = useState<CalEvent | null>(null);
  const [creating, setCreating] = useState(false);
  const [view, setView] = useState<"lista" | "semana" | "pendentes">(agendaEntryView(search.view));
  useEffect(() => { setView(agendaEntryView(search.view)); }, [search.view]);
  const [closures, setClosures] = useState<ClosureEvent[]>([]);
  const [digestEnabled, setDigestEnabled] = useState(false);
  const [closureError, setClosureError] = useState("");
  const [bookingNotices, setBookingNotices] = useState<Array<{ id: string; kind: string; title?: string | null; start?: string | null; error?: string | null }>>([]);
  const [noticeBusy, setNoticeBusy] = useState<string | null>(null);
  const [closureBusy, setClosureBusy] = useState<string | null>(null);
  const [lastDigest, setLastDigest] = useState<{ state: string; error?: string } | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);


  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [duration, setDuration] = useState("60");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [contactQuery, setContactQuery] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactName, setContactName] = useState("");
  const [ownerPhone, setOwnerPhone] = useState(DEFAULT_OWNER_PHONE);
  const [reminderMinutes, setReminderMinutes] = useState("1440");

  const load = useCallback(async (background = false) => {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    if (!background) setRefreshing(true);
    try {
      const res = await authFetch("/api/public/calendar/events?days=120&past=90");
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      setEvents(json.events ?? []);
      const closureRes = await authFetch("/api/public/calendar/closure");
      const closureJson = await closureRes.json();
      if (closureRes.ok && closureJson.ok) {
        setClosures(closureJson.events ?? []);
        setDigestEnabled(Boolean(closureJson.enabled));
        setLastDigest(closureJson.lastDigest ?? null);
        setBookingNotices(closureJson.bookingNotices ?? []);
        setClosureError("");
      } else setClosureError(closureJson.error ?? "Não foi possível carregar o fechamento.");
    } catch (e: any) {
      if (!background) toast.error(`Falha ao carregar agenda: ${e?.message ?? String(e)}`);
    } finally {
      loadInFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(true); }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const changeClosure = async (eventId: string, status: ClosureStatus) => {
    setClosureBusy(eventId);
    try {
      const res = await authFetch("/api/public/calendar/closure", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", eventId, status }) });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error);
      toast.success(status === "completed" ? "Compromisso concluído" : status === "no_show" ? "Não comparecimento registrado" : "Remarcação pendente");
      if (json.calendarWarning) toast.warning("Desfecho salvo no CRM; não foi possível atualizar o título no Google Agenda.");
      await load();
    } catch (error) { toast.error(String(error)); }
    finally { setClosureBusy(null); }
  };
  const handleNotice = async (id: string, op: "resend" | "dismiss") => {
    setNoticeBusy(id);
    try {
      const res = await authFetch("/api/public/calendar/closure", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "notice", id, op }) });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error);
      if (op === "resend") {
        if (json.notice?.error) toast.error(`Reenvio falhou: ${json.notice.error}`);
        else toast.success("Aviso reenviado para o seu WhatsApp");
      }
      await load(true);
    } catch (error) { toast.error(String(error)); }
    finally { setNoticeBusy(null); }
  };
  const configureDigest = async (enabled: boolean) => {
    setClosureBusy("config");
    try {
      const res = await authFetch("/api/public/calendar/closure", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "configure", enabled }) });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error);
      setDigestEnabled(enabled);
      toast.success(enabled ? "Resumo diário ativado para 18h" : "Resumo diário desativado");
    } catch (error) { toast.error(String(error)); }
    finally { setClosureBusy(null); }
  };
  const pendingClosures = closures.filter(e => unresolved(e, new Date()));

  useEffect(() => {
    contactsDb
      .list()
      .then(setContacts)
      .catch(() => setContacts([]));
  }, []);

  const contactMatches = useMemo(() => {
    const q = contactQuery.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/\D/g, "");
    return contacts
      .filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          (digits.length >= 3 && (c.phone ?? "").includes(digits)),
      )
      .slice(0, 6);
  }, [contactQuery, contacts]);

  const openEdit = (e: CalEvent) => {
    setEditing(e);
    setTitle(e.title);
    setWhen(e.start ? toLocalInput(e.start) : "");
    setDuration(durationOf(e));
    setLocation(e.location ?? "");
    setDescription(e.description ?? "");
    setContactPhone(e.reminder?.contactPhone ?? "");
    setContactName(e.reminder?.contactName ?? "");
    setContactQuery(
      e.reminder?.contactName || e.reminder?.contactPhone
        ? `${e.reminder?.contactName ?? ""}`.trim() || (e.reminder?.contactPhone ?? "")
        : "",
    );
    setOwnerPhone(e.reminder?.ownerPhone ?? DEFAULT_OWNER_PHONE);
    setReminderMinutes(String(e.reminder?.reminderMinutes ?? 60));
  };

  const openCreate = (at?: Date) => {
    const d = at ? new Date(at) : new Date();
    if (!at) {
      d.setMinutes(0, 0, 0);
      d.setHours(d.getHours() + 1);
    }
    setEditing(null);
    setCreating(true);
    setTitle("");
    setWhen(toLocalInput(d.toISOString()));
    setDuration("60");
    setLocation("");
    setDescription("");
    setContactPhone("");
    setContactName("");
    setContactQuery("");
    setOwnerPhone(DEFAULT_OWNER_PHONE);
    setReminderMinutes("60");
  };

  // Arrastar um bloco na visão semanal reagenda o compromisso.
  const handleMove = async (ev: CalEvent, newStart: Date) => {
    const mins =
      ev.start && ev.end
        ? Math.max(5, Math.round((new Date(ev.end).getTime() - new Date(ev.start).getTime()) / 60000))
        : 60;
    setMovingId(ev.id);
    const prev = events;
    setEvents((list) =>
      list.map((x) =>
        x.id === ev.id
          ? {
              ...x,
              start: newStart.toISOString(),
              end: new Date(newStart.getTime() + mins * 60_000).toISOString(),
            }
          : x,
      ),
    );
    try {
      const res = await authFetch("/api/public/calendar/update-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: ev.id,
          title: ev.title,
          startISO: newStart.toISOString(),
          durationMinutes: mins,
          description: ev.description || undefined,
          location: ev.location || undefined,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
        }),
      });
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      toast.success(
        `Reagendado para ${newStart.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`,
      );
      await load();
    } catch (e: any) {
      setEvents(prev);
      toast.error(`Falha ao reagendar: ${e?.message ?? String(e)}`);
    } finally {
      setMovingId(null);
    }
  };


  const handleSave = async (sendToClient = false) => {
    if (!editing && !creating) return;
    if (!title.trim()) {
      toast.error("Informe um título");
      return;
    }
    const start = new Date(when);
    if (Number.isNaN(start.getTime())) {
      toast.error("Data/hora inválida");
      return;
    }
    if (sendToClient && !contactPhone.replace(/\D/g, "")) {
      toast.error("Selecione um contato com telefone para enviar pelo WhatsApp");
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch(
        editing ? "/api/public/calendar/update-event" : "/api/public/calendar/create-event",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(editing ? { eventId: editing.id, replaceReminders: true } : {}),
            title: title.trim(),
            startISO: start.toISOString(),
            durationMinutes: Number(duration),
            description: description.trim() || undefined,
            location: location.trim() || undefined,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
            reminderMinutes: Number(reminderMinutes),
            contactName: contactName.trim() || undefined,
            contactPhone: contactPhone.replace(/\D/g, "") || undefined,
            ownerPhone: ownerPhone.replace(/\D/g, "") || undefined,
            notifyNow: sendToClient,
          }),
        },
      );
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      toast.success(
        editing
          ? json?.remindersUpdated
            ? `Compromisso atualizado — ${json.remindersUpdated} lembrete(s) reajustado(s)`
            : "Compromisso atualizado"
          : json?.remindersCreated
            ? `Compromisso criado — ${json.remindersCreated} lembrete(s) agendado(s)`
            : "Compromisso criado",
      );
      if (sendToClient) {
        if (json?.notified) toast.success("Cliente avisada no WhatsApp");
        else if (json?.notifyError) toast.error(`Não avisei a cliente: ${json.notifyError}`);
      }
      setEditing(null);
      setCreating(false);

      await load();
    } catch (e: any) {
      toast.error(`Falha ao salvar: ${e?.message ?? String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: { id: string; title: string }) => {
    if (deletingId) return;
    setDeletingId(e.id);
    try {
      const res = await authFetch("/api/public/calendar/delete-event", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: e.id }),
      });
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      toast.success("Compromisso excluído");
      setEvents((prev) => prev.filter((x) => x.id !== e.id));
      setClosures((prev) => prev.filter((x) => x.eventId !== e.id));
      setEditing((prev) => prev?.id === e.id ? null : prev);
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(`Falha ao excluir: ${err?.message ?? String(err)}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirm = async (e: CalEvent) => {
    setConfirmingId(e.id);
    try {
      const res = await authFetch("/api/public/calendar/confirm-booking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: e.id }),
      });
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      toast.success(
        json?.remindersActivated
          ? `Compromisso confirmado — ${json.remindersActivated} lembrete(s) ativado(s)`
          : "Compromisso confirmado",
      );
      await load();
    } catch (err: any) {
      toast.error(`Falha ao confirmar: ${err?.message ?? String(err)}`);
    } finally {
      setConfirmingId(null);
    }
  };

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      const start = new Date(Date.now() + 3 * 60 * 60 * 1000);
      start.setMinutes(0, 0, 0);
      const res = await authFetch("/api/public/calendar/auto-book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: DEFAULT_OWNER_PHONE,
          name: "Cliente Teste",
          title: "Teste de agendamento do Robô",
          startISO: start.toISOString(),
          durationMinutes: 60,
          location: "Rua Bento Gonçalves, 1000 - Caxias do Sul, RS",
          reminderMinutes: 60,
          ownerPhone: DEFAULT_OWNER_PHONE,
        }),
      });
      const json = await res.json().catch(() => ({}) as any);
      if (!res.ok || json?.ok === false) throw new Error(json?.error ?? res.statusText);
      toast.success(
        json?.ownerNotified
          ? "Simulação criada — confira o WhatsApp e a lista abaixo"
          : "Simulação criada (aviso no WhatsApp não saiu — veja a conexão)",
      );
      await load();
    } catch (err: any) {
      toast.error(`Falha na simulação: ${err?.message ?? String(err)}`);
    } finally {
      setSimulating(false);
    }
  };

  const grouped = useMemo(() => {
    const now = Date.now();
    const upcoming = events.filter((e) => e.start && new Date(e.start).getTime() >= now);
    const past = events
      .filter((e) => e.start && new Date(e.start).getTime() < now)
      .reverse();
    return { upcoming, past };
  }, [events]);

  const renderRow = (e: CalEvent) => (
    <div
      key={e.id}
      className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {e.pending && (
            <span className="shrink-0 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              A confirmar
            </span>
          )}
          <span className="truncate font-medium">{e.title}</span>
        </div>
        <div className="text-sm text-muted-foreground">
          {e.start
            ? new Date(e.start).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: e.allDay ? undefined : "short",
              })
            : "—"}
        </div>
        {e.location && (
          <div className="flex items-center gap-1 truncate text-sm text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            {e.location}
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {e.htmlLink && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => { if (e.htmlLink) window.open(e.htmlLink, "_blank", "noopener,noreferrer"); }}
          >
            <ExternalLink className="size-4" />
          </Button>
        )}
        {e.pending && (
          <Button size="sm" disabled={confirmingId === e.id} onClick={() => handleConfirm(e)}>
            {confirmingId === e.id ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Confirmar
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => openEdit(e)}>
          <Pencil className="size-4" />
          Editar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="text-destructive"
          aria-label={`Excluir compromisso: ${e.title}`}
          title="Excluir compromisso"
          disabled={Boolean(deletingId)}
          onClick={() => setDeleteTarget(e)}
        >
          {deletingId === e.id ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Trash2 className="size-4" />
          )}
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4 p-0 sm:p-4">
      <div className="space-y-3 sm:flex sm:items-center sm:justify-between sm:space-y-0">
        <h1 className="flex min-w-0 items-center gap-2 text-xl font-semibold">
          <CalendarDays className="size-5" />
          Agenda
        </h1>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="col-span-2 grid grid-cols-3 overflow-hidden rounded-md border border-border sm:flex">
            {(["semana", "lista", "pendentes"] as const).map((v) => (
              <Button
                key={v}
                size="sm"
                variant={view === v ? "default" : "ghost"}
                onClick={() => setView(v)}
                className="min-w-0 text-xs capitalize"
              >
                {v === "pendentes" ? `Pendentes (${pendingClosures.length})` : v}
              </Button>
            ))}
          </div>
          <Button className="min-w-0" variant="outline" size="sm" onClick={() => void load()} disabled={loading || refreshing}>
            {loading || refreshing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <RefreshCw className="size-4" />
            )}
            Atualizar
          </Button>
          <Button
            className="min-w-0"
            variant="outline"
            size="sm"
            onClick={() => void handleSimulate()}
            disabled={simulating}
          >
            {simulating ? <Loader2 className="size-4 animate-spin" /> : <Bot className="size-4" />}
            Testar robô
          </Button>
          <Button className="col-span-2 sm:col-span-1" size="sm" onClick={() => openCreate()}>
            <Plus className="size-4" />
            Novo compromisso
          </Button>
        </div>

      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-3">
        <Label htmlFor="agenda-digest">Resumo no meu WhatsApp · 18h (Brasília)</Label>
        <Switch id="agenda-digest" checked={digestEnabled} disabled={Boolean(closureError) || closureBusy === "config"} onCheckedChange={enabled => void configureDigest(enabled)} />
      </div>
      {closureError && <p className="text-sm text-destructive">{closureError}</p>}
      {bookingNotices.length > 0 && (
        <section role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
          <h2 className="text-sm font-semibold text-destructive">Avisos de pré-agendamento do Robô com problema</h2>
          {bookingNotices.map((n) => (
            <div key={n.id} className="flex flex-col gap-2 border-t border-destructive/20 pt-2 text-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 break-words">
                <p className="font-medium">{n.kind === "booking_failed" ? "Compromisso NÃO foi criado" : "Compromisso criado, mas o aviso não chegou no seu WhatsApp"} · {n.title ?? ""}{n.start ? ` · ${new Date(n.start).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })}` : ""}</p>
                <p className="text-muted-foreground">Erro: {n.error ?? "desconhecido"}</p>
                <p className="text-muted-foreground">{n.kind === "booking_failed" ? "Crie o compromisso manualmente com o botão Novo e confirme com o cliente." : "O compromisso está na agenda com “(a confirmar)”. Você pode reenviar o aviso."}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button size="sm" variant="outline" disabled={noticeBusy === n.id} onClick={() => void handleNotice(n.id, "resend")}>Reenviar aviso</Button>
                <Button size="sm" variant="ghost" disabled={noticeBusy === n.id} onClick={() => void handleNotice(n.id, "dismiss")}>Resolvido</Button>
              </div>
            </div>
          ))}
        </section>
      )}
      {lastDigest?.state === "unresolved" && <p className="text-sm text-destructive">O último resumo não teve envio confirmado. Não será reenviado automaticamente; seus compromissos continuam pendentes.</p>}
      {loading ? (
        <Card className="p-6 text-sm text-muted-foreground">Carregando compromissos…</Card>
      ) : view === "pendentes" ? (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Pendentes de fechamento</h2>
          {!pendingClosures.length && !closureError && <p className="text-sm text-muted-foreground">Nenhum compromisso pendente de fechamento.</p>}
          {pendingClosures.map(e => (
            <div key={e.eventId} className="flex flex-col gap-3 border-b border-border py-3">
              <div className="min-w-0"><p className="break-words font-medium">{e.title}</p>
                <p className="text-sm text-muted-foreground">{closureDate(e.start, e.allDay)} · {e.code.toUpperCase()}{e.status === "reschedule" ? " · Remarcação pendente" : ""}</p></div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={closureBusy === e.eventId} onClick={() => void changeClosure(e.eventId, "completed")}><CheckCircle2 className="size-4" />Concluir</Button>
                <Button size="sm" variant="outline" disabled={closureBusy === e.eventId} onClick={() => {
                  const full = events.find(x => x.id === e.eventId);
                  void changeClosure(e.eventId, "reschedule");
                  if (full) openEdit(full);
                }}><Pencil className="size-4" />Reagendar</Button>
                <Button size="sm" variant="outline" disabled={closureBusy === e.eventId} onClick={() => void changeClosure(e.eventId, "no_show")}>Não compareceu</Button>
                <Button size="sm" variant="ghost" className="text-destructive" aria-label={`Excluir compromisso: ${e.title}`} title="Excluir compromisso" disabled={Boolean(deletingId) || closureBusy === e.eventId} onClick={() => setDeleteTarget({ id: e.eventId, title: e.title })}><Trash2 className="size-4" /></Button>
              </div>
            </div>
          ))}
        </section>
      ) : view === "semana" ? (
        <AgendaWeekView
          events={events}
          movingId={movingId}
          onCreateAt={(d) => openCreate(d)}
          onOpen={(ev) => {
            const full = events.find((x) => x.id === ev.id);
            if (full) openEdit(full);
          }}
          onMove={(ev, d) => {
            const full = events.find((x) => x.id === ev.id);
            if (full) void handleMove(full, d);
          }}
        />
      ) : (
        <>
          <Card className="space-y-2 p-4">
            <div className="text-sm font-medium text-muted-foreground">Próximos</div>
            {grouped.upcoming.length === 0 ? (
              <div className="text-sm text-muted-foreground">Nenhum compromisso futuro.</div>
            ) : (
              grouped.upcoming.map(renderRow)
            )}
          </Card>

          {grouped.past.length > 0 && (
            <Card className="space-y-2 p-4">
              <div className="text-sm font-medium text-muted-foreground">Últimos 90 dias</div>
              {grouped.past.map(renderRow)}
            </Card>
          )}
        </>
      )}


      <Dialog
        open={Boolean(editing) || creating}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setCreating(false);
          }
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] overflow-y-auto p-4 sm:max-w-md sm:p-6">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar compromisso" : "Novo compromisso"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "As alterações vão para o Google Agenda e reajustam os lembretes pendentes."
                : "Cria o evento no Google Agenda e agenda os lembretes no WhatsApp."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ed-title">Título</Label>
              <Input
                id="ed-title"
                value={title}
                maxLength={200}
                onChange={(ev) => setTitle(ev.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ed-when">Data e hora</Label>
                <Input
                  id="ed-when"
                  type="datetime-local"
                  value={when}
                  onChange={(ev) => setWhen(ev.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ed-duration">Duração</Label>
                <Select value={duration} onValueChange={setDuration}>
                  <SelectTrigger id="ed-duration">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 minutos</SelectItem>
                    <SelectItem value="30">30 minutos</SelectItem>
                    <SelectItem value="60">1 hora</SelectItem>
                    <SelectItem value="90">1h30</SelectItem>
                    <SelectItem value="120">2 horas</SelectItem>
                    <SelectItem value="240">4 horas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ed-location" className="flex items-center gap-1.5">
                <MapPin className="size-3.5" />
                Local
              </Label>
              <Input
                id="ed-location"
                value={location}
                maxLength={300}
                onChange={(ev) => setLocation(ev.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ed-contact" className="flex items-center gap-1.5">
                <UserPlus className="size-3.5" />
                Contato do cliente
              </Label>
              <Input
                id="ed-contact"
                placeholder="Pesquisar por nome ou telefone…"
                value={contactQuery}
                onChange={(ev) => {
                  setContactQuery(ev.target.value);
                  const digits = ev.target.value.replace(/\D/g, "");
                  if (digits.length >= 10) {
                    setContactPhone(digits);
                    setContactName(ev.target.value.replace(/[\d\s+()-]/g, "").trim());
                  }
                }}
              />
              {contactMatches.length > 0 && (
                <div className="max-h-40 overflow-auto rounded-md border border-border">
                  {contactMatches.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                      onClick={() => {
                        setContactPhone(c.phone ?? "");
                        setContactName(c.name ?? "");
                        setContactQuery(c.name ?? c.phone ?? "");
                      }}
                    >
                      <span className="truncate">{c.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
              {contactPhone && (
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0 break-words">
                    Notificações para: {contactName || "cliente"} ({contactPhone})
                  </span>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setContactPhone("");
                      setContactName("");
                      setContactQuery("");
                    }}
                  >
                    remover
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ed-remind">Lembrete antes</Label>
                <Select value={reminderMinutes} onValueChange={setReminderMinutes}>
                  <SelectTrigger id="ed-remind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="15">15 minutos</SelectItem>
                    <SelectItem value="30">30 minutos</SelectItem>
                    <SelectItem value="60">1 hora</SelectItem>
                    <SelectItem value="120">2 horas</SelectItem>
                    <SelectItem value="180">3 horas</SelectItem>
                    <SelectItem value="1440">1 dia (padrão)</SelectItem>
                    <SelectItem value="2880">2 dias</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ed-owner">Meu WhatsApp</Label>
                <Input
                  id="ed-owner"
                  inputMode="numeric"
                  value={ownerPhone}
                  onChange={(ev) => setOwnerPhone(ev.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ed-desc">Descrição</Label>
              <Textarea
                id="ed-desc"
                rows={4}
                maxLength={4000}
                value={description}
                onChange={(ev) => setDescription(ev.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="sticky bottom-0 -mx-4 gap-2 border-t border-border bg-background px-4 pb-[max(0rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:flex-wrap sm:gap-2 sm:px-0 sm:pb-0">
            {editing && <Button variant="ghost" className="text-destructive sm:mr-auto" aria-label="Excluir compromisso" title="Excluir compromisso" disabled={saving || Boolean(deletingId)} onClick={() => { if (editing) setDeleteTarget(editing); }}><Trash2 className="size-4" /><span className="sm:sr-only">Excluir</span></Button>}
            {editing && editing.end && new Date(editing.end).getTime() <= Date.now() && <Button variant="outline" disabled={Boolean(closureBusy)} onClick={() => { if (editing) void changeClosure(editing.id, "completed"); }}><CheckCircle2 className="size-4" />Concluir</Button>}
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(null);
                setCreating(false);
              }}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button variant="outline" onClick={() => void handleSave(false)} disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" />}
              {editing ? "Salvar" : "Agendar"}
            </Button>
            <Button onClick={() => void handleSave(true)} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Enviar ao cliente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!open && !deletingId) setDeleteTarget(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir compromisso?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              O compromisso “{deleteTarget?.title}” será removido do Google Agenda e seus lembretes pendentes serão cancelados. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <Button variant="outline" disabled={Boolean(deletingId)} onClick={() => setDeleteTarget(null)}>Voltar</Button>
            <Button variant="destructive" disabled={Boolean(deletingId)} onClick={() => { if (deleteTarget) void handleDelete(deleteTarget); }}>
              {deletingId ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {deletingId ? "Excluindo…" : "Excluir compromisso"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
