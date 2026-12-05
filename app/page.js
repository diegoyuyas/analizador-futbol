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
  const vacio = { local: {}, visita: {} };
  const [manual, setManual] = useState(vacio); // cambios manuales de jugadores: solo valen para este par de equipos
  const [manualUsado, setManualUsado] = useState(""); // los cambios con los que se hizo el análisis que se ve
  const clavePar = local && visita ? `${local.fuente}:${local.id}|${visita.fuente}:${visita.id}` : "";
  const parActual = useRef("");
  parActual.current = clavePar;
  const claveManual = (m) => JSON.stringify(["local", "visita"].map((l) => Object.entries(m[l]).sort()));

  const mismos = local && visita && local.id === visita.id && local.fuente === visita.fuente;
  const listo = Boolean(local && visita && !mismos);

  const elegirLocal = (e) => { setLocal(e); setAnalisis(null); setError(""); setManual(vacio); };
  const elegirVisita = (e) => { setVisita(e); setAnalisis(null); setError(""); setManual(vacio); };

  const cambiarJugador = (lado, id, valor) =>
    setManual((prev) => {
      const copia = { ...prev[lado] };
      if (valor) copia[id] = valor; else delete copia[id];
      return { ...prev, [lado]: copia };
    });

  // reanalisis = true: se mantiene el resultado en pantalla y no se sube al inicio
  async function analizar(reanalisis = false, cambios = manual) {
    if (!listo || cargando) return;
    const par = clavePar;
    setCargando(true);
    setError("");
    if (!reanalisis) setAnalisis(null);
    try {
      const qs = new URLSearchParams({
        lf: local.fuente, li: local.id, ln: local.nombreCompleto || local.nombre,
        vf: visita.fuente, vi: visita.id, vn: visita.nombreCompleto || visita.nombre,
      });
      const texto = (m) => Object.entries(m).map(([id, v]) => `${id}:${v}`).join(",");
      if (texto(cambios.local)) qs.set("ml", texto(cambios.local));
      if (texto(cambios.visita)) qs.set("mv", texto(cambios.visita));
      const r = await fetch(`/api/analizar?${qs}`);
      const d = await r.json();
      if (!d.ok) throw new Error(d.error || "No se pudo analizar el partido.");
      if (parActual.current !== par) return; // cambiaste de equipos mientras se analizaba
      setAnalisis(d.analisis);
      setManualUsado(claveManual(cambios));
      if (!reanalisis) {
        const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        setTimeout(() => refResultado.current?.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "start" }), 50);
      }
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

        <button type="button" className="analizar" onClick={() => analizar()} disabled={!listo || cargando}>
          {cargando ? "Analizando…" : "Analizar"}
        </button>
      </section>

      <div ref={refResultado} aria-live="polite">
        {error && <p className="error-caja" role="alert">{error}</p>}
        {analisis && <Resultado analisis={analisis} />}
        {analisis?.jugadores && (
          <div className="resultado" style={{ marginTop: 14 }}>
            <Jugadores
              datos={analisis.jugadores}
              local={analisis.equipos.local}
              visita={analisis.equipos.visita}
              manual={manual}
              onCambiar={cambiarJugador}
              onReanalizar={() => analizar(true)}
              onQuitar={() => { setManual(vacio); analizar(true, vacio); }}
              cargando={cargando}
              hayCambios={claveManual(manual) !== manualUsado}
            />
          </div>
        )}
      </div>

      <footer className="legal">
        Estadística referencial basada en los últimos partidos; no garantiza resultados. Solo mayores de 18 años. Apuesta con responsabilidad.
      </footer>
    </main>
  );
}
