const { test } = require('node:test');
const assert = require('node:assert/strict');
const { handleWebhookEvent } = require('../.test-build/agent.js');
const event = { event: 'message:received', data: { conversation_id: 'c1', message_id: 'm1' } };
function fixture() {
  const calls = [];
  const conversation = { channel: 'sms', bot_paused: false };
  const deps = {
    heysteff: {
      conversations: { get: async () => conversation, listMessages: async () => ({ data: [{ id: 'm1', role: 'user', content: 'Hola' }] }) },
      messages: { send: async (_, opts) => { calls.push(opts.idempotencyKey); return { id: 'out' }; } },
    },
    reply: async () => { calls.push('modelo'); return { text: 'Hola' }; },
  };
  return { calls, deps, conversation };
}
test('dos avisos simultáneos consumen una respuesta y un solo envío', async () => {
  const { deps, calls } = fixture();
  await Promise.all([handleWebhookEvent(event, deps), handleWebhookEvent(event, deps)]);
  assert.deepEqual(calls, ['modelo', 'agent-reply-m1']);
});
test('un error libera el reintento y se respeta la intervención humana', async () => {
  const { deps, conversation, calls } = fixture();
  deps.reply = async () => { throw new Error('temporal'); };
  await assert.rejects(handleWebhookEvent(event, deps), /temporal/);
  deps.reply = async () => { conversation.bot_paused = true; return { text: 'Hola' }; };
  assert.equal((await handleWebhookEvent(event, deps)).reason, 'taken_meanwhile');
  assert.deepEqual(calls, []);
});
