import { supabase } from "@/integrations/supabase/client";
import type { Bezichtiging, Kostenpost } from "@/integrations/supabase/types";

// ---------- Bouwkundige checklist ----------

export type Score = "goed" | "matig" | "slecht";

export interface ChecklistItem {
  id: string;
  groep: string;
  label: string;
  hint?: string;
  /** Kostenposten die in de begroting komen bij matig/slecht */
  posten: string[];
}

export const CHECKLIST: ChecklistItem[] = [
  { id: "fundering", groep: "Constructie", label: "Fundering", hint: "Scheuren in gevel, scheve deuren/kozijnen, verzakking", posten: ["funderingsonderzoek", "fundering_herstel"] },
  { id: "gevel", groep: "Constructie", label: "Gevel en metselwerk", hint: "Voegwerk, scheuren, lateien", posten: ["gevel_herstel"] },
  { id: "dak", groep: "Constructie", label: "Dak", hint: "Pannen/bitumen, goten, lekkage op zolder", posten: ["dak_vervangen"] },
  { id: "kozijnen", groep: "Constructie", label: "Kozijnen en glas", hint: "Houtrot, enkel glas, tocht", posten: ["kozijnen"] },
  { id: "vloeren", groep: "Constructie", label: "Vloeren", hint: "Doorbuigen, houtworm, scheefstand", posten: ["vloer"] },
  { id: "vocht", groep: "Vocht en isolatie", label: "Vocht en schimmel", hint: "Kelder, kruipruimte, badkamer, plafonds", posten: ["vochtbestrijding"] },
  { id: "kruipruimte", groep: "Vocht en isolatie", label: "Kruipruimte", hint: "Water, ventilatie, vloerisolatie", posten: ["kruipruimte_isoleren"] },
  { id: "isolatie", groep: "Vocht en isolatie", label: "Isolatie", hint: "Spouw, dak, vloer, glas", posten: ["isolatie"] },
  { id: "elektra", groep: "Installaties", label: "Elektra", hint: "Groepenkast, aardlekschakelaar, oude bedrading", posten: ["elektra"] },
  { id: "verwarming", groep: "Installaties", label: "Cv / verwarming", hint: "Leeftijd ketel, radiatoren", posten: ["cv_ketel"] },
  { id: "leidingen", groep: "Installaties", label: "Leidingwerk en riolering", hint: "Loden leidingen, gres riolering, afvoer", posten: ["riolering"] },
  { id: "keuken", groep: "Afwerking", label: "Keuken", posten: ["keuken"] },
  { id: "badkamer", groep: "Afwerking", label: "Badkamer", posten: ["badkamer"] },
  { id: "toilet", groep: "Afwerking", label: "Toilet", posten: ["toilet"] },
  { id: "wanden", groep: "Afwerking", label: "Wanden en plafonds", hint: "Scheuren, stucwerk, plafondplaten", posten: ["stucwerk"] },
  { id: "schilderwerk", groep: "Afwerking", label: "Schilderwerk", posten: ["schilderwerk"] },
  { id: "asbest", groep: "Risico's", label: "Asbest", hint: "Golfplaten, vensterbanken, vloerzeil, kit, rookkanaal", posten: ["asbest_inventarisatie", "asbest_sanering"] },
  { id: "tuin", groep: "Buiten", label: "Tuin, schuur en erfafscheiding", posten: ["tuin"] },
];

export const GROEPEN = Array.from(new Set(CHECKLIST.map((c) => c.groep)));

export interface ChecklistAntwoord {
  score?: Score | null;
  notitie?: string | null;
}
export type ChecklistData = Record<string, ChecklistAntwoord>;

export function checklistVoortgang(c: ChecklistData) {
  const ingevuld = CHECKLIST.filter((i) => c[i.id]?.score).length;
  const slecht = CHECKLIST.filter((i) => c[i.id]?.score === "slecht").length;
  const matig = CHECKLIST.filter((i) => c[i.id]?.score === "matig").length;
  return { ingevuld, totaal: CHECKLIST.length, slecht, matig };
}

// ---------- Kostenposten (prijzen van het team) ----------

export async function lijstKostenposten() {
  const { data, error } = await supabase.from("kostenposten").select("*").order("volgorde");
  if (error) throw error;
  return data as Kostenpost[];
}

