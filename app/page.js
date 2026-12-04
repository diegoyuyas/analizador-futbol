"use client";
import { useRef, useState } from "react";
import BuscadorEquipo from "@/components/BuscadorEquipo";
import Resultado from "@/components/Resultado";
import Jugadores from "@/components/Jugadores";

export default function Home() {
  const [local, setLocal] = useState(null);
  const [visita, setVisita] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [analisis, setAnalisis] = useState(null);
  const refResultado = useRef(null);

  const mismos = local && visita && local.id === visita.id && local.fuente === visita.fuente;
  const listo = Boolean(local && visita && !mismos);

  const elegirLocal = (e) => { setLocal(e); setAnalisis(null); setError(""); };
  const elegirVisita = (e) => { setVisita(e); setAnalisis(null); setError(""); };

  async function analizar() {
    if (!listo || cargando) return;
    setCargando(true);
    setError("");
    setAnalisis(null);
    try {
      const qs = new URLSearchParams({
        lf: local.fuente, li: local.id, ln: local.nombreCompleto || local.nombre,
        vf: visita.fuente, vi: visita.id, vn: visita.nombreCompleto || visita.nombre,
      });
      const r = await fetch(`/api/analizar?${qs}`);
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "No se pudo analizar el partido.");
      setAnalisis(d.analisis);
      const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => refResultado.current?.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" }), 50);
    } catch (e) {
      setError(e.message === "Failed to fetch" ? "No hay conexión. Revisa tu internet e intenta de nuevo." : e.message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="shell">
      <header className="top">
        <h1>Analizador de fútbol</h1>
        <p>Elige los dos equipos y toca Analizar.</p>
      </header>

      <section className="cancha" aria-label="Selección de equipos">
        <BuscadorEquipo etiqueta="Local" valor={local} onElegir={elegirLocal} otro={visita} />
        <div className="vs" aria-hidden="true">vs</div>
        <BuscadorEquipo etiqueta="Visita" valor={visita} onElegir={elegirVisita} otro={local} />

        {mismos && <p className="error-texto" role="alert">Elige dos equipos distintos.</p>}

        <button type="button" className="analizar" onClick={analizar} disabled={!listo || cargando}>
          {cargando ? "Analizando…" : "Analizar"}
        </button>
      </section>

      <div ref={refResultado} aria-live="polite">
        {error && <p className="error-caja" role="alert">{error}</p>}
        {analisis && <Resultado analisis={analisis} />}
        {analisis?.jugadores && (
          <div className="resultado" style={{ marginTop: 14 }}>
            <Jugadores datos={analisis.jugadores} local={analisis.equipos.local} visita={analisis.equipos.visita} />
          </div>
        )}
      </div>

      <footer className="legal">
        Estadística referencial basada en los últimos partidos; no garantiza resultados. Solo mayores de 18 años. Apuesta con responsabilidad.
      </footer>
    </main>
  );
}
