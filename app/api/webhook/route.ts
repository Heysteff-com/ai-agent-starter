import { after } from 'next/server';
import { verifyWebhook, WebhookVerificationError, type MessageWebhookData } from '@heysteff/sdk';
import { handleWebhookEvent } from '@/lib/agent';
import { generateReply } from '@/lib/ai';
import { heysteff } from '@/lib/heysteff';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// El modelo puede tardar: en Vercel, el trabajo de `after` corre dentro de este tope.
export const maxDuration = 60;

/** heysteff espera 10 s; se responde antes para no contar como timeout. */
const ACK_DEADLINE_MS = 8_000;

/**
 * Recibe los avisos de heysteff. Verifica la firma con el cuerpo crudo y
 * contesta al cliente. Responde 200 cuando terminó, 503 si falló (heysteff
 * reintenta) o 200 a los 8 s si sigue trabajando, y termina con `after`.
 */
export async function POST(req: Request): Promise<Response> {
  const secret = process.env.HEYSTEFF_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ error: { code: 'missing_webhook_secret', message: 'Falta HEYSTEFF_WEBHOOK_SECRET.' } }, { status: 500 });
  }

  const payload = await req.text();
  let event;
  try {
    event = await verifyWebhook<MessageWebhookData>({ payload, headers: req.headers, secret });
  } catch (err) {
    if (err instanceof WebhookVerificationError) {
      return Response.json({ error: { code: err.reason, message: err.message } }, { status: 401 });
    }
    throw err;
  }

  const work = handleWebhookEvent(event, { heysteff: heysteff(), reply: generateReply }).then(
    (outcome) => {
      console.info(JSON.stringify({ msg: 'heysteff webhook handled', event_id: event.id, ...outcome }));
      return 'done' as const;
    },
    (err: unknown) => {
      console.error(JSON.stringify({ msg: 'heysteff webhook failed', event_id: event.id, error: (err as Error).message }));
      return 'failed' as const;
    },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<'slow'>((resolve) => {
    timer = setTimeout(() => resolve('slow'), ACK_DEADLINE_MS);
  });
  const result = await Promise.race([work, deadline]);
  clearTimeout(timer);

  // Falló rápido (el modelo o heysteff no respondieron): un 503 hace que
  // heysteff reintente el aviso, y la clave de idempotencia evita que el
  // cliente reciba dos respuestas si el primer intento alcanzó a enviar.
  if (result === 'failed') {
    return Response.json({ error: { code: 'agent_failed', message: 'No se pudo contestar; heysteff va a reintentar.' } }, { status: 503 });
  }
  // Tarda más que el plazo de heysteff: se confirma y se termina con `after`.
  // Si falla después de esto, se pierde esta respuesta (el próximo mensaje del
  // cliente igual se contesta con todo el historial). Para no perder ninguna,
  // pon el evento en una cola con reintentos (ver el README).
  if (result === 'slow') after(() => work);
  return Response.json({ received: true });
}
