import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Loader2, MessageSquare } from "lucide-react";
import type { Bezichtiging } from "@/integrations/supabase/types";
import { CHECKLIST, GROEPEN, checklistVoortgang, type ChecklistData, type Score } from "@/lib/checklist";
import { Sectie } from "./Velden";

const SCORES: { id: Score; label: string; kleur: string }[] = [
  { id: "goed", label: "Goed", kleur: "bg-[var(--source-ep)] text-white border-transparent" },
  { id: "matig", label: "Matig", kleur: "bg-[var(--gold)] text-white border-transparent" },
  { id: "slecht", label: "Slecht", kleur: "bg-destructive text-white border-transparent" },
];

/** Bouwkundige checklist; wijzigingen worden automatisch opgeslagen. */
export function ChecklistSectie({ b, opslaan }: { b: Bezichtiging; opslaan: (c: ChecklistData) => Promise<void> }) {
  const [data, setData] = useState<ChecklistData>((b.checklist as ChecklistData) ?? {});
  const [status, setStatus] = useState<"" | "bezig" | "opgeslagen" | "fout">("");
  const [notitieOpen, setNotitieOpen] = useState<Record<string, boolean>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const eersteRender = useRef(true);

  useEffect(() => {
    if (eersteRender.current) {
      eersteRender.current = false;
      return;
    }
    clearTimeout(timer.current);
    setStatus("bezig");
    timer.current = setTimeout(async () => {
      try {
        await opslaan(data);
        setStatus("opgeslagen");
      } catch {
        setStatus("fout");
      }
    }, 700);
    return () => clearTimeout(timer.current);
  }, [data]);

  const zet = (id: string, patch: Partial<ChecklistData[string]>) =>
    setData((d) => ({ ...d, [id]: { ...d[id], ...patch } }));

  const v = checklistVoortgang(data);
  const oudBouwjaar = (b.bouwjaar ?? 9999) < 1994;

  return (
    <Sectie
      titel="Bouwkundige checklist"
      rechts={
        <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
          {status === "bezig" && <Loader2 className="size-3 animate-spin" />}
          {status === "opgeslagen" && <Check className="size-3 text-positive" />}
          {status === "fout" ? <span className="text-destructive">Opslaan mislukt</span> : `${v.ingevuld}/${v.totaal} ingevuld`}
        </span>
      }
    >
      {oudBouwjaar && (
        <div className="mb-3 flex gap-2 rounded-md bg-[var(--source-manual-bg)] p-2.5 text-xs">
          <AlertTriangle className="size-4 shrink-0 text-[var(--source-manual)]" />
          <span>
            Bouwjaar {b.bouwjaar}: gebouwd vóór 1994, dus er kan asbest aanwezig zijn. Een asbestinventarisatie is
            verplicht vóór verbouw of sloop.
          </span>
        </div>
      )}
      <div className="space-y-5">
        {GROEPEN.map((g) => (
          <div key={g}>
            <div className="label-eyebrow mb-1.5">{g}</div>
            <div className="divide-y divide-border/70 border-y border-border/70">
              {CHECKLIST.filter((i) => i.groep === g).map((item) => {
                const a = data[item.id] ?? {};
                const toonNotitie = notitieOpen[item.id] || !!a.notitie;
                return (
                  <div key={item.id} className="py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium">{item.label}</div>
                        {item.hint && <div className="text-xs text-muted-foreground truncate">{item.hint}</div>}
                      </div>
                      <button
                        onClick={() => setNotitieOpen((o) => ({ ...o, [item.id]: !toonNotitie }))}
                        className={`p-1.5 rounded ${a.notitie ? "text-navy" : "text-muted-foreground"} hover:bg-muted`}
                        aria-label="Notitie"
                      >
                        <MessageSquare className="size-4" />
                      </button>
                      <div className="flex rounded-md overflow-hidden border border-border shrink-0">
                        {SCORES.map((s) => (
                          <button
                            key={s.id}
                            onClick={() => zet(item.id, { score: a.score === s.id ? null : s.id })}
                            className={`px-2.5 py-1.5 text-xs font-semibold border-l first:border-l-0 border-border ${
                              a.score === s.id ? s.kleur : "bg-card text-muted-foreground"
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {toonNotitie && (
                      <input
                        value={a.notitie ?? ""}
                        onChange={(e) => zet(item.id, { notitie: e.target.value || null })}
                        placeholder="Wat zag je?"
                        className="mt-2 w-full bg-card rounded-md px-3 py-2 text-sm border border-border"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Tip: maak bij een slecht punt een foto en geef die bij Foto's de juiste ruimte (bijv. Dak of Gebreken).
      </p>
    </Sectie>
  );
}
