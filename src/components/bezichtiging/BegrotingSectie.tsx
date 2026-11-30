import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Settings2, Trash2, Wand2 } from "lucide-react";
import type { Bezichtiging } from "@/integrations/supabase/types";
import {
  EENHEID_LABEL,
  begrotingTotalen,
  begrotingVoorstel,
  lijstKostenposten,
  regelTotaal,
  type Begroting,
  type ChecklistData,
} from "@/lib/checklist";
import { eur } from "@/lib/bezichtigingen";
import { Sectie } from "./Velden";

const invoer = "w-full bg-card rounded px-2 py-1.5 text-sm border border-border tabular";

export function BegrotingSectie({
  b,
  opslaan,
}: {
  b: Bezichtiging;
  opslaan: (begroting: Begroting, totaal: number) => Promise<void>;
}) {
  const posten = useQuery({ queryKey: ["kostenposten"], queryFn: lijstKostenposten });
  const [begroting, setBegroting] = useState<Begroting | null>((b.begroting as unknown as Begroting) ?? null);
  const [gewijzigd, setGewijzigd] = useState(false);
  const [bezig, setBezig] = useState(false);
  const [toevoegen, setToevoegen] = useState("");

  useEffect(() => {
    if (!gewijzigd) setBegroting((b.begroting as unknown as Begroting) ?? null);
  }, [b.begroting]);

  const wijzig = (f: (x: Begroting) => Begroting) => {
    setBegroting((x) => (x ? f(x) : x));
    setGewijzigd(true);
  };

  const maakVoorstel = () => {
    if (!posten.data) return;
    if (begroting?.regels.length && !confirm("De huidige begroting vervangen door een nieuw voorstel uit de checklist?")) return;
    setBegroting(begrotingVoorstel(b, (b.checklist as ChecklistData) ?? {}, posten.data));
    setGewijzigd(true);
  };

  const bewaar = async () => {
    if (!begroting) return;
    setBezig(true);
    try {
      await opslaan(begroting, begrotingTotalen(begroting).totaal);
      setGewijzigd(false);
    } finally {
      setBezig(false);
    }
  };

  const voegRegelToe = (sleutel: string) => {
    const p = posten.data?.find((x) => x.sleutel === sleutel);
    const leeg = { id: crypto.randomUUID(), naam: "Eigen post", eenheid: "post", hoeveelheid: 1, prijs: 0, bron: "handmatig" };
    const regel = p
      ? { ...leeg, sleutel: p.sleutel, naam: p.naam, eenheid: p.eenheid, prijs: Number(p.prijs), hoeveelheid: p.eenheid === "m2" ? Math.round(b.woonoppervlakte_m2 ?? 1) : 1 }
      : leeg;
    if (!begroting) setBegroting({ regels: [regel], onvoorzien_pct: 10 });
    else wijzig((x) => ({ ...x, regels: [...x.regels, regel] }));
    setGewijzigd(true);
    setToevoegen("");
  };

  const prijzenLink = (
    <Link to="/prijzen" className="inline-flex items-center gap-1 text-xs font-semibold text-navy hover:underline">
      <Settings2 className="size-3.5" /> Onze prijzen
    </Link>
  );

  if (!begroting) {
    return (
      <Sectie titel="Renovatiebegroting" rechts={prijzenLink}>
        <p className="text-sm text-muted-foreground">
          Vul de checklist in en maak daarna een begroting met jullie eigen prijzen. Slechte punten komen volledig in de
          begroting, matige punten voor de helft.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={maakVoorstel}
            disabled={!posten.data}
            className="inline-flex items-center gap-2 bg-navy text-primary-foreground rounded-md px-4 py-2.5 text-sm font-bold disabled:opacity-50"
          >
            <Wand2 className="size-4" /> Begroting maken uit checklist
          </button>
          <button onClick={() => voegRegelToe("")} className="rounded-md px-4 py-2.5 text-sm font-semibold border border-border bg-card">
            Leeg beginnen
          </button>
        </div>
      </Sectie>
    );
  }

  const t = begrotingTotalen(begroting);
  const m2 = b.woonoppervlakte_m2;

  return (
    <Sectie titel="Renovatiebegroting" rechts={prijzenLink}>
      <div className="space-y-2">
        {begroting.regels.length === 0 && (
          <p className="text-sm text-muted-foreground">Geen posten. Alles is goed, of voeg zelf posten toe.</p>
        )}
        {begroting.regels.map((r) => (
          <div key={r.id} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_90px_110px_100px_auto] gap-2 items-center border-b border-border/60 pb-2">
            <div className="min-w-0">
              <input
                value={r.naam}
                onChange={(e) => wijzig((x) => ({ ...x, regels: x.regels.map((y) => (y.id === r.id ? { ...y, naam: e.target.value } : y)) }))}
                className={`${invoer} font-medium`}
              />
              {r.bron && r.bron !== "handmatig" && <div className="text-[11px] text-muted-foreground mt-0.5">uit checklist: {r.bron}</div>}
            </div>
            <button
              onClick={() => wijzig((x) => ({ ...x, regels: x.regels.filter((y) => y.id !== r.id) }))}
              className="sm:order-last p-1.5 text-muted-foreground hover:text-destructive"
              aria-label="Verwijderen"
            >
              <Trash2 className="size-4" />
            </button>
            <div className="col-span-2 sm:col-span-1 grid grid-cols-3 sm:contents gap-2">
              <label className="relative">
                <input
                  type="number"
                  inputMode="decimal"
                  value={r.hoeveelheid}
                  onChange={(e) => wijzig((x) => ({ ...x, regels: x.regels.map((y) => (y.id === r.id ? { ...y, hoeveelheid: Number(e.target.value) } : y)) }))}
                  className={`${invoer} pr-9`}
                />
                <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">{EENHEID_LABEL[r.eenheid] ?? r.eenheid}</span>
              </label>
              <label className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">€</span>
                <input
                  type="number"
                  inputMode="decimal"
                  value={r.prijs}
                  onChange={(e) => wijzig((x) => ({ ...x, regels: x.regels.map((y) => (y.id === r.id ? { ...y, prijs: Number(e.target.value) } : y)) }))}
                  className={`${invoer} pl-5`}
                />
              </label>
              <div className="text-right text-sm font-semibold tabular self-center">{eur(regelTotaal(r))}</div>
            </div>
          </div>
        ))}

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <select value={toevoegen} onChange={(e) => e.target.value && voegRegelToe(e.target.value === "_eigen" ? "" : e.target.value)} className="flex-1 bg-card rounded-md px-3 py-2 text-sm border border-border">
            <option value="">+ Post toevoegen…</option>
            {posten.data?.map((p) => (
              <option key={p.sleutel} value={p.sleutel}>
                {p.naam} ({eur(Number(p.prijs))} per {EENHEID_LABEL[p.eenheid]})
              </option>
            ))}
            <option value="_eigen">Eigen post…</option>
          </select>
          <button onClick={maakVoorstel} className="inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold border border-border bg-card">
            <Wand2 className="size-4" /> Opnieuw uit checklist
          </button>
        </div>
      </div>

      <dl className="mt-4 space-y-1 text-sm tabular">
        <div className="flex justify-between"><dt className="text-muted-foreground">Subtotaal</dt><dd>{eur(t.subtotaal)}</dd></div>
        <div className="flex justify-between items-center">
          <dt className="text-muted-foreground inline-flex items-center gap-1.5">
            Onvoorzien
            <input
              type="number"
              value={begroting.onvoorzien_pct}
              onChange={(e) => wijzig((x) => ({ ...x, onvoorzien_pct: Number(e.target.value) }))}
              className="w-14 bg-card rounded px-1.5 py-0.5 text-sm border border-border"
            />
            %
          </dt>
          <dd>{eur(t.onvoorzien)}</dd>
        </div>
        <div className="flex justify-between text-base font-bold text-navy border-t border-border pt-1.5">
          <dt>Totaal (excl. btw)</dt>
          <dd>{eur(t.totaal)}</dd>
        </div>
        {m2 ? <div className="flex justify-between text-xs text-muted-foreground"><dt>Per m² woonoppervlakte</dt><dd>{eur(Math.round(t.totaal / m2))}</dd></div> : null}
      </dl>

      {gewijzigd && (
        <button
          onClick={bewaar}
          disabled={bezig}
          className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-navy text-primary-foreground rounded-md py-3 text-sm font-bold disabled:opacity-50"
        >
          {bezig ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Begroting opslaan (wordt de renovatieschatting)
        </button>
      )}
    </Sectie>
  );
}
