import { anthropic } from '@ai-sdk/anthropic';
import { generateText, isStepCount, tool, type LanguageModel } from 'ai';
import { z } from 'zod';
import type { ReplyInput, ReplyOutput } from './agent';
import { buildInstructions } from './prompt';

/** Claude por defecto. Cámbialo con AI_MODEL. */
export const DEFAULT_MODEL = 'claude-opus-5-5';

/**
 * `AI_MODEL` acepta un id de Claude (`claude-sonnet-5-5`) o `proveedor/modelo`
 * (`openai/gpt-5`), que el AI SDK resuelve con el AI Gateway de Vercel.
 */
export function resolveModel(id = process.env.AI_MODEL?.trim() || DEFAULT_MODEL): LanguageModel {
  return id.includes('/') ? id : anthropic(id);
}

/** Pide la respuesta al modelo. La herramienta escalate_to_human deriva la conversación. */
export async function generateReply(input: ReplyInput): Promise<ReplyOutput> {
  const result = await generateText({
    model: resolveModel(),
    instructions: buildInstructions(input),
    messages: input.history,
    tools: {
      escalate_to_human: tool({
        description: 'Pasa la conversación a una persona del equipo y pausa al asistente. Úsala cuando el cliente lo pide o cuando no puedes resolver lo que necesita.',
        inputSchema: z.object({
          reason: z.string().min(1).max(300).describe('Por qué necesita a una persona, en una frase.'),
          urgency: z.enum(['high', 'medium', 'low']).describe('high: cliente molesto o un pago/pedido en riesgo; low: una consulta que puede esperar.'),
        }),
        execute: async ({ reason, urgency }) => {
          await input.escalate({ reason, urgency });
          return { escalated: true };
        },
      }),
    },
    // Una vuelta para derivar y otra para despedirse.
    stopWhen: isStepCount(3),
  });
  return { text: result.text };
}
