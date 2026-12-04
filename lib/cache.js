import { unstable_cache } from "next/cache";

// Si la función lanza error, Next NO guarda nada en caché (así no se cachean fallos).
export function conCache(nombre, ttl, fn) {
  return unstable_cache(fn, [nombre], { revalidate: ttl });
}
