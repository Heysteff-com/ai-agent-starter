import { Heysteff } from '@heysteff/sdk';

let client: Heysteff | undefined;

/** Cliente del SDK con HEYSTEFF_API_KEY (y HEYSTEFF_BASE_URL si existe). */
export function heysteff(): Heysteff {
  client ??= new Heysteff({
    apiKey: process.env.HEYSTEFF_API_KEY,
    ...(process.env.HEYSTEFF_BASE_URL ? { baseUrl: process.env.HEYSTEFF_BASE_URL } : {}),
  });
  return client;
}
