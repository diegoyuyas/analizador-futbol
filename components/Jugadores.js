const ETIQUETA = { lesionado: "Lesionado", suspension: "Suspensión", probable: "Probable baja", duda: "Duda", regreso: "Regresó", manual_baja: "Baja (tú)", manual_juega: "Juega (tú)" };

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
      {datos.bajas.length > 0 && (
        <p className="jug-bajas">
          <strong>Posibles bajas:</strong> {datos.bajas.map((b) => `${b.nombre} (${ETIQUETA[b.tipo].toLowerCase()}, pesa ${b.aporte}% del equipo)`).join("; ")}.
        </p>
      )}
      {datos.regresos.length > 0 && (
        <p className="jug-bajas">
          <strong>Regresan:</strong> {datos.regresos.map((b) => b.nombre).join(", ")}.
        </p>
      )}
      {datos.bajas.length === 0 && datos.regresos.length === 0 && (
        <p className="jug-datos">No se detectaron bajas ni regresos entre sus jugadores clave.</p>
      )}
    </div>
  );
}

function textoVentaja(v, local, visita) {
  if (!v || v.hacia === "ninguna") return "Las bajas y regresos detectados no cambian mucho el panorama.";
  const rival = v.hacia === "local" ? local : visita;
  return `Ventaja ${v.nivel} para ${rival} según las bajas y regresos de jugadores.`;
}

export default function Jugadores({ datos, local, visita, manual, onCambiar, onReanalizar, onQuitar, cargando, hayCambios }) {
  const hayManual = Object.keys(manual.local).length + Object.keys(manual.visita).length > 0;
  return (
    <section className="tarjeta" aria-labelledby="t-jug">
      <h2 id="t-jug">Jugadores clave y bajas</h2>
      <Equipo nombre={local} datos={datos.local} />
      <Equipo nombre={visita} datos={datos.visita} />
      <p className="explicacion">
        {textoVentaja(datos.ventaja, local, visita)} Estas bajas y regresos ya están incluidos en los porcentajes. Es una estimación orientativa: ESPN no siempre informa lesiones, por eso se infiere de quién dejó de jugar.
      </p>

      <details className="jug-ajustes">
        <summary>Ajustar jugadores manualmente</summary>
        <p className="jug-datos">
          Marca quién juega o no según lo que sepas. Los cambios solo valen para este partido: si cambias los equipos o su posición (local/visita), se borran.
        </p>
        {[["local", local], ["visita", visita]].map(([lado, nombre]) =>
          datos[lado]?.ok ? (
            <div key={lado} className="jug-equipo">
              <h3>{nombre}</h3>
              <ul className="jug-ajuste-lista">
                {datos[lado].lista.map((j) => (
                  <li key={j.id}>
                    <label>
                      <span>
                        {j.nombre}
                        {j.auto && <small> (auto: {ETIQUETA[j.auto].toLowerCase()})</small>}
                      </span>
                      <select value={manual[lado][j.id] || ""} onChange={(e) => onCambiar(lado, j.id, e.target.value)}>
                        <option value="">Automático</option>
                        <option value="j">Juega</option>
                        <option value="b">No juega</option>
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : null
        )}
        <div className="jug-acciones">
          <button type="button" onClick={onReanalizar} disabled={cargando || !hayCambios}>
            {cargando ? "Analizando…" : "Volver a analizar con mis cambios"}
          </button>
          <button type="button" className="secundario" onClick={onQuitar} disabled={cargando || !hayManual}>
            Quitar mis cambios
          </button>
        </div>
      </details>
    </section>
  );
}
