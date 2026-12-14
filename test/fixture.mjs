import assert from 'node:assert/strict';

export const inject = ['llm'];

// Loaded only in the offline test's disposable DSH home. No network access.
export function apply(ctx) {
  ctx.llm.registerAdapter(['mentor-fixture'], {
    providerInfo: id => ({ id, name: 'Offline fixture' }),
    providerRetryPolicy: () => undefined,
    prepareCall: async (provider, id) => ({
      model: { provider, id, name: id },
      async *stream(request) {
        assert.deepEqual(request.tools, []);
        assert.equal(request.messages.length, 1);
        assert.equal(request.messages[0].role, 'user');
        assert.deepEqual(JSON.parse(request.messages[0].content[0].text), {
          language: 'python', code: 'def add(a, b):\n    result = a + b\n',
          question: '为什么调用这个函数拿不到结果？先别给答案。'
        });
        yield { type: 'text-delta', text: 'fixture: ' };
        yield { type: 'text-delta', text: '检查返回值' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      }
    })
  });
}
