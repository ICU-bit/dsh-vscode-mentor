const { connect } = require('node:net');
const { nonce, proof, verify, receive, send } = require('../companion/wire.cjs');

const retry = '配对失败或已过期。请在本机 DSH 重新执行 /mentor。';

async function askDesktop(ticket, input, { signal, confirm }) {
  if (signal?.aborted) return;
  const match = /^mentor:(\d{4,5}):([a-f0-9]{32})$/.exec(ticket.trim());
  if (!match || +match[1] < 1024 || +match[1] > 65535) throw new Error(retry);
  const [, port, key] = match;
  const socket = connect({ host: '127.0.0.1', port: Number(port) });
  const cancel = () => socket.destroy();
  socket.on('error', cancel);
  socket.setTimeout(10000, cancel);
  signal?.addEventListener('abort', cancel, { once: true });
  let error = retry;
  try {
    const hello = nonce();
    send(socket, { hello });
    const { name, challenge, tag } = await receive(socket);
    if (!verify(tag, proof(key, 'host', hello, challenge, name))) throw new Error();
    socket.setTimeout(120000);
    error = '无法确认发送，未提交代码。';
    if (!await confirm(name) || signal?.aborted) return;
    error = retry;
    if (socket.destroyed) throw new Error();
    socket.setTimeout(70000);
    send(socket, { input, tag: proof(key, 'ask', hello, challenge, input) });
    error = '桌面端未完成检查。请核对 DSH 默认模型并重新配对。';
    const reply = await receive(socket);
    if (reply.failure === 'MISSING_CREDENTIAL') error = 'DSH 桌面端默认模型缺少凭据，请在模型设置中检查。';
    if (typeof reply.text !== 'string' || !reply.text.trim()) throw new Error();
    return reply.text;
  } catch {
    if (!signal?.aborted) throw new Error(error);
  } finally {
    signal?.removeEventListener('abort', cancel);
    socket.destroy();
  }
}

module.exports = { askDesktop };
