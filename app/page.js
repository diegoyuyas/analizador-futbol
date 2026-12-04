export default function Home() {
  return (
    <main className="shell">
      <header className="top">
        <h1>Analizador de fútbol</h1>
        <p>Elige los dos equipos y toca Analizar.</p>
      </header>

      <section className="pitch" aria-label="Selección de equipos">
        <label className="field">
          <span>Local</span>
          <input type="text" placeholder="Busca el equipo local" disabled />
        </label>
        <div className="vs" aria-hidden="true">vs</div>
        <label className="field">
          <span>Visita</span>
          <input type="text" placeholder="Busca el equipo visita" disabled />
        </label>
        <button className="go" disabled>Analizar</button>
      </section>

      <p className="note">Base del proyecto lista. Los buscadores se activan en las siguientes etapas.</p>

      <footer className="legal">
        Estadística referencial, no garantiza resultados. Solo mayores de 18 años. Apuesta con responsabilidad.
      </footer>
    </main>
  );
}
