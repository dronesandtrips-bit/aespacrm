import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, Eye } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { COMPANY, buildReceiptPdf, parseValor, valorPorExtenso } from "@/lib/receipt";
import { toast } from "sonner";

export function ReceiptDialog({ open, onOpenChange, contactName }: { open: boolean; onOpenChange: (o: boolean) => void; contactName: string }) {
  const [valor, setValor] = useState("");
  const [cliente, setCliente] = useState(contactName);
  const [documento, setDocumento] = useState("");
  const [referente, setReferente] = useState("");
  const [data, setData] = useState<Date>(new Date());
  const [dateOpen, setDateOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setCliente(contactName); }, [open, contactName]);
  const num = parseValor(valor);
  const extenso = useMemo(() => (num > 0 ? valorPorExtenso(num) : ""), [num]);

  async function gerar(mode: "view" | "download") {
    if (num <= 0 || !cliente.trim()) { toast.error("Preencha o valor e o nome do cliente."); return; }
    setBusy(true);
    try {
      const blob = await buildReceiptPdf({ valor: num, cliente: cliente.trim(), documento: documento.trim(), referente: referente.trim(), data });
      const url = URL.createObjectURL(blob);
      if (mode === "view") window.open(url, "_blank");
      else {
        const a = document.createElement("a");
        a.href = url; a.download = `Recibo-Aespa-${cliente.trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-")}.pdf`;
        document.body.appendChild(a); a.click(); a.remove();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch { toast.error("Não foi possível gerar o recibo."); } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Gerar recibo</DialogTitle>
          <DialogDescription>Emitido por {COMPANY.razao} · CNPJ {COMPANY.cnpj}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="rc-valor">Valor (R$)</Label>
            <Input id="rc-valor" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
            {extenso && <p className="text-xs text-muted-foreground">{extenso}</p>}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rc-cliente">Nome do cliente</Label>
            <Input id="rc-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rc-doc">CPF/CNPJ do cliente</Label>
            <Input id="rc-doc" placeholder="opcional" value={documento} onChange={(e) => setDocumento(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="rc-ref">Referente a</Label>
            <Input id="rc-ref" placeholder="ex.: instalação de câmeras" value={referente} onChange={(e) => setReferente(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>Data</Label>
            <Popover open={dateOpen} onOpenChange={setDateOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="justify-start font-normal">{format(data, "dd/MM/yyyy")}</Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" locale={ptBR} selected={data} onSelect={(d) => { if (d) { setData(d); setDateOpen(false); } }} />
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-2">
            <Button variant="outline" disabled={busy} onClick={() => gerar("view")}><Eye className="size-4 mr-1" />Visualizar</Button>
            <Button disabled={busy} onClick={() => gerar("download")}><Download className="size-4 mr-1" />Baixar PDF</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
