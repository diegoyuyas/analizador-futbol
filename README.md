# Analizador de Fútbol (PWA)

## Variables de entorno (Vercel > Settings > Environment Variables)
- `API_FOOTBALL_KEY`
- `FOOTBALL_DATA_KEY`

ESPN (Liga 1 de Perú y otras ligas) se usa sin clave: es una API pública no oficial y puede cambiar sin aviso.

## Rutas del backend
- `/api/health` – el backend responde y las keys existen (true/false)
- `/api/diagnostico` – prueba conexión y plan de ambas APIs (`?profundo=1` prueba Liga 1 Perú, gasta 1 request)
- `/api/equipos?q=texto` – busca equipos (ESPN primero; API-Football y luego football-data.org si hay menos de 5 resultados)
- `/api/analizar` – obtiene los últimos 10 partidos de cada equipo con respaldo: ESPN, luego API-Football, luego football-data.org
- `/api/diagnostico/jugadores?equipo=ID&liga=per.1` – muestra qué datos de jugadores (plantilla, lesiones, ficha de partido) entrega ESPN (`&crudo=1` incluye un ejemplo)
- `/api/jugadores?lf=..&li=..&ln=..&vf=..&vi=..&vn=..` – jugadores clave y posibles bajas de cada equipo (solo datos de ESPN)
- `/api/historial?fuente=fd|af|espn&id=123` – últimos 10 partidos terminados del equipo en UNA sola fuente (sirve para diagnosticar)

## Local
`npm install`, copia `.env.example` a `.env.local` con tus keys y `npm run dev`.

##