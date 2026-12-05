const LETRAS = { G: "Ganó", E: "Empató", P: "Perdió" };

function Forma({ nombre, letras }) {
  return (
    <div className="forma-fila">
      <span className="forma-nombre">{nombre}</span>
      <span className="forma-letras" role="img" aria-label={letras.map((l) => LETRAS[l]).join(", ")}>
        {letras.map((l, i) => (
          <span key={i} className={`punto punto-${l}`}>{l}</span>
        ))}
      </span>
    </div>
  );
}

function Barra({ etiqueta, valor, destacada }) {
  return (
    <div className={`barra-fila${destacada ? " barra-destacada" : ""}`}>
      <span className="barra-etiqueta">{etiqueta}</span>
      <span className="barra-pista" aria-hidden="true">
        <span className="barra-relleno" style={{ width: `${valor}%` }} />
      </span>
      <span className="barra-valor">{valor}%</span>
    </div>
  );
}

const fechaCorta = (f) => new Date(f).toLocaleDateString("es-PE", { day: "numeric", month: "short", year: "numeric" });
const sede = (r) => `${r.g}G ${r.e}E ${r.p}P en ${r.n} partidos`;

export default function Resultado({ analisis: a }) {
  const { equipos, resultado, goles, mejorJugada, confianza, avisos, forma, h2h } = a;
  const sugeridos = {
    "Entre 2 y 4 goles": "de2a4",
    "Menos de 3 goles": "menosDe3",
    "Menos de 2 goles": "menosDe2",
  };

  return (
    <div className="resultado">
      <section className={`jugada jugada-${mejorJugada.tipo}`} aria-labelledby="t-jugada">
        <h2 id="t-jugada" className="titulo-suave">Mejor jugada</h2>
        <p className="jugada-texto">{mejorJugada.texto}</p>
        <p className="jugada-prob">{mejorJugada.probabilidad}% de probabilidad</p>
        <p className="jugada-motivo">{mejorJugada.motivo}</p>
        <p className={`confianza confianza-${confianza}`}>Confianza {confianza}</p>
      </section>

      {avisos.length > 0 && (
        <ul className="avisos">
          {avisos.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}

      <section className="tarjeta" aria-labelledby="t-res">
        <h2 id="t-res">Quién gana</h2>
        <div className="apilada" role="img" aria-label={`${equipos.local} ${resultado.local}%, empate ${resultado.empate}%, ${equipos.visita} ${resultado.visita}%`}>
          <span className="tramo tramo-local" style={{ width: `${resultado.local}%` }} />
          <span className="tramo tramo-empate" style={{ width: `${resultado.empate}%` }} />
          <span className="tramo tramo-visita" style={{ width: `${resultado.visita}%` }} />
        </div>
        <dl className="leyenda">
          <div><dt><i className="swatch tramo-local" />{equipos.local}</dt><dd>{resultado.local}%</dd></div>
          <div><dt><i className="swatch tramo-empate" />Empate</dt><dd>{resultado.empate}%</dd></div>
          <div><dt><i className="swatch tramo-visita" />{equipos.visita}</dt><dd>{resultado.visita}%</dd></div>
        </dl>
        {a.contexto?.map((t, i) => (
          <p key={i} className="explicacion">{t}</p>
        ))}
      </section>

      <section className="tarjeta" aria-labelledby="t-goles">
        <h2 id="t-goles">Goles</h2>
        <p className="goles-esperados">Se esperan unos <strong>{goles.esperados}</strong> goles. Más probable: <strong>{goles.sugerido}</strong>.</p>
        <Barra etiqueta="Entre 2 y 4" valor={goles.de2a4} destacada={sugeridos[goles.sugerido] === "de2a4"} />
        <Barra etiqueta="Menos de 3" valor={goles.menosDe3} destacada={sugeridos[goles.sugerido] === "menosDe3"} />
        <Barra etiqueta="Menos de 2" valor={goles.menosDe2} destacada={sugeridos[goles.sugerido] === "menosDe2"} />
        <Barra etiqueta="Más de 2.5" valor={goles.masDe25} />
        <Barra etiqueta="Más de 3.5" valor={goles.masDe35} />
        <Barra etiqueta="Ambos anotan" valor={a.ambosAnotan} />
        <p className="explicacion">{goles.explicacion}</p>
      </section>

      <details className="tarjeta detalles">
        <summary>Forma y detalles</summary>
        <div className="detalles-cuerpo">
          <h3>Últimos 10 partidos</h3>
          <Forma nombre={equipos.local} letras={forma.local} />
          <Forma nombre={equipos.visita} letras={forma.visita} />
          <p className="leyenda-forma">G ganó, E empató, P perdió. El más reciente va primero.</p>

          <h3>Local en casa y visita fuera</h3>
          <p>{equipos.local} en casa: {sede(a.sede.localEnCasa)}.</p>
          <p>{equipos.visita} de visita: {sede(a.sede.visitaFuera)}.</p>

          <h3>Enfrentamientos directos (temporada actual)</h3>
          {h2h === null && <p>No disponible cuando los equipos vienen de fuentes de datos distintas.</p>}
          {h2h && h2h.n === 0 && <p>Todavía no se han enfrentado en esta temporada.</p>}
          {h2h && h2h.n > 0 && (
            <>
              <ul className="h2h-lista">
                {h2h.partidos.map((m, i) => (
                  <li key={i}>
                    {fechaCorta(m.fecha)}: {m.local} {m.gl}-{m.gv} {m.visita}
                  </li>
                ))}
              </ul>
              <p>
                {equipos.local} ganó {h2h.ganaLocal}, empataron {h2h.empates} y {equipos.visita} ganó {h2h.ganaVisita}. Promedio de {h2h.golesPromedio} goles.
              </p>
            </>
          )}

          <p className="base">Basado en {a.base.partidosLocal} partidos de {equipos.local} y {a.base.partidosVisita} de {equipos.visita}.</p>
        </div>
      </details>
    </div>
  );
}
