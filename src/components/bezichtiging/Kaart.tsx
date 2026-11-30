import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import "leaflet/dist/leaflet.css";
import type { Bezichtiging } from "@/integrations/supabase/types";
import { eur, statusInfo } from "@/lib/bezichtigingen";

const STATUS_KLEUR: Record<string, string> = {
  gepland: "#6B7280",
  bezocht: "#2563EB",
  interessant: "#D97706",
  bod_uitgebracht: "#7C3AED",
  gekocht: "#059669",
  afgewezen: "#DC2626",
};

/** Kaart met alle bezichtigingen (PDOK-achtergrondkaart van het Kadaster). */
export function Kaart({ items }: { items: Bezichtiging[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    let kaart: import("leaflet").Map | undefined;
    let weg = false;
    (async () => {
      const L = await import("leaflet");
      if (weg || !ref.current) return;
      kaart = L.map(ref.current, { zoomControl: true, attributionControl: true });
      L.tileLayer("https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: 'Kaart: <a href="https://www.pdok.nl" target="_blank">Kadaster / PDOK</a>',
      }).addTo(kaart);

      const metLocatie = items.filter((b) => b.lat != null && b.lon != null);
      const punten: [number, number][] = [];
      for (const b of metLocatie) {
        const p: [number, number] = [b.lat!, b.lon!];
        punten.push(p);
        const m = L.circleMarker(p, {
          radius: 9,
          color: "#fff",
          weight: 2,
          fillColor: STATUS_KLEUR[b.status] ?? "#1B2B4B",
          fillOpacity: 0.95,
        }).addTo(kaart);
        const div = document.createElement("div");
        div.style.minWidth = "160px";
        div.innerHTML = `<div style="font-weight:600">${escape(b.adres.split(",")[0])}</div>
          <div style="font-size:12px;color:#6B7280">${escape(b.woonplaats ?? "")} · ${statusInfo(b.status).label}</div>
          <div style="font-size:12px;margin-top:2px">${eur(b.vraagprijs)}${b.woonoppervlakte_m2 ? ` · ${b.woonoppervlakte_m2} m²` : ""}</div>
          <a href="#" style="display:inline-block;margin-top:6px;font-weight:600;color:#1B2B4B">Openen →</a>`;
        div.querySelector("a")!.addEventListener("click", (e) => {
          e.preventDefault();
          navigate({ to: "/bezichtiging/$id", params: { id: b.id } });
        });
        m.bindPopup(div);
      }
      if (punten.length === 1) kaart.setView(punten[0], 15);
      else if (punten.length) kaart.fitBounds(L.latLngBounds(punten), { padding: [30, 30], maxZoom: 15 });
      else kaart.setView([52.1, 5.3], 7);
    })();
    return () => {
      weg = true;
      kaart?.remove();
    };
  }, [items, navigate]);

  const zonderLocatie = items.filter((b) => b.lat == null || b.lon == null).length;

  return (
    <div>
      <div ref={ref} className="h-[60vh] min-h-[360px] w-full rounded-lg border border-border overflow-hidden isolate" />
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
        {Object.entries(STATUS_KLEUR).map(([s, k]) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: k }} />
            {statusInfo(s).label}
          </span>
        ))}
        {zonderLocatie > 0 && <span>{zonderLocatie} zonder locatie</span>}
      </div>
    </div>
  );
}

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
