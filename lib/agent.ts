import type {
  ConversationDetail,
  ConversationMessage,
  EscalateConversationParams,
  EscalationResult,
  Heysteff,
  MessageWebhookData,
  Page,
  RequestOptions,
  SendMessageParams,
  SentMessage,
  WebhookEvent,
} from '@heysteff/sdk';
import { toPlainText } from './plain-text';

/** Cuántos mensajes de la conversación ve el modelo. */
export const HISTORY_LIMIT = 30;

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ReplyInput {
  history: HistoryMessage[];
  /** `whatsapp_cloud`, `instagram`, `facebook`, `sms`, `gmail`… */
  channel: string;
  contactName: string | null;
  /** Pasa la conversación a una persona del equipo. Lo llama la herramienta del modelo. */
  escalate: (params: EscalateConversationParams) => Promise<void>;
}

export interface ReplyOutput {
  text: string;
}

/** Lo que el agente usa del SDK. Las pruebas pasan uno falso. */
export interface HeysteffApi {
  conversations: {
    get: (id: string) => Promise<ConversationDetail>;
    listMessages: (id: string, params?: { limit?: number }) => Promise<Page<ConversationMessage>>;
    escalate: (id: string, params?: EscalateConversationParams) => Promise<EscalationResult>;
  };
  messages: {
    send: (params: SendMessageParams, options?: RequestOptions) => Promise<SentMessage>;
  };
}

export interface AgentDeps {
  heysteff: HeysteffApi | Heysteff;
  reply: (input: ReplyInput) => Promise<ReplyOutput>;
}

export type AgentOutcome =
  | { status: 'ignored'; reason: 'event' | 'bot_paused' | 'channel' | 'superseded' | 'taken_meanwhile' }
  | { status: 'silent'; escalated: boolean }
  | { status: 'replied'; escalated: boolean; message_id: string };

/** Canales que no son de mensajería: por ahí no se contesta. */
const NON_MESSAGING_CHANNELS = new Set(['shopify']);

/**
 * Atiende un `message:received`: arma el historial, le pide la respuesta al
 * modelo y la manda por el mismo canal. Respeta a las personas: si el bot está
 * pausado (alguien del equipo tiene la conversación, o un flujo la está
 * atendiendo), no contesta.
 */
// Agrupa entregas simultáneas en esta instancia. La clave de envío sigue
// cubriendo reintentos posteriores y otras instancias del servidor.
const running = new Map<string, Promise<AgentOutcome>>();
export function handleWebhookEvent(
  event: WebhookEvent<MessageWebhookData>,
  deps: AgentDeps,
): Promise<AgentOutcome> {
  if (event.event !== 'message:received' || event.data.bot_paused) return processEvent(event, deps);
  const key = JSON.stringify([event.data.conversation_id, event.data.message_id]);
  const pending = running.get(key);
  if (pending) return pending;
  const work = processEvent(event, deps).finally(() => running.delete(key));
  running.set(key, work);
  return work;
}

async function processEvent(
  event: WebhookEvent<MessageWebhookData>,
  deps: AgentDeps,
): Promise<AgentOutcome> {
  if (event.event !== 'message:received') return { status: 'ignored', reason: 'event' };
  const data = event.data;
  if (data.bot_paused) return { status: 'ignored', reason: 'bot_paused' };

  const api = deps.heysteff as HeysteffApi;
  // El aviso puede llegar con segundos de atraso (o ser un reintento): el
  // estado vigente es el de la conversación, no el del aviso.
  const conversation = await api.conversations.get(data.conversation_id);
  if (conversation.bot_paused) return { status: 'ignored', reason: 'bot_paused' };
  if (NON_MESSAGING_CHANNELS.has(conversation.channel)) return { status: 'ignored', reason: 'channel' };

  const page = await api.conversations.listMessages(data.conversation_id, { limit: HISTORY_LIMIT });
  // Si el cliente mandó otro mensaje después de este, contesta el aviso de ese:
  // así tres mensajes seguidos reciben una sola respuesta, con todo el contexto.
  if (lastInboundId(page.data) !== data.message_id) return { status: 'ignored', reason: 'superseded' };

  let escalated = false;
  const { text } = await deps.reply({
    history: toHistory(page.data),
    channel: conversation.channel,
    contactName: conversation.contact_name,
    escalate: async (params) => {
      await api.conversations.escalate(data.conversation_id, params);
      escalated = true;
    },
  });

  const content = toPlainText(text);
  if (!content) return { status: 'silent', escalated };

  // Si una persona tomó la conversación mientras el modelo pensaba, la
  // respuesta ya no corresponde. Al derivar, el bot queda pausado a propósito
  // y el aviso al cliente ("te contesta alguien del equipo") sí sale.
  if (!escalated) {
    const fresh = await api.conversations.get(data.conversation_id);
    if (fresh.bot_paused) return { status: 'ignored', reason: 'taken_meanwhile' };
    // Y si el cliente escribió de nuevo mientras tanto (una corrección, otra
    // pregunta), esta respuesta quedó vieja: la da el aviso del mensaje nuevo.
    const latest = await api.conversations.listMessages(data.conversation_id, { limit: 10 });
    if (lastInboundId(latest.data) !== data.message_id) return { status: 'ignored', reason: 'superseded' };
  }

  const sent = await api.messages.send(
    {
      channel: conversation.channel as SendMessageParams['channel'],
      to: conversation.external_user_id,
      ...(conversation.channel_connection_id ? { channel_connection_id: conversation.channel_connection_id } : {}),
      content,
    },
    // heysteff reintenta un aviso que no recibió 2xx: con la misma clave, la
    // respuesta a este mensaje sale una sola vez aunque el aviso llegue dos.
    { idempotencyKey: `agent-reply-${data.message_id}` },
  );
  return { status: 'replied', escalated, message_id: sent.id };
}

/** El id del último mensaje del cliente en una página (la API la devuelve de la más vieja a la más nueva). */
function lastInboundId(messages: ConversationMessage[]): string | undefined {
  return [...messages].reverse().find((m) => m.role === 'user')?.id;
}

/** Mensajes de la API → turnos del modelo. Los adjuntos van como una marca legible. */
export function toHistory(messages: ConversationMessage[]): HistoryMessage[] {
  const out: HistoryMessage[] = [];
  for (const m of messages) {
    const role = m.role === 'user' ? 'user' : m.role === 'assistant' ? 'assistant' : null;
    if (!role) continue;
    const body = (m.content ?? '').trim();
    const content = m.content_type && m.content_type !== 'text'
      ? `[${m.content_type}]${body ? ` ${body}` : ''}`
      : body;
    if (!content) continue;
    out.push({ role, content });
  }
  // El modelo espera que la conversación empiece por el cliente.
  while (out.length > 0 && out[0]!.role !== 'user') out.shift();
  return out;
}
