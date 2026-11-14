# AI agent with heysteff

A minimal Next.js server that answers your customers with an AI model, with **the same code for WhatsApp, Instagram, Messenger, SMS and email**. It receives heysteff's `message:received` webhook, replies on the same channel with `POST /v1/messages` and, when needed, hands the conversation to a person with `POST /v1/conversations/{id}/escalate`.

[Español](./README.md) · [Docs](https://developers.heysteff.com/en/docs/bring-your-own-ai) · [GitHub](https://github.com/heysteff-com/ai-agent-starter)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fheysteff-com%2Fai-agent-starter&env=HEYSTEFF_API_KEY,HEYSTEFF_WEBHOOK_SECRET,ANTHROPIC_API_KEY&envDescription=heysteff%20key%2C%20webhook%20secret%20and%20Anthropic%20key&envLink=https%3A%2F%2Fdevelopers.heysteff.com%2Fconsole%2F&project-name=heysteff-agent&repository-name=heysteff-agent)

## How it works

1. heysteff sends `message:received` to `https://<your-domain>/api/webhook`. The route verifies the signature against the raw body.
2. The agent reads the conversation. If the bot is paused (someone on the team took it, or a flow is handling it), it does not answer.
3. If the customer sent several messages in a row, it answers once, to the last one, with the full context. It checks again right before sending: if another message arrived while the model was thinking, that delivery gives the answer.
4. The model replies. If it decides a person is needed, it calls the `escalate_to_human` tool: heysteff opens the escalation and pauses the bot.
5. The route answers 200 when done. If something failed (the model, the network), it answers 503 and heysteff retries the delivery. If it is still working after 8 seconds, it answers 200 anyway (heysteff waits 10) and finishes with `after`: a failure after that point is not retried. If you cannot lose any reply, put the event in a queue with retries (Vercel Queues, Inngest, BullMQ) and process it from there.
6. The reply goes out on the same channel and number, as plain text (WhatsApp and Instagram show markdown literally) and with one idempotency key per message: if heysteff retries the delivery, the customer does not get two replies.

## Requirements

- An account at [developers.heysteff.com](https://developers.heysteff.com/console/register?lang=en) (Developer Free costs nothing).
- An API key created in [the console](https://developers.heysteff.com/console/) → API keys with `conversations:read`, `conversations:write` and `messages:write`. A test key (`sk_test_…`) has them and only answers in the [sandbox](https://developers.heysteff.com/en/docs/sandbox).
- The `whsec_…` secret of a webhook for the `message:received` event (or the one you pass to `heysteff listen` to test locally).
- An [Anthropic](https://console.anthropic.com/) key for Claude (or a Vercel AI Gateway key for another model).
- Node 20 or newer.

## Quickstart

1. Create the project:

   ```bash
   npm create heysteff@latest my-agent -- --template agent
   cd my-agent
   ```

   Or by hand: clone [this repo](https://github.com/heysteff-com/ai-agent-starter), copy `.env.example` to `.env.local` and run `npm install`.

2. Fill in `.env.local`:

   ```bash
   HEYSTEFF_API_KEY=<YOUR_API_KEY>
   HEYSTEFF_WEBHOOK_SECRET=<YOUR_WHSEC>
   ANTHROPIC_API_KEY=<YOUR_ANTHROPIC_KEY>
   AGENT_INSTRUCTIONS="We are open 9 to 6. We ship within 48 hours."
   ```

3. Join the sandbox with your WhatsApp: in the console, under Developers, there is a code (`DEV-…`) and a button that opens WhatsApp with the message ready. Send it from your phone.

4. Test locally without a tunnel, with an `sk_test_…` key and the [CLI](https://www.npmjs.com/package/@heysteff/cli). In one terminal `npm run dev`; in another:

   ```bash
   heysteff listen --forward-to http://localhost:3000/api/webhook --secret "$HEYSTEFF_WEBHOOK_SECRET"
   ```

   Write from your WhatsApp to the sandbox number: the agent answers.

5. Deploy it (the **Deploy with Vercel** button or Railway, below) and create the production webhook with your domain. Store the secret it shows in `HEYSTEFF_WEBHOOK_SECRET`:

   ```bash
   heysteff webhooks create --url https://<your-domain>/api/webhook --event message:received
   ```

## Usage

| Variable | What for |
| --- | --- |
| `HEYSTEFF_API_KEY` | API key (`sk_live_…` or `sk_test_…`). |
| `HEYSTEFF_WEBHOOK_SECRET` | The webhook's `whsec_…` secret. heysteff shows it only once, when you create it. |
| `ANTHROPIC_API_KEY` | Anthropic key, for Claude. |
| `AI_MODEL` | Optional. Defaults to `claude-opus-5-5`. Accepts another Claude model (`claude-sonnet-5-5`, `claude-haiku-5-5`) or `provider/model` from the [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) (with `AI_GATEWAY_API_KEY`). |
| `AGENT_INSTRUCTIONS` | Optional. What the agent knows about your business: hours, prices, policies, tone. |
| `HEYSTEFF_BASE_URL` | Optional: another heysteff server. |

The default prompt (`lib/prompt.ts`) is in Spanish; translate it if your customers write in another language.

### Customize

- `lib/prompt.ts`: the model's instructions.
- `lib/ai.ts`: the model and the hand-off tool. Add your own tools here (look up an order, check stock…).
- `lib/agent.ts`: when to answer and when not to.

### Deploy

- **Vercel:** the button above, or import your repository and set the variables. The webhook route has `maxDuration = 60`.
- **Railway:** create a project with "Deploy from GitHub repo" from your copy of [heysteff-com/ai-agent-starter](https://github.com/heysteff-com/ai-agent-starter) and set the same variables. Railway detects Next.js and runs `npm run build` and `npm start`. Use the domain it assigns in the webhook URL.

## Set it up with your AI

Copy this text and paste it into Claude Code, Cursor, Codex or ChatGPT:

```text
I want to run the heysteff AI agent (github.com/heysteff-com/ai-agent-starter): a Next.js
server that answers my customers with Claude on WhatsApp, Instagram, Messenger, SMS and
email, and hands off to a person when needed.

Sources of truth (read them before touching code; they win over what you remember):
- https://developers.heysteff.com/AGENTS.md
- https://app.heysteff.com/api/v1/llms-full.txt
- https://developers.heysteff.com/en/docs/bring-your-own-ai
- The template's README.en.md

Steps:
1. Check Node 20+. Create the project with
   npm create heysteff@latest my-agent -- --template agent --yes
   (or clone the repo, copy .env.example to .env.local and run npm install).
2. Make sure .env.local is in .gitignore. I put the values of HEYSTEFF_API_KEY (a test key
   sk_test_ to start), HEYSTEFF_WEBHOOK_SECRET and ANTHROPIC_API_KEY directly in .env.local;
   if they are missing, leave the lines with <YOUR_API_KEY>, <YOUR_WHSEC> and
   <YOUR_ANTHROPIC_KEY>. Do not ask me for those values in the chat.
3. Write what I tell you about my business into AGENT_INSTRUCTIONS (or lib/prompt.ts). Replies
   to customers are plain text, no markdown.
4. Verify locally without a tunnel: run npm run dev and, in another terminal,
   heysteff listen --forward-to http://localhost:3000/api/webhook --secret "$HEYSTEFF_WEBHOOK_SECRET"
   I will write from my WhatsApp joined to the sandbox; check in the logs that the agent replied
   on the same channel. Run npm run typecheck before finishing.
5. For production, deploy with the Deploy with Vercel button (variables in Vercel, never in the
   repo) and show me the command heysteff webhooks create --url https://<my-domain>/api/webhook
   --event message:received so I run it and store the secret.

Safety rules:
- Never write the API key, the webhook secret or the Anthropic key in code, in tracked files,
  in commits, in logs or in this chat.
- Before switching to an sk_live_ key (which answers real people), show me what the agent will
  reply and wait for my confirmation. If you add tools that message other people, confirm the
  recipient and text with me too.
- Do not invent endpoints or SDK methods: if something is not in the sources of truth, ask me.
```

## Links

- Docs: [Bring your own AI](https://developers.heysteff.com/en/docs/bring-your-own-ai) · [Webhooks](https://developers.heysteff.com/en/docs/webhooks) · [Sandbox](https://developers.heysteff.com/en/docs/sandbox)
- npm: [create-heysteff](https://www.npmjs.com/package/create-heysteff) · [@heysteff/sdk](https://www.npmjs.com/package/@heysteff/sdk) · [@heysteff/cli](https://www.npmjs.com/package/@heysteff/cli)
- GitHub: [heysteff-com/ai-agent-starter](https://github.com/heysteff-com/ai-agent-starter)
- License: [MIT](./LICENSE)
