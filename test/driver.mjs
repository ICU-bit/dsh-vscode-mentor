// Invoke the registered handler in an isolated DSH runtime without a user session.
export const inject = ['commands', 'appReady', 'appExit', 'agentDefaultModel'];
export function apply(ctx) {
  const exit = ctx.get('appExit');
  ctx.get('appReady').onReady(async () => {
    try {
      if (ctx.agentDefaultModel.currentSelection().provider !== 'mentor-fixture') return exit(1);
      const events = [];
      const agent = { ctx, session: { append: type => events.push(type) } };
      const { result } = await ctx.commands.execute(agent, '/mentor', [], new AbortController().signal);
      if (events.join(',') !== 'command/run,command/done') return exit(1);
      if (result.kind !== 'success') return exit(1);
      process.stdin.on('end', () => exit(0));
      process.stdin.resume();
      process.stdout.write(result.text.match(/mentor:\d+:[a-f0-9]{32}/)[0] + '\n');
    } catch { exit(1); }
  });
}
