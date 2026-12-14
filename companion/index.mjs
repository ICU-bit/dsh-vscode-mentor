import { createServer } from 'node:net';
import { once } from 'node:events';
import wire from './wire.cjs';
import { hint, MentorError } from './hint.mjs';

export const inject = ['commands', 'agentDefaultModel', 'llm'];
const { nonce, proof, verify, receive, send } = wire;

function invitation(ctx) {
  const key = nonce();
  const sockets = new Set();
  let used = false;
  const server = createServer(socket => {
    sockets.add(socket);
    const request = new AbortController();
    socket.once('close', () => { request.abort(); sockets.delete(socket); });
    socket.on('error', () => socket.destroy());
    socket.setTimeout(10000, () => socket.destroy());
    handle(socket, request.signal).catch(() => socket.destroy());
  });
  server.maxConnections = 4;
  const timer = setTimeout(stop, 120000);
  function stop() {
    used = true;
    clearTimeout(timer);
    if (server.listening) server.close();
    for (const socket of sockets) socket.destroy();
  }
  async function handle(socket, signal) {
    const { hello } = await receive(socket);
    if (typeof hello !== 'string' || !/^[a-f0-9]{32}$/.test(hello)) return socket.destroy();
    const route = ctx.agentDefaultModel.currentSelection();
    const name = `${route.provider} / ${route.model}`;
    const challenge = nonce();
    socket.setTimeout(120000);
    send(socket, { name, challenge, tag: proof(key, 'host', hello, challenge, name) });
    const { input, tag } = await receive(socket);
    if (used || !verify(tag, proof(key, 'ask', hello, challenge, input))) return socket.destroy();
    used = true;
    clearTimeout(timer);
    server.close();
    for (const peer of sockets) if (peer !== socket) peer.destroy();
    socket.setTimeout(65000);
    try {
      const text = await hint(ctx.llm, route, input, signal);
      if (!signal.aborted) send(socket, { text });
    } catch (error) {
      if (!signal.aborted) send(socket, { failure: error instanceof MentorError ? error.message : 'runtime' });
    } finally { socket.end(); }
  }
  return { stop, async open() {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    if (used) { server.close(); throw new Error('cancelled'); }
    return `mentor:${server.address().port}:${key}`;
  } };
}

export function apply(ctx) {
  ctx.effect(() => {
    let active;
    const remove = ctx.commands.register({
      name: 'mentor', description: '配对 VS Code 编程陪练一次，/mentor-stop 取消', recordInput: false,
      async handler({ rawInput }) {
        const op = rawInput.trim();
        if (op && op !== 'stop') return { kind: 'error', text: '请使用 /mentor 或 /mentor-stop，不要在命令中粘贴代码。' };
        active?.stop();
        if (op) return { kind: 'success', text: '已关闭配对并取消待处理的提问。' };
        const pending = active = invitation(ctx);
        try {
          const ticket = await pending.open();
          return { kind: 'success', text: `点击展开配对码（仅一次，2 分钟有效，请勿分享）\n${ticket}` };
        } catch {
          pending.stop();
          return { kind: 'error', text: '未能开启本机配对，请重新执行 /mentor。' };
        }
      }
    });
    const removeStop = ctx.commands.register({
      name: 'mentor-stop', description: '取消 VS Code 配对或正在进行的陪练检查', recordInput: false,
      handler() {
        active?.stop();
        return { kind: 'success', text: '已关闭配对并取消待处理的提问。' };
      }
    });
    return () => { active?.stop(); removeStop(); remove(); };
  });
}
