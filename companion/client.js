window.__ModuleLoader__.load({
  id: '@icu-bit/dsh-mentor-companion',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const messages = {
      zh: { title: '配对 VS Code', failed: '本机配对服务没有启动。请关闭后重新执行 /mentor。',
        invalid: 'DSH 未返回有效配对码，请关闭后重新执行 /mentor。',
        hint: '在 VS Code 的「连接桌面端」输入框粘贴此码。仅限一次，请勿分享。',
        copy: '复制配对码', copied: '已复制', manual: '请按 Ctrl+C 复制选中的配对码。',
        expired: '配对码已过期，请关闭后重新执行 /mentor。', close: '关闭', seconds: '秒内有效' },
      en: { title: 'Pair VS Code', failed: 'The local pairing service did not start. Close this dialog and run /mentor again.',
        invalid: 'No pairing code returned. Close this dialog and run /mentor again.',
        hint: 'Paste this single-use code into the VS Code pairing field. Keep it private.',
        copy: 'Copy pairing code', copied: 'Copied', manual: 'Press Ctrl+C to copy the selected code.',
        expired: 'The pairing code expired. Close this dialog and run /mentor again.', close: 'Close', seconds: 's remaining' }
    };
    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register('mentorPair', messages));
        const t = ctx.locale.bind('mentorPair');
        const subscribers = new Set();
        const subscribe = fn => { subscribers.add(fn); return () => subscribers.delete(fn); };
        let state = null;
        const publish = next => { state = next; for (const fn of subscribers) fn(); };
        const close = () => publish(null);
        // Observe only the triggering client's result; never replay a session's history.
        ctx.on('command/executed', (_sessionId, name, result) => {
          if (name === 'mentor-stop') return close();
          if (name !== 'mentor') return;
          if (result?.kind !== 'success') return publish({ status: 'failed' });
          const code = result.text?.match(/mentor:\d{4,5}:[a-f0-9]{32}/)?.[0];
          publish(code ? { code, until: Date.now() + 120000 } : { status: 'invalid' });
        });
        function Panel({ item }) {
          const dialog = React.useRef(null);
          const field = React.useRef(null);
          const [feedback, setFeedback] = React.useState('copy');
          const [seconds, setSeconds] = React.useState(120);
          React.useEffect(() => {
            const el = dialog.current;
            el.showModal();
            return () => el.close();
          }, []);
          React.useEffect(() => {
            if (!item.code) return;
            const timer = setInterval(() => {
              const left = Math.ceil((item.until - Date.now()) / 1000);
              if (left <= 0 && state === item) publish({ status: 'expired' });
              else setSeconds(left);
            }, 1000);
            return () => clearInterval(timer);
          }, [item]);
          async function copy() {
            if (Date.now() >= item.until) return;
            try {
              await navigator.clipboard.writeText(item.code);
              setFeedback('copied');
            } catch {
              field.current?.select();
              setFeedback('manual');
            }
          }
          const button = { padding: '7px 12px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 6,
            background: 'var(--dsw-alias-bg-layer-1)', color: 'inherit', cursor: 'pointer', font: 'inherit' };
          return h('dialog', { ref: dialog, onCancel: close, 'aria-labelledby': 'mentor-title', style: {
            pointerEvents: 'auto', margin: 'auto', width: 'min(430px, 90vw)', boxSizing: 'border-box', padding: 20,
            border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, color: 'var(--dsw-alias-label-primary)',
            background: 'var(--dsw-alias-bg-overlay)', fontSize: 14, lineHeight: 1.5
          } },
          h('strong', { id: 'mentor-title', style: { fontSize: 17 } }, t('title')),
          h('p', { role: 'status' }, t(item.status || 'hint')),
          item.code && h('input', { readOnly: true, ref: field, value: item.code, onFocus: e => e.target.select(),
            'aria-label': t('copy'), style: { ...button, width: '100%', boxSizing: 'border-box', font: '13px monospace', cursor: 'text', userSelect: 'text' } }),
          feedback === 'manual' && h('p', { role: 'status' }, t('manual')),
          h('div', { style: { display: 'flex', flexWrap: 'wrap', justifyContent: 'end', alignItems: 'center', gap: 8, marginTop: 16 } },
            item.code && h('span', { style: { marginRight: 'auto', color: 'var(--dsw-alias-label-secondary)' } }, seconds + ' ' + t('seconds')),
            h('button', { type: 'button', onClick: close, style: button }, t('close')),
            item.code && h('button', { type: 'button', onClick: copy,
              style: { ...button, color: 'var(--dsw-alias-label-primary-inverted)', background: 'var(--dsw-alias-button-primary-fill)' } },
              t(feedback === 'copied' ? 'copied' : 'copy'))));
        }
        function Overlay() {
          const item = React.useSyncExternalStore(subscribe, () => state);
          return item ? h(Panel, { item, key: item.until || item.status }) : null;
        }
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: 'mentor.pair' }, Overlay));
      }
    };
  }
});
