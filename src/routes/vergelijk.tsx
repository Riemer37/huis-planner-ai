import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { z } from "zod";
import { AppShell, PageHeader } from "@/components/AppShell";
import { EnergieLabel, StatusBadge } from "@/components/bezichtiging/Badges";
import { haalBezichtiging, omslagFotos, eur, getal, datumKort, prijsPerM2 } from "@/lib/bezichtigingen";
import { checklistVoortgang, type ChecklistData } from "@/lib/checklist";
import type { Bezichtiging } from "@/integrations/supabase/types";
import type { BuurtData } from "@/lib/buurt.functions";
import type { PropertyAnalysis } from "@/lib/types";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/vergelijk")({
  validateSearch: z.object({ ids: z.string().default("") }),
  component: () => (
    <AppShell>
      <Vergelijk />
    </AppShell>
  ),
  head: () => ({ meta: [{ title: "VastgoedAI · Vergelijken" }] }),
});

type Rij = {
  label: string;
  waarde: (b: Bezichtiging) => number | null | undefined;
  toon?: (v: number) => string;
  /** "laag" = laagste is het best (groen), "hoog" = hoogste is het best */
  best?: "laag" | "hoog";
};

const ai = (b: Bezichtiging) => (b.analyse_data as unknown as PropertyAnalysis | null)?.ai;
const buurt = (b: Bezichtiging) => b.buurt_data as unknown as BuurtData | null;
// Alleen een totaal als de renovatiekosten bekend zijn, anders is de vergelijking scheef
const totaal = (b: Bezichtiging) => (b.vraagprijs && b.renovatie_schatting != null ? b.vraagprijs + b.renovatie_schatting : null);

const RIJEN: { groep: string; rijen: Rij[] }[] = [
  {
    groep: "Prijs",
    rijen: [
      { label: "Vraagprijs", waarde: (b) => b.vraagprijs, toon: eur, best: "laag" },
      { label: "Prijs per m²", waarde: (b) => prijsPerM2(b), toon: eur, best: "laag" },
      { label: "WOZ-waarde", waarde: (b) => b.woz_waarde, toon: eur },
      { label: "Vraagprijs t.o.v. WOZ", waarde: (b) => (b.vraagprijs && b.woz_waarde ? Math.round((b.vraagprijs / b.woz_waarde - 1) * 100) : null), toon: (v) => `${v > 0 ? "+" : ""}${v}%`, best: "laag" },
    ],
  },
  {
    groep: "Pand",
    rijen: [
      { label: "Woonoppervlakte", waarde: (b) => b.woonoppervlakte_m2, toon: (v) => getal(v, " m²"), best: "hoog" },
      { label: "Perceel", waarde: (b) => b.perceel_m2, toon: (v) => getal(v, " m²"), best: "hoog" },
      { label: "Bouwjaar", waarde: (b) => b.bouwjaar, toon: String, best: "hoog" },
      { label: "Kamers", waarde: (b) => b.kamers, toon: (v) => getal(v), best: "hoog" },
    ],
  },
  {
    groep: "Staat en kosten",
    rijen: [
      { label: "Slechte punten (checklist)", waarde: (b) => { const v = checklistVoortgang((b.checklist as ChecklistData) ?? {}); return v.ingevuld ? v.slecht : null; }, toon: String, best: "laag" },
      { label: "Renovatie", waarde: (b) => b.renovatie_schatting, toon: eur, best: "laag" },
      { label: "Totale investering", waarde: totaal, toon: eur, best: "laag" },
      { label: "Totaal per m²", waarde: (b) => { const t = totaal(b); return t && b.woonoppervlakte_m2 ? Math.round(t / b.woonoppervlakte_m2) : null; }, toon: eur, best: "laag" },
      { label: "Ons bod-idee", waarde: (b) => b.bod_idee, toon: eur },
    ],
  },
  {
    groep: "Markt",
    rijen: [
      { label: "Marktwaarde (AI)", waarde: (b) => ai(b)?.marktwaarde_ai, toon: eur, best: "hoog" },
      { label: "Marge marktwaarde − totaal", waarde: (b) => { const m = ai(b)?.marktwaarde_ai; const t = totaal(b); return m && t ? m - t : null; }, toon: eur, best: "hoog" },
      { label: "Huurwaarde p/m (AI)", waarde: (b) => ai(b)?.huurwaarde_ai, toon: eur, best: "hoog" },
      { label: "Bruto rendement", waarde: (b) => { const h = ai(b)?.huurwaarde_ai; const t = totaal(b); return h && t ? Math.round(((h * 12) / t) * 1000) / 10 : null; }, toon: (v) => `${String(v).replace(".", ",")}%`, best: "hoog" },
      { label: "Verkocht in buurt, per m²", waarde: (b) => { const p = (buurt(b)?.verkopen ?? []).map((v) => v.prijs_per_m2).filter((n): n is number => !!n); return p.length ? Math.round(p.reduce((a, c) => a + c, 0) / p.length) : null; }, toon: eur },
      { label: "AI-score", waarde: (b) => ai(b)?.score, toon: (v) => `${v}/10`, best: "hoog" },
      { label: "Onze indruk", waarde: (b) => b.indruk, toon: (v) => "★".repeat(v), best: "hoog" },
    ],
  },
];