export async function bewaarKostenpost(p: Partial<Kostenpost> & { sleutel: string }) {
  const { error } = await supabase.from("kostenposten").upsert(p as any);
  if (error) throw error;
}

export async function verwijderKostenpost(sleutel: string) {
  const { error } = await supabase.from("kostenposten").delete().eq("sleutel", sleutel);
  if (error) throw error;
}

export const EENHEID_LABEL: Record<string, string> = { m2: "m²", stuk: "stuk", post: "post" };

// ---------- Begroting ----------

export interface BegrotingRegel {
  id: string;
  sleutel?: string;
  naam: string;
  eenheid: string;
  hoeveelheid: number;
  prijs: number;
  bron?: string; // checklist-item of "handmatig"
}

export interface Begroting {
  regels: BegrotingRegel[];
  onvoorzien_pct: number;
}

export function regelTotaal(r: BegrotingRegel) {
  return Math.round((r.hoeveelheid || 0) * (r.prijs || 0));
}

export function begrotingTotalen(b: Begroting) {
  const subtotaal = b.regels.reduce((s, r) => s + regelTotaal(r), 0);
  const onvoorzien = Math.round((subtotaal * (b.onvoorzien_pct || 0)) / 100);
  return { subtotaal, onvoorzien, totaal: subtotaal + onvoorzien };
}

function hoeveelheidVoor(p: Kostenpost, b: Pick<Bezichtiging, "woonoppervlakte_m2" | "kamers">) {
  const m2 = b.woonoppervlakte_m2 ?? 100;
  if (p.basis === "woonopp") return Math.round(m2 * Number(p.factor));
  if (p.basis === "kamers") {
    const kamers = b.kamers ?? Math.max(2, Math.round(m2 / 25));
    return Math.max(1, Math.round(kamers * Number(p.factor)));
  }
  return Math.max(1, Math.round(Number(p.factor)));
}

/**
 * Stelt een begroting voor uit de checklist en jullie prijzen.
 * Slecht = volledige post; matig = de helft (m²-posten halve oppervlakte, vaste posten halve prijs).
 * Bij "sloop" als staat: alleen sloop + asbestinventarisatie.
 */
export function begrotingVoorstel(
  b: Pick<Bezichtiging, "woonoppervlakte_m2" | "kamers" | "bouwjaar" | "staat">,
  checklist: ChecklistData,
  posten: Kostenpost[],
): Begroting {
  const perSleutel = new Map(posten.map((p) => [p.sleutel, p]));
  const regels: BegrotingRegel[] = [];
  const voegToe = (sleutel: string, deel: number, bron: string) => {
    const p = perSleutel.get(sleutel);
    if (!p || regels.some((r) => r.sleutel === sleutel)) return;
    let hoeveelheid = hoeveelheidVoor(p, b);
    let prijs = Number(p.prijs);
    let naam = p.naam;
    if (deel < 1) {
      if (p.eenheid === "m2") hoeveelheid = Math.round(hoeveelheid * deel);
      else {
        prijs = Math.round(prijs * deel);
        naam = `${p.naam} (deels)`;
      }
    }
    regels.push({ id: crypto.randomUUID(), sleutel, naam, eenheid: p.eenheid, hoeveelheid, prijs, bron });
  };

  if (b.staat === "sloop") {
    voegToe("asbest_inventarisatie", 1, "Sloop");
    voegToe("sloop", 1, "Sloop");
    return { regels, onvoorzien_pct: 10 };
  }

  for (const item of CHECKLIST) {
    const score = checklist[item.id]?.score;
    if (score === "slecht") {
      // Bij slechte fundering eerst onderzoek, herstel pas na uitslag; beide opnemen
      for (const s of item.posten) voegToe(s, 1, item.label);
    } else if (score === "matig") {
      // Bij matig alleen de eerste (lichtste) post, half
      const eerste = item.posten[0];
      if (eerste) voegToe(eerste, item.id === "fundering" || item.id === "asbest" ? 1 : 0.5, item.label);
    }
  }
  // Oude woning zonder ingevulde asbestcheck: inventarisatie is verplicht bij verbouw/sloop
  if ((b.bouwjaar ?? 9999) < 1994 && !checklist.asbest?.score) voegToe("asbest_inventarisatie", 1, "Bouwjaar vóór 1994");

  return { regels, onvoorzien_pct: 10 };
}
