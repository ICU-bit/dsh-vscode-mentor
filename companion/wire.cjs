const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');

const nonce = () => randomBytes(16).toString('hex');
function proof(key, ...fields) {
  return createHmac('sha256', key).update(JSON.stringify(fields)).digest('hex');
}
function verify(tag, expected) {
  return typeof tag === 'string' && /^[0-9a-f]{64}$/.test(tag) &&
    timingSafeEqual(Buffer.from(tag), Buffer.from(expected));
}

// Strict turn taking: each peer sends one bounded JSON frame, then waits.
function receive(socket) {
  return new Promise((resolve, reject) => {
    let data = '';
    function done(value) {
      socket.off('data', read);
      socket.off('close', closed);
      if (value) resolve(value);
      else reject(new Error('Connection closed or invalid frame'));
    }
    const closed = () => done();
    function read(chunk) {
      data += chunk;
      if (data.length > 32768) return done();
      if (data.endsWith('\n')) {
        try { done(JSON.parse(data)); } catch { done(); }
      }
    }
    if (socket.destroyed) return done();
    socket.setEncoding('utf8');
    socket.on('data', read);
    socket.once('close', closed);
  });
}
const send = (socket, value) => socket.write(JSON.stringify(value) + '\n');
module.exports = { nonce, proof, verify, receive, send };