function Vergelijk() {
  const { ids } = Route.useSearch();
  const { isTeamlid } = useAuth();
  const lijst = ids.split(",").filter(Boolean).slice(0, 4);
  const q = useQuery({
    queryKey: ["vergelijk", lijst.join(",")],
    queryFn: () => Promise.all(lijst.map(haalBezichtiging)),
    enabled: isTeamlid === true && lijst.length > 0,
  });
  const fotos = useQuery({ queryKey: ["omslagfotos", lijst.join(",")], queryFn: () => omslagFotos(lijst), enabled: lijst.length > 0 });

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="size-4" /> Overzicht
      </Link>
      <PageHeader titel="Vergelijken" sub="Groen = gunstigste waarde in de rij" />
      {!q.data ? (
        <div className="py-20 flex justify-center text-muted-foreground"><Loader2 className="size-5 animate-spin" /></div>
      ) : (
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-sm tabular border-separate border-spacing-0" style={{ minWidth: 180 + q.data.length * 170 }}>
            <thead>
              <tr>
                <th className="sticky left-0 bg-background w-44" />
                {q.data.map((b) => (
                  <th key={b.id} className="text-left align-top p-2 font-normal w-[170px]">
                    <Link to="/bezichtiging/$id" params={{ id: b.id }} className="block">
                      <div className="aspect-[4/3] bg-muted rounded overflow-hidden mb-2">
                        {fotos.data?.[b.id] && <img src={fotos.data[b.id]} alt="" className="w-full h-full object-cover" />}
                      </div>
                      <div className="font-semibold text-foreground leading-tight">{b.adres.split(",")[0]}</div>
                      <div className="text-xs text-muted-foreground">{b.woonplaats} · {datumKort(b.datum)}</div>
                      <div className="flex gap-1 mt-1.5">
                        <StatusBadge status={b.status} />
                        {b.energielabel && <EnergieLabel label={b.energielabel} />}
                      </div>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {RIJEN.map((g) => (
                <Fragment key={g.groep}>
                  <tr>
                    <td colSpan={q.data.length + 1} className="pt-5 pb-1.5 label-eyebrow sticky left-0 bg-background">{g.groep}</td>
                  </tr>
                  {g.rijen.map((r) => {
                    const waarden = q.data.map((b) => r.waarde(b) ?? null);
                    const geldig = waarden.filter((v): v is number => v != null);
                    const beste =
                      r.best && geldig.length > 1 && new Set(geldig).size > 1
                        ? r.best === "laag" ? Math.min(...geldig) : Math.max(...geldig)
                        : null;
                    return (
                      <tr key={r.label}>
                        <td className="sticky left-0 bg-background py-2 pr-3 text-muted-foreground border-b border-border/60">{r.label}</td>
                        {waarden.map((v, i) => (
                          <td key={i} className={`p-2 border-b border-border/60 font-semibold ${v != null && v === beste ? "text-positive bg-[var(--source-ep-bg)]" : ""}`}>
                            {v == null ? <span className="text-muted-foreground font-normal">—</span> : r.toon ? r.toon(v) : v}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
