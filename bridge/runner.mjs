import { createInterface } from 'node:readline';
import { hint, MentorError } from '../companion/hint.mjs';

export { hint };

export const inject = ['llm', 'agentDefaultModel', 'appExit'];

async function run(ctx) {
  const route = ctx.agentDefaultModel.currentSelection();
  const input = createInterface({ input: process.stdin });
  process.stdout.write(JSON.stringify({ ready: 'mentor-v1', provider: route.provider, model: route.model }) + '\n');
  for await (const line of input) {
    const text = await hint(ctx.llm, route, JSON.parse(line));
    process.stdout.write(JSON.stringify({ text }) + '\n');
    break;
  }
}

export function apply(ctx) {
  const exit = ctx.get('appExit');
  run(ctx).then(() => exit(0), error => {
    const failure = error instanceof MentorError ? error.message : 'runtime';
    process.stdout.write(JSON.stringify({ failure }) + '\n', () => exit(1));
  });
}
