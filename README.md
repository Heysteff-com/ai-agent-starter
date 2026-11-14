# Agente de IA con heysteff

Un servidor mínimo (Next.js) que contesta a tus clientes por **WhatsApp, Instagram, Messenger, SMS y correo** con un modelo de IA. Recibe el webhook `message:received` de heysteff, responde por el mismo canal con `POST /v1/messages` y, cuando hace falta, deriva la conversación a una persona con `POST /v1/conversations/{id}/escalate`.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fheysteff-com%2Fai-agent-starter&env=HEYSTEFF_API_KEY,HEYSTEFF_WEBHOOK_SECRET,ANTHROPIC_API_KEY&envDescription=Key%20de%20heysteff%2C%20secreto%20del%20webhook%20y%20key%20de%20Anthropic&envLink=https%3A%2F%2Fdevelopers.heysteff.com%2Fconsole%2F&project-name=heysteff-agent&repository-name=heysteff-agent)

## Cómo funciona

1. heysteff manda `message:received` a `https://<tu-dominio>/api/webhook`. La ruta verifica la firma con el cuerpo crudo.
2. El agente lee la conversación. Si el bot está pausado (alguien del equipo la tomó, o la está atendiendo un flujo), no contesta.
3. Si el cliente mandó varios mensajes seguidos, contesta una sola vez, al último, con todo el contexto. Lo vuelve a revisar justo antes de enviar: si llegó otro mensaje mientras el modelo pensaba, la respuesta la da ese aviso.
4. El modelo responde. Si decide que hace falta una persona, llama a la herramienta `escalate_to_human`: heysteff abre la escalación y pausa el bot.
5. La ruta responde 200 al terminar. Si algo falló (el modelo, la red), responde 503 y heysteff reintenta el aviso. Si a los 8 segundos sigue trabajando, responde 200 igual (heysteff espera 10) y termina con `after`: un fallo después de ese punto no se reintenta. Si no puedes perder ninguna respuesta, guarda el evento en una cola con reintentos (Vercel Queues, Inngest, BullMQ) y procésalo desde ahí.
6. La respuesta sale por el mismo canal y número. Va en texto plano (WhatsApp e Instagram muestran el markdown tal cual) y con una clave de idempotencia por mensaje: si heysteff reintenta el aviso, el cliente no recibe dos respuestas.

## Empezar

```bash
npm create heysteff@latest mi-agente -- --template agent
cd mi-agente
npm run dev
```

| Variable | Para qué |
| --- | --- |
| `HEYSTEFF_API_KEY` | Key de la API. Permisos: `conversations:read`, `conversations:write` y `messages:write`. |
| `HEYSTEFF_WEBHOOK_SECRET` | El secreto `whsec_…` del webhook. heysteff lo muestra una sola vez al crearlo. |
| `ANTHROPIC_API_KEY` | Key de Anthropic, para Claude. |
| `AI_MODEL` | Opcional. Por defecto `claude-opus-5-5`. Acepta otro modelo de Claude (`claude-sonnet-5-5`, `claude-haiku-5-5`) o `proveedor/modelo` del [AI Gateway de Vercel](https://vercel.com/docs/ai-gateway) (con `AI_GATEWAY_API_KEY`). |
| `AGENT_INSTRUCTIONS` | Opcional. Lo que el agente sabe de tu negocio: horarios, precios, políticas, tono. |

Crea el webhook en la consola de developers o con la CLI:

```bash
heysteff webhooks create --url https://<tu-dominio>/api/webhook --event message:received
```

Para probar en tu máquina, expón el puerto 3000 con un túnel (por ejemplo `cloudflared tunnel --url http://localhost:3000`) y usa esa URL. Con una key de prueba (`sk_test_…`) todo queda en el sandbox.

## Desplegar

- **Vercel:** el botón de arriba, o importa tu repositorio y define las variables. La ruta del webhook tiene `maxDuration = 60`.
- **Railway:** crea un proyecto con "Deploy from GitHub repo" desde tu copia de [heysteff-com/ai-agent-starter](https://github.com/heysteff-com/ai-agent-starter) y define las mismas variables. Railway detecta Next.js, corre `npm run build` y `npm start`. Usa el dominio que te asigna en la URL del webhook.

## Personalizar

- `lib/prompt.ts`: las instrucciones del modelo.
- `lib/ai.ts`: el modelo y la herramienta para derivar. Agrega aquí tus herramientas (buscar un pedido, ver stock…).
- `lib/agent.ts`: cuándo contestar y cuándo no.

## English

A minimal server that answers your customers on **WhatsApp, Instagram, Messenger, SMS and email** with an AI model. It verifies heysteff's signed `message:received` webhook, replies on the same channel with `POST /v1/messages`, respects `bot_paused` (a person took the conversation), and hands off to a human with `POST /v1/conversations/{id}/escalate` when the model calls the `escalate_to_human` tool. Replies are sent as plain text, never markdown. Defaults to Claude (`claude-opus-5-5`); change it with `AI_MODEL`.

Licencia MIT.
