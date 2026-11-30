import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowLeft, Check, Loader2, Plus, Trash2 } from "lucide-react";
import { AppShell, PageHeader } from "@/components/AppShell";
import { EENHEID_LABEL, bewaarKostenpost, lijstKostenposten, verwijderKostenpost } from "@/lib/checklist";
import type { Kostenpost } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/prijzen")({
  component: () => (
    <AppShell>
      <Prijzen />
    </AppShell>
  ),
  head: () => ({ meta: [{ title: "VastgoedAI · Onze prijzen" }] }),
});

const BASIS_LABEL: Record<string, string> = {
  woonopp: "× woonoppervlakte",
  kamers: "× aantal kamers",
  vast: "vast aantal",
};

const invoer = "w-full bg-card rounded px-2 py-1.5 text-sm border border-border";

function Prijzen() {
  const qc = useQueryClient();
  const { isTeamlid } = useAuth();
  const q = useQuery({ queryKey: ["kostenposten"], queryFn: lijstKostenposten, enabled: isTeamlid === true });
  const [rijen, setRijen] = useState<Kostenpost[]>([]);
  const [gewijzigd, setGewijzigd] = useState<Set<string>>(new Set());
  const [bezig, setBezig] = useState(false);
  const [melding, setMelding] = useState<string | null>(null);

  useEffect(() => {
    if (q.data) setRijen(q.data);
  }, [q.data]);

  const zet = (sleutel: string, patch: Partial<Kostenpost>) => {
    setRijen((r) => r.map((x) => (x.sleutel === sleutel ? { ...x, ...patch } : x)));
    setGewijzigd((g) => new Set(g).add(sleutel));
    setMelding(null);
  };

  const nieuw = () => {
    const sleutel = `eigen_${Date.now().toString(36)}`;
    setRijen((r) => [
      ...r,
      { sleutel, naam: "Nieuwe post", eenheid: "post", prijs: 0, basis: "vast", factor: 1, volgorde: 999, updated_at: "" },
    ]);
    setGewijzigd((g) => new Set(g).add(sleutel));
  };

  const verwijder = async (sleutel: string) => {
    if (!confirm("Deze post verwijderen?")) return;
    if (q.data?.some((x) => x.sleutel === sleutel)) await verwijderKostenpost(sleutel);
    setRijen((r) => r.filter((x) => x.sleutel !== sleutel));
    qc.invalidateQueries({ queryKey: ["kostenposten"] });
  };

  const bewaar = async () => {
    setBezig(true);
    try {
      for (const r of rijen.filter((x) => gewijzigd.has(x.sleutel))) {
        const { updated_at: _u, ...rest } = r;
        await bewaarKostenpost({ ...rest, prijs: Number(rest.prijs), factor: Number(rest.factor) });
      }
      setGewijzigd(new Set());
      setMelding("Prijzen opgeslagen. Nieuwe begrotingen gebruiken deze prijzen.");
      qc.invalidateQueries({ queryKey: ["kostenposten"] });
    } catch (e) {
      setMelding(`Opslaan mislukt: ${(e as Error).message}`);
    } finally {
      setBezig(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 pt-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="size-4" /> Overzicht
      </Link>
      <PageHeader
        titel="Onze prijzen"
        sub="Deze prijzen worden gebruikt voor de renovatiebegroting bij elke bezichtiging. Bedragen excl. btw."
      />
      <div className="panel p-3 mb-3 text-xs bg-[var(--source-manual-bg)] border-transparent">
        De ingevulde bedragen zijn <strong>voorbeeldprijzen</strong>. Pas ze aan naar wat het jullie werkelijk kost.
        De hoeveelheid wordt per pand berekend: bijvoorbeeld een factor 0,6 × woonoppervlakte voor het dak.
      </div>

      {q.isLoading ? (
        <div className="py-10 flex justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="panel divide-y divide-border">
          {rijen.map((r) => (
            <div key={r.sleutel} className="p-3 grid gap-2 grid-cols-2 sm:grid-cols-[1fr_110px_90px_150px_70px_auto] items-center">
              <input value={r.naam} onChange={(e) => zet(r.sleutel, { naam: e.target.value })} className={`${invoer} col-span-2 sm:col-span-1 font-medium`} />
              <label className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">€</span>
                <input type="number" inputMode="decimal" value={r.prijs} onChange={(e) => zet(r.sleutel, { prijs: Number(e.target.value) })} className={`${invoer} pl-5 tabular`} />
              </label>
              <select value={r.eenheid} onChange={(e) => zet(r.sleutel, { eenheid: e.target.value })} className={invoer}>
                {Object.entries(EENHEID_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>per {v}</option>
                ))}
              </select>
              <select value={r.basis} onChange={(e) => zet(r.sleutel, { basis: e.target.value })} className={invoer}>
                {Object.entries(BASIS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <input type="number" step="0.1" value={r.factor} onChange={(e) => zet(r.sleutel, { factor: Number(e.target.value) })} className={`${invoer} tabular`} title="Factor" />
              <button onClick={() => verwijder(r.sleutel)} className="justify-self-end p-1.5 text-muted-foreground hover:text-destructive" aria-label="Verwijderen">
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-col sm:flex-row gap-2 sticky bottom-16 md:bottom-4">
        <button onClick={nieuw} className="inline-flex items-center justify-center gap-2 rounded-md px-4 py-3 text-sm font-semibold border border-border bg-card shadow-card">
          <Plus className="size-4" /> Post toevoegen
        </button>
        <button
          onClick={bewaar}
          disabled={bezig || gewijzigd.size === 0}
          className="sm:ml-auto inline-flex items-center justify-center gap-2 bg-navy text-primary-foreground rounded-md px-5 py-3 text-sm font-bold shadow-elevated disabled:opacity-50"
        >
          {bezig ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Prijzen opslaan
        </button>
      </div>
      {melding && <p className="mt-2 text-sm text-muted-foreground">{melding}</p>}
    </div>
  );
}
