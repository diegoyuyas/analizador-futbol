"use client";
import { useEffect, useState } from "react";

const ETIQUETA = { lesionado: "Lesionado", suspension: "Suspensión", probable: "Probable baja", duda: "Duda" };

function Equipo({ nombre, datos }) {
  if (!datos?.ok) {
    return (
      <div className="jug-equipo">
        <h3>{nombre}</h3>
        <p className="jug-vacio">{datos?.motivo || "Sin datos de jugadores."}</p>
      </div>
    );
  }
  return (
    <div className="jug-equipo">
      <h3>{nombre}</h3>
      <ul className="jug-lista">
        {datos.clave.map((j) => (
          <li key={j.nombre}>
            <div className="jug-nombre">
              <strong>{j.nombre}</strong>
              {j.estado && <span className={`jug-etiqueta jug-${j.estado.tipo}`}>{ETIQUETA[j.estado.tipo]}</span>}
            </div>
            <div className="jug-datos">
              {j.portero ? `${j.par} atajadas` : `${j.g} ${j.g === 1 ? "gol" : "goles"}, ${j.a} asist.`} · titular {j.tit} de {datos.partidosAnalizados}
            </div>
            {j.conSin.sin !== null && (
              <div className="jug-datos">
                Con él: {j.conSin.con} pts/partido ({j.conSin.nCon} pj). Sin él: {j.conSin.sin} ({j.conSin.nSin} pj).
              </div>
            )}
          </li>
        ))}
      </ul>
      {datos.bajas.length > 0 ? (
        <p className="jug-bajas">
          <strong>Posibles bajas:</strong>{" "}
          {datos.bajas.map((b) => `${b.nombre} (${ETIQUETA[b.tipo].toLowerCase()})`).join(", ")}.
        </p>
      ) : (
        <p className="jug-datos">No se detectaron bajas entre sus jugadores clave.</p>
      )}
    </div>
  );
}

function textoVentaja(v, local, visita) {
  if (!v || v.hacia === "ninguna") return "Las bajas detectadas no cambian mucho el panorama.";
  const rival = v.hacia === "local" ? local : visita;
  const afectado = v.hacia === "local" ? visita : local;
  return `Ventaja ${v.nivel} para ${rival}: ${afectado} podría rendir menos por sus bajas.`;
}

export default function Jugadores({ local, visita }) {
  const [estado, setEstado] = useState("cargando");
  const [datos, setDatos] = useState(null);

  useEffect(() => {
    let vivo = true;
    setEstado("cargando");
    const qs = new URLSearchParams({
      lf: local.fuente, li: local.id, ln: local.nombreCompleto || local.nombre,
      vf: visita.fuente, vi: visita.id, vn: visita.nombreCompleto || visita.nombre,
    });
    fetch(`/api/jugadores?${qs}`)
      .then((r) => r.json())
      .then((d) => { if (!vivo) return; if (!d.ok) throw new Error(); setDatos(d); setEstado("listo"); })
      .catch(() => vivo && setEstado("error"));
    return () => { vivo = false; };
  }, [local.fuente, local.id, visita.fuente, visita.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="tarjeta" aria-labelledby="t-jug">
      <h2 id="t-jug">Jugadores clave y bajas</h2>
      {estado === "cargando" && <p className="jug-datos">Buscando jugadores clave…</p>}
      {estado === "error" && <p className="jug-datos">No se pudo cargar el análisis de jugadores. El resto del análisis no cambia.</p>}
      {estado === "listo" && (
        <>
          <Equipo nombre={local.nombre} datos={datos.local} />
          <Equipo nombre={visita.nombre} datos={datos.visita} />
          <p className="explicacion">
            {textoVentaja(datos.ventaja, local.nombre, visita.nombre)} Es una estimación orientativa: los porcentajes de arriba no incluyen estas bajas, y ESPN no siempre informa lesiones, por eso se infiere de quién dejó de jugar.
          </p>
        </>
      )}
    </section>
  );
}
