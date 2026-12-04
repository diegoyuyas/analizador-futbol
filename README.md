# Analizador de Fútbol (PWA)

## Variables de entorno (Vercel > Settings > Environment Variables)
- `API_FOOTBALL_KEY`
- `FOOTBALL_DATA_KEY`

## Rutas del backend
- `/api/health` – el backend responde y las keys existen (true/false)
- `/api/diagnostico` – prueba conexión y plan de ambas APIs (`?profundo=1` prueba Liga 1 Perú, gasta 1 request)
- `/api/equipos?q=texto` – busca equipos (football-data.org primero, API-Football si hay pocos resultados)
- `/api/historial?fuente=fd|af&id=123` – últimos 10 partidos terminados del equipo

## Local
`npm install`, copia `.env.example` a `.env.local` con tus keys y `npm run dev`.

##