# Agente de IA con heysteff

Un servidor mínimo en Next.js que contesta a tus clientes con un modelo de IA, con **el mismo código para WhatsApp, Instagram, Messenger, SMS y correo**. Recibe el webhook `message:received` de heysteff, responde por el mismo canal con `POST /v1/messages` y, cuando hace falta, deriva la conversación a una persona con `POST /v1/conversations/{id}/escalate`.

[English](./README.en.md) · [Documentación](https://developers.heysteff.com/docs/conecta-tu-ia) · [GitHub](https://github.com/heysteff-com/ai-agent-starter)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fheysteff-com%2Fai-agent-starter&env=HEYSTEFF_API_KEY,HEYSTEFF_WEBHOOK_SECRET,ANTHROPIC_API_KEY&envDescription=Key%20de%20heysteff%2C%20secreto%20del%20webhook%20y%20key%20de%20Anthropic&envLink=https%3A%2F%2Fdevelopers.heysteff.com%2Fconsole%2F&project-name=heysteff-agent&repository-name=heysteff-agent)

## Cómo funciona

1. heysteff manda `message:received` a `https://<tu-dominio>/api/webhook`. La ruta verifica la firma con el cuerpo crudo.
2. El agente lee la conversación. Si el bot está pausado (alguien del equipo la tomó, o la está atendiendo un flujo), no contesta.
3. Si el cliente mandó varios mensajes seguidos, contesta una sola vez, al último, con todo el contexto. Lo vuelve a revisar justo antes de enviar: si llegó otro mensaje mientras el modelo pensaba, la respuesta la da ese aviso.
4. El modelo responde. Si decide que hace falta una persona, llama a la herramienta `escalate_to_human`: heysteff abre la escalación y pausa el bot.
5. La ruta responde 200 al terminar. Si algo falló (el modelo, la red), responde 503 y heysteff reintenta el aviso. Si a los 8 segundos sigue trabajando, responde 200 igual (heysteff espera 10) y termina con `after`: un fallo después de ese punto no se reintenta. Si no puedes perder ninguna respuesta, guarda el evento en una cola con reintentos (Vercel Queues, Inngest, BullMQ) y procésalo desde ahí.
6. La respuesta sale por el mismo canal y número, en texto plano (WhatsApp e Instagram muestran el markdown tal cual) y con una clave de idempotencia por mensaje: si heysteff reintenta el aviso, el cliente no recibe dos respuestas.

## Requisitos

- Una cuenta en [developers.heysteff.com](https://developers.heysteff.com/console/register) (el plan Developer Free es gratis).
- Una API key creada en [la consola](https://developers.heysteff.com/console/) → API keys con `conversations:read`, `conversations:write` y `messages:write`. Una key de prueba (`sk_test_…`) los tiene y contesta solo en el [sandbox](https://developers.heysteff.com/docs/sandbox).
- El secreto `whsec_…` de un webhook con el evento `message:received` (o el de `heysteff listen` para probar en local).
- Una key de [Anthropic](https://console.anthropic.com/) para Claude (o del AI Gateway de Vercel para otro modelo).
- Node 20 o más nuevo.

## Inicio rápido

1. Crea el proyecto:

   ```bash
   npm create heysteff@latest mi-agente -- --template agent
   cd mi-agente
   ```

   O a mano: clona [este repo](https://github.com/heysteff-com/ai-agent-starter), copia `.env.example` a `.env.local` y corre `npm install`.

2. Completa `.env.local`:

   ```bash
   HEYSTEFF_API_KEY=<TU_API_KEY>
   HEYSTEFF_WEBHOOK_SECRET=<TU_WHSEC>
   ANTHROPIC_API_KEY=<TU_KEY_DE_ANTHROPIC>
   AGENT_INSTRUCTIONS="Abrimos de 9 a 18. Despachamos en 48 horas."
   ```

3. Une tu WhatsApp al sandbox: en la consola, en Developers, aparece un código (`DEV-…`) y un botón que abre WhatsApp con el mensaje escrito. Mándalo desde tu teléfono.

4. Pruébalo en local sin túnel, con una key `sk_test_…` y la [CLI](https://www.npmjs.com/package/@heysteff/cli). En una terminal `npm run dev`; en otra:

   ```bash
   heysteff listen --forward-to http://localhost:3000/api/webhook --secret "$HEYSTEFF_WEBHOOK_SECRET"
   ```

   Escribe desde tu WhatsApp al número del sandbox: el agente te contesta.

5. Despliégalo (botón **Deploy with Vercel** o Railway, abajo) y crea el webhook de producción con tu dominio. Guarda el secreto que te muestra en `HEYSTEFF_WEBHOOK_SECRET`:

   ```bash
   heysteff webhooks create --url https://<tu-dominio>/api/webhook --event message:received
   ```

## Uso

| Variable | Para qué |
| --- | --- |
| `HEYSTEFF_API_KEY` | Key de la API (`sk_live_…` o `sk_test_…`). |
| `HEYSTEFF_WEBHOOK_SECRET` | El secreto `whsec_…` del webhook. heysteff lo muestra una sola vez al crearlo. |
| `ANTHROPIC_API_KEY` | Key de Anthropic, para Claude. |
| `AI_MODEL` | Opcional. Por defecto `claude-opus-5-5`. Acepta otro modelo de Claude (`claude-sonnet-5-5`, `claude-haiku-5-5`) o `proveedor/modelo` del [AI Gateway de Vercel](https://vercel.com/docs/ai-gateway) (con `AI_GATEWAY_API_KEY`). |
| `AGENT_INSTRUCTIONS` | Opcional. Lo que el agente sabe de tu negocio: horarios, precios, políticas, tono. |
| `HEYSTEFF_BASE_URL` | Opcional: otro servidor de heysteff. |

### Personalizar

- `lib/prompt.ts`: las instrucciones del modelo.
- `lib/ai.ts`: el modelo y la herramienta para derivar. Agrega aquí tus herramientas (buscar un pedido, ver stock…).
- `lib/agent.ts`: cuándo contestar y cuándo no.

### Desplegar

- **Vercel:** el botón de arriba, o importa tu repositorio y define las variables. La ruta del webhook tiene `maxDuration = 60`.
- **Railway:** crea un proyecto con "Deploy from GitHub repo" desde tu copia de [heysteff-com/ai-agent-starter](https://github.com/heysteff-com/ai-agent-starter) y define las mismas variables. Railway detecta Next.js, corre `npm run build` y `npm start`. Usa el dominio que te asigna en la URL del webhook.

## Configúralo con tu IA

Copia este texto y pégalo en Claude Code, Cursor, Codex o ChatGPT:

```text
Quiero levantar el agente de IA de heysteff (github.com/heysteff-com/ai-agent-starter): un
servidor Next.js que contesta con Claude a mis clientes por WhatsApp, Instagram, Messenger,
SMS y correo, y deriva a una persona cuando hace falta.

Fuentes de verdad (léelas antes de tocar código; ganan sobre lo que recuerdes):
- https://developers.heysteff.com/AGENTS.md
- https://app.heysteff.com/api/v1/llms-full.txt
- https://developers.heysteff.com/docs/conecta-tu-ia
- El README.md de la plantilla

Pasos:
1. Revisa que haya Node 20+. Crea el proyecto con
   npm create heysteff@latest mi-agente -- --template agent --yes
   (o clona el repo, copia .env.example a .env.local y corre npm install).
2. Confirma que .env.local esté en .gitignore. Yo pongo los valores de HEYSTEFF_API_KEY (una
   key de prueba sk_test_ para empezar), HEYSTEFF_WEBHOOK_SECRET y ANTHROPIC_API_KEY
   directamente en .env.local; si faltan, deja las líneas con <TU_API_KEY>, <TU_WHSEC> y
   <TU_KEY_DE_ANTHROPIC>. No me pidas esos valores en el chat.
3. Escribe en AGENT_INSTRUCTIONS (o en lib/prompt.ts) lo que te cuente de mi negocio. Las
   respuestas al cliente van en texto plano, sin markdown.
4. Verifica en local sin túnel: corre npm run dev y, en otra terminal,
   heysteff listen --forward-to http://localhost:3000/api/webhook --secret "$HEYSTEFF_WEBHOOK_SECRET"
   Yo escribo desde mi WhatsApp unido al sandbox; revisa en los logs que el agente contestó
   por el mismo canal. Corre npm run typecheck antes de terminar.
5. Para producción, despliega con el botón Deploy with Vercel (variables en Vercel, nunca en el
   repo) y muéstrame el comando heysteff webhooks create --url https://<mi-dominio>/api/webhook
   --event message:received para que yo lo corra y guarde el secreto.

Reglas de seguridad:
- Nunca escribas la API key, el secreto del webhook ni la key de Anthropic en el código, en
  archivos versionados, en commits, en logs ni en este chat.
- Antes de pasar a una key sk_live_ (que contesta a personas reales), muéstrame qué va a
  responder el agente y espera mi confirmación. Si le agregas herramientas que mandan mensajes
  a otras personas, también confirma destinatario y texto conmigo.
- No inventes endpoints ni métodos del SDK: si algo no está en las fuentes de verdad, pregúntame.
```

## Enlaces

- Documentación: [Conecta tu propia IA](https://developers.heysteff.com/docs/conecta-tu-ia) · [Webhooks](https://developers.heysteff.com/docs/webhooks) · [Sandbox](https://developers.heysteff.com/docs/sandbox)
- npm: [create-heysteff](https://www.npmjs.com/package/create-heysteff) · [@heysteff/sdk](https://www.npmjs.com/package/@heysteff/sdk) · [@heysteff/cli](https://www.npmjs.com/package/@heysteff/cli)
- GitHub: [heysteff-com/ai-agent-starter](https://github.com/heysteff-com/ai-agent-starter)
- Licencia: [MIT](./LICENSE)
