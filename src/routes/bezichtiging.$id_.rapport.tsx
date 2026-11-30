import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { haalBezichtiging, lijstMedia, ondertekendeUrls, statusInfo, datumKort, eur, getal, prijsPerM2 } from "@/lib/bezichtigingen";
import { CHECKLIST, begrotingTotalen, regelTotaal, EENHEID_LABEL, type Begroting, type ChecklistData } from "@/lib/checklist";
import type { BuurtData } from "@/lib/buurt.functions";
import type { PropertyAnalysis } from "@/lib/types";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/bezichtiging/$id_/rapport")({
  component: () => (
    <AppShell>
      <Rapport />
    </AppShell>
  ),
  head: () => ({ meta: [{ title: "VastgoedAI · Rapport" }] }),
});

const SCORE_KLEUR: Record<string, string> = { goed: "#059669", matig: "#D4A017", slecht: "#DC2626" };

function Rapport() {
  const { id } = Route.useParams();
  const { isTeamlid } = useAuth();
  const b = useQuery({ queryKey: ["bezichtiging", id], queryFn: () => haalBezichtiging(id), enabled: isTeamlid === true });
  const media = useQuery({ queryKey: ["media", id], queryFn: () => lijstMedia(id), enabled: isTeamlid === true });
  const fotos = (media.data ?? []).filter((m) => m.soort === "foto").slice(0, 9);
  const urls = useQuery({
    queryKey: ["media-urls", fotos.map((f) => f.pad).join(",")],
    queryFn: () => ondertekendeUrls(fotos.map((f) => f.pad)),
    enabled: fotos.length > 0,
  });

  useEffect(() => {
    if (b.data?.adres) document.title = `Rapport ${b.data.adres.split(",")[0]}`;
  }, [b.data?.adres]);

  if (!b.data) {
    return (
      <div className="py-20 flex justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  const x = b.data;
  const checklist = (x.checklist as ChecklistData) ?? {};
  const begroting = x.begroting as unknown as Begroting | null;
  const buurt = x.buurt_data as unknown as BuurtData | null;
  const analyse = x.analyse_data as unknown as PropertyAnalysis | null;
  const ai = analyse?.ai;
  const ppm = prijsPerM2(x);
  const beoordeeld = CHECKLIST.filter((c) => checklist[c.id]?.score);
  const verkochtPpm = (buurt?.verkopen ?? []).map((v) => v.prijs_per_m2).filter((n): n is number => !!n);

  return (
    <div className="rapport max-w-[800px] mx-auto px-4 pt-4 pb-10">
      <style>{`
        @media print {
          @page { size: A4; margin: 14mm; }
          header, nav, .geen-print { display: none !important; }
          main { padding: 0 !important; }
          body { background: white !important; }
          .rapport { max-width: none !important; padding: 0 !important; }
          .breek-niet { break-inside: avoid; }
        }
      `}</style>

      <div className="geen-print flex items-center justify-between mb-4">
        <Link to="/bezichtiging/$id" params={{ id }} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Terug
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 bg-navy text-primary-foreground rounded-md px-4 py-2.5 text-sm font-bold"
        >
          <Printer className="size-4" /> Opslaan als PDF
        </button>
      </div>
      <p className="geen-print text-xs text-muted-foreground mb-4">
        Kies bij "Bestemming" voor <strong>Opslaan als PDF</strong>. Op iPhone: deelknop → Opties → PDF.
      </p>

      <div className="bg-white text-[#1B2B4B] rounded-lg border border-border p-6 md:p-8 print:border-0 print:p-0">
        {/* Kop */}
        <div className="flex justify-between items-start gap-4 border-b-2 border-[#1B2B4B] pb-3 mb-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.15em] text-[#6B7280]">Bezichtigingsrapport</div>
            <h1 className="text-2xl font-extrabold mt-1">{x.adres}</h1>
            <div className="text-sm text-[#6B7280] mt-0.5">
              Bezocht {datumKort(x.datum)}
              {x.aanwezig ? ` · met ${x.aanwezig}` : ""} · status: {statusInfo(x.status).label}
            </div>
          </div>
          <div className="text-right text-xs text-[#6B7280] shrink-0">
            VastgoedAI
            <br />
            {new Date().toLocaleDateString("nl-NL")}
          </div>
        </div>

        {/* Foto's */}
        {fotos.length > 0 && (
          <div className="grid grid-cols-3 gap-1.5 mb-5 breek-niet">
            {fotos.map((f, i) => (
              <div key={f.id} className={`${i === 0 ? "col-span-3 aspect-[16/8]" : "aspect-[4/3]"} bg-[#F3F4F6] overflow-hidden rounded relative`}>
                {urls.data?.[f.pad] && <img src={urls.data[f.pad]} alt={f.ruimte ?? ""} className="w-full h-full object-cover" />}
                {f.ruimte && i > 0 && (
                  <span className="absolute bottom-1 left-1 text-[10px] font-semibold text-white bg-black/50 rounded px-1">{f.ruimte}</span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Kerngegevens */}
        <Kop>Kerngegevens</Kop>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 text-sm mb-5 breek-niet">
          <Item l="Vraagprijs" w={eur(x.vraagprijs)} />
          <Item l="Prijs per m²" w={ppm ? eur(ppm) : "—"} />
          <Item l="Woonoppervlakte" w={getal(x.woonoppervlakte_m2, " m²")} />
          <Item l="Perceel" w={getal(x.perceel_m2, " m²")} />
          <Item l="Bouwjaar" w={x.bouwjaar ? String(x.bouwjaar) : "—"} />
          <Item l="Energielabel" w={x.energielabel ?? "—"} />
          <Item l={`WOZ${x.woz_jaar ? ` ${x.woz_jaar}` : ""}`} w={eur(x.woz_waarde)} />
          <Item l="Kamers" w={getal(x.kamers)} />
          <Item l="Woningtype" w={x.woningtype ?? "—"} />
          <Item l="Staat" w={x.staat ?? "—"} />
          <Item l="Erfpacht" w={x.erfpacht == null ? "—" : x.erfpacht ? "Ja" : "Nee"} />
          <Item l="Kadastraal" w={buurt?.perceel?.aanduiding || "—"} />
        </div>

        {/* Beoordeling */}
        {(x.indruk || x.pluspunten || x.minpunten || x.notities) && (
          <div className="mb-5 breek-niet">
            <Kop>Onze beoordeling {x.indruk ? <span className="text-[#D4A017]">{"★".repeat(x.indruk)}{"☆".repeat(5 - x.indruk)}</span> : null}</Kop>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              {x.pluspunten && <Tekst l="Pluspunten" t={x.pluspunten} />}
              {x.minpunten && <Tekst l="Minpunten" t={x.minpunten} />}
            </div>
            {x.notities && <div className="mt-2 text-sm"><Tekst l="Notities" t={x.notities} /></div>}
          </div>
        )}

        {/* Checklist */}
        {beoordeeld.length > 0 && (
          <div className="mb-5 breek-niet">
            <Kop>Bouwkundige staat</Kop>
            <div className="grid sm:grid-cols-2 gap-x-6 text-sm">
              {beoordeeld.map((c) => {
                const a = checklist[c.id];
                return (
                  <div key={c.id} className="flex gap-2 py-1 border-b border-[#E5E7EB]">
                    <span className="size-2.5 rounded-full mt-1.5 shrink-0" style={{ background: SCORE_KLEUR[a.score!] }} />
                    <div className="min-w-0">
                      <span className="font-medium">{c.label}</span>: {a.score}
                      {a.notitie && <div className="text-xs text-[#6B7280]">{a.notitie}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Begroting */}
        {begroting && begroting.regels.length > 0 && (
          <div className="mb-5 breek-niet">
            <Kop>Renovatiebegroting (excl. btw)</Kop>
            <table className="w-full text-sm">
              <tbody>
                {begroting.regels.map((r) => (
                  <tr key={r.id} className="border-b border-[#E5E7EB]">
                    <td className="py-1">{r.naam}</td>
                    <td className="py-1 text-right text-[#6B7280] whitespace-nowrap">
                      {getal(r.hoeveelheid)} {EENHEID_LABEL[r.eenheid] ?? r.eenheid} × {eur(r.prijs)}
                    </td>
                    <td className="py-1 text-right w-28">{eur(regelTotaal(r))}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-1 text-[#6B7280]" colSpan={2}>Onvoorzien {begroting.onvoorzien_pct}%</td>
                  <td className="py-1 text-right">{eur(begrotingTotalen(begroting).onvoorzien)}</td>
                </tr>
                <tr className="font-bold border-t-2 border-[#1B2B4B]">
                  <td className="py-1.5" colSpan={2}>Totaal</td>
                  <td className="py-1.5 text-right">{eur(begrotingTotalen(begroting).totaal)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Investering */}
        <div className="mb-5 breek-niet">
          <Kop>Investering</Kop>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 text-sm">
            <Item l="Vraagprijs" w={eur(x.vraagprijs)} />
            <Item l="Renovatie" w={eur(x.renovatie_schatting)} />
            <Item l="Totaal (excl. k.k.)" w={x.vraagprijs ? eur(x.vraagprijs + (x.renovatie_schatting ?? 0)) : "—"} />
            <Item l="Ons bod-idee" w={eur(x.bod_idee)} />
            {ai && <Item l="Marktwaarde (AI)" w={eur(ai.marktwaarde_ai)} />}
            {ai && <Item l="Advies (AI)" w={String(ai.advies ?? "—")} />}
            {ai && <Item l="Huurwaarde p/m (AI)" w={eur(ai.huurwaarde_ai)} />}
            {ai && <Item l="Score (AI)" w={ai.score != null ? `${ai.score}/10` : "—"} />}
          </div>
          {ai?.investeringsthese && <p className="text-sm mt-2 text-[#374151]">{ai.investeringsthese}</p>}
        </div>

        {/* Buurt */}
        {buurt && (
          <div className="mb-2 breek-niet">
            <Kop>Buurt en markt</Kop>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 text-sm mb-2">
              <Item l="Verkocht in buurt, per m²" w={verkochtPpm.length ? eur(Math.round(verkochtPpm.reduce((a, c) => a + c, 0) / verkochtPpm.length)) : "—"} />
              <Item l="WOZ buren, per m²" w={eur(buurt.woz_buren_mediaan_m2)} />
              <Item l="Gem. WOZ buurt" w={eur(buurt.cijfers?.gemiddelde_woz)} />
              <Item l="Koopwoningen buurt" w={getal(buurt.cijfers?.perc_koop, "%")} />
            </div>
            {buurt.verkopen.length > 0 && (
              <table className="w-full text-xs">
                <tbody>
                  {buurt.verkopen.slice(0, 6).map((v, i) => (
                    <tr key={i} className="border-b border-[#E5E7EB]">
                      <td className="py-1">{v.adres}</td>
                      <td className="py-1">{v.datum ? datumKort(v.datum) : ""}</td>
                      <td className="py-1 text-right">{eur(v.prijs)}</td>
                      <td className="py-1 text-right">{getal(v.m2, " m²")}</td>
                      <td className="py-1 text-right">{eur(v.prijs_per_m2)}/m²</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Kop({ children }: { children: React.ReactNode }) {
  return <h2 className="text-sm font-bold uppercase tracking-wide mb-2 flex items-center gap-2">{children}</h2>;
}

function Item({ l, w }: { l: string; w: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-[#6B7280]">{l}</div>
      <div className="font-semibold">{w}</div>
    </div>
  );
}

function Tekst({ l, t }: { l: string; t: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-[#6B7280]">{l}</div>
      <div className="whitespace-pre-wrap">{t}</div>
    </div>
  );
}
