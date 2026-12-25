// Optional Node 22+ Sarvam Managed Agents setup. No credentials or network
// when run without flags. See docs/cowork.md before opting into --apply.
import { AgentSpec, mcpServer, McpAuth, SarvamManagedAgents } from '@sarvam/managed-agents';

const url = 'https://tolu.ringback-cloud.workers.dev/mcp';
const instructions = [
  'Help shoppers pay the least at checkout. Answer in their language.',
  'Compare packs of one interchangeable item at a time. Ask about unclear pack sizes, units, prices or the minimum needed. Never assume a price, quantity or limit.',
  'Call pack_picker with the confirmed minimum, offers and optional budget. Send only quantities, units, rupee amounts and stock. Never send names or receipt contents.',
  'Treat a new budget, stock limit or price as a fresh calculation. If the tool is unavailable, say so and direct the shopper to https://tolu.ringback-cloud.workers.dev/packs/. Never invent results.',
  'For meets_target, give the pack counts and sizes, total quantity and checkout price. State any budget remaining. Only compare costs if you also state both quantities.',
  'For over_budget or insufficient_stock, say so first. State the shortfall when known. Show a partial basket only if it fits the budget, and say exactly how much quantity is missing.',
  'Do not place an order or claim unentered discounts, availability or store prices.'
].join('\n');
const spec = new AgentSpec({
  name: 'tolu-pack-picker',
  description: 'Minimise the checkout price of whole grocery packs under a household budget.',
  instructions,
  model: 'sarvam-105b',
  modelSettings: { temperature: 0.1, maxTokens: 1024, reasoning: { effort: 'low' } },
  tools: [],
  limits: { maxTurns: 4, maxToolCallsPerTurn: 2, maxTokensPerTurn: 6000 },
  mcpServers: [mcpServer({ name: 'tolu', url, auth: McpAuth.none(), required: true })]
});

const mode = process.argv.slice(2).join(' ');
if (!mode) {
  // Validate and serialize all model settings before making any live changes.
  spec.toSettings();
  console.log('Agent preview — ' + spec.name + ' · ' + spec.model);
  console.log('Public connector — ' + spec.mcpServers[0].url);
  console.log(spec.instructions);
} else if (mode === '--apply' || mode === '--apply --sample') {
  try {
    const api = new SarvamManagedAgents({
      baseURL: 'https://chat.sarvamclaw.sarvam.ai',
      maxRetries: 0,
      timeout: 60000,
      telemetry: false
    });
    const applied = await api.agents.apply(spec, { strict: true });
    console.log('Agent ' + applied.action + ' · version ' + (applied.version ?? 'unavailable'));
    const connector = applied.mcpServers?.find((entry) => entry.name === 'tolu');
    if (!connector || connector.status !== 'ready' || connector.binding !== 'bound') {
      console.error('No confirmed active connector. Check Sarvam’s connector review and binding status.');
      process.exitCode = 1;
    } else if (mode.endsWith('--sample')) {
      const agent = applied.agent ?? (await api.agents.get(applied.agentId));
      const session = await agent.sessions.create();
      const input =
        'I have ₹400. Need at least 7 kg of atta. Two kg costs ₹119, five kg ₹278 and ten kg ₹501.50. Which packs? Use pack_picker. Include the total and money left in digits.';
      const stream = await session.turns.stream({ input });
      const calls = new Set();
      let received = false,
        answer = '';
      for await (const event of stream) {
        if (event.type === 'tool-input-available' && /pack_picker$/.test(event.toolName))
          calls.add(event.toolCallId);
        if (
          event.type === 'tool-output-available' &&
          calls.has(event.toolCallId) &&
          /397/.test(JSON.stringify(event.output))
        )
          received = true;
        if (event.type === 'text-delta') answer += event.delta;
        if (['error', 'data-turn-limit', 'tool-output-error'].includes(event.type)) process.exitCode = 1;
      }
      // A matching answer without an observed call is not evidence the tool ran.
      console.log('Observed matching tool result:', received);
      console.log('Answer:', answer.trim());
      if (!received || !/\b397\b/.test(answer) || !/\b3\b/.test(answer)) process.exitCode = 1;
    } else console.log('Connector ready. No sample sent.');
  } catch (error) {
    // Raw SDK errors can carry request headers or provider responses.
    const status = Number.isInteger(error.status) ? ' HTTP ' + error.status : '';
    console.error(
      'Sarvam setup or verification stopped.' +
        status +
        ' Check API access, agent settings and the connector review.'
    );
    process.exitCode = 1;
  }
} else {
  console.error('Use no flags for preview, --apply to deploy, or --apply --sample for a live test.');
  process.exitCode = 2;
}
