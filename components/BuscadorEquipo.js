"use client";
import { useEffect, useId, useState } from "react";

function Escudo({ src }) {
  if (!src) return <span className="escudo escudo-vacio" aria-hidden="true" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="escudo" src={src} alt="" width="28" height="28" loading="lazy" referrerPolicy="no-referrer" />;
}

export default function BuscadorEquipo({ etiqueta, valor, onElegir, otro }) {
  const idCampo = useId();
  const [texto, setTexto] = useState("");
  const [lista, setLista] = useState([]);
  const [estado, setEstado] = useState("reposo"); // reposo | cargando | listo | error
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    if (valor) return;
    const q = texto.trim();
    if (q.length < 3) {
      setLista([]);
      setEstado("reposo");
      setMensaje("");
      return;
    }
    const ctl = new AbortController();
    const espera = setTimeout(async () => {
      setEstado("cargando");
      try {
        const r = await fetch(`/api/equipos?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
        const d = await r.json();
        if (!d.ok) {
          setEstado("error");
          setMensaje(d.error || "No se pudo buscar.");
          setLista([]);
          return;
        }
        setLista(d.equipos);
        setMensaje(d.avisos?.[0] || "");
        setEstado("listo");
      } catch (e) {
        if (e.name !== "AbortError") {
          setEstado("error");
          setMensaje("No hay conexión. Revisa tu internet e intenta de nuevo.");
        }
      }
    }, 500);
    return () => {
      clearTimeout(espera);
      ctl.abort();
    };
  }, [texto, valor]);

  const elegir = (e) => {
    onElegir(e);
    setTexto("");
    setLista([]);
    setEstado("reposo");
  };

  if (valor) {
    return (
      <div className="campo">
        <span className="campo-nombre">{etiqueta}</span>
        <div className="elegido">
          <Escudo src={valor.escudo} />
          <span className="elegido-texto">
            <strong>{valor.nombre}</strong>
            {valor.pais ? <small>{valor.pais}</small> : null}
          </span>
          <button type="button" className="cambiar" onClick={() => onElegir(null)}>
            Cambiar
          </button>
        </div>
      </div>
    );
  }

  const visibles = lista.filter((e) => !(otro && otro.id === e.id && otro.fuente === e.fuente));

  return (
    <div className="campo">
      <label className="campo-nombre" htmlFor={idCampo}>{etiqueta}</label>
      <input
        id={idCampo}
        className="entrada"
        type="text"
        inputMode="search"
        autoComplete="off"
        autoCapitalize="words"
        placeholder={`Escribe el equipo ${etiqueta.toLowerCase()}`}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        aria-describedby={`${idCampo}-estado`}
      />
      <div id={`${idCampo}-estado`} className="estado-busqueda" aria-live="polite">
        {texto.trim().length > 0 && texto.trim().length < 3 && "Escribe al menos 3 letras."}
        {estado === "cargando" && "Buscando equipos…"}
        {estado === "error" && <span className="error-texto">{mensaje}</span>}
        {estado === "listo" && visibles.length === 0 && "No encontré equipos con ese nombre."}
        {estado === "listo" && visibles.length > 0 && mensaje && <span className="aviso-texto">{mensaje}</span>}
      </div>
      {visibles.length > 0 && (
        <ul className="opciones">
          {visibles.map((e) => (
            <li key={`${e.fuente}-${e.id}`}>
              <button type="button" className="opcion" onClick={() => elegir(e)}>
                <Escudo src={e.escudo} />
                <span className="elegido-texto">
                  <strong>{e.nombre}</strong>
                  {e.pais ? <small>{e.pais}</small> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
