import { DEFAULT_MODEL } from '@/lib/ai';

export const dynamic = 'force-dynamic';

const CHECKS = [
  { env: 'HEYSTEFF_API_KEY', label: 'Key de la API de heysteff' },
  { env: 'HEYSTEFF_WEBHOOK_SECRET', label: 'Secreto del webhook' },
] as const;

/** Página de estado: muestra qué falta configurar, nunca los valores. */
export default function Home() {
  const model = process.env.AI_MODEL?.trim() || DEFAULT_MODEL;
  const needsAnthropic = !model.includes('/');
  const checks = [
    ...CHECKS,
    ...(needsAnthropic ? [{ env: 'ANTHROPIC_API_KEY', label: 'Key de Anthropic' } as const] : []),
  ];
  return (
    <main>
      <h1>Agente de IA de heysteff</h1>
      <p>
        Apunta un webhook de heysteff a <code>/api/webhook</code> con el evento <code>message:received</code>.
        El agente contesta por el mismo canal y deriva a una persona cuando hace falta.
      </p>
      <ul>
        {checks.map((c) => (
          <li key={c.env}>
            {process.env[c.env] ? '✓' : '✗'} {c.label} (<code>{c.env}</code>)
          </li>
        ))}
        <li>Modelo: <code>{model}</code></li>
      </ul>
    </main>
  );
}
