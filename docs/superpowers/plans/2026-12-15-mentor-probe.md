# Read-only mentor probe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Validate the [first technical scenario](../specs/2026-12-15-mentor-v0.1-design.md) with an unsaved `add` selection and a read-only hint.

**Architecture:** The desktop VS Code extension reads a bounded selection, not a disk file. A one-shot DSH process replaces the ordinary agent runner with a text-only model call. Never fall back to an agent or browser session. Test manual use before enabling any automatic requests or project planning.

**Tech Stack:** CommonJS, Node built-ins, VS Code extension host, DSH CLI 0.3.0-rc.2.

---

### 1. Test the selection and timing rules

- [ ] Write `test/mentor.test.js` first. Run `node --test test/mentor.test.js` and observe the missing behavior. Assert the request shape, refusal of sensitive or oversized input, invalidation after edits, quiet mode, debounce and cancellation.
- [ ] Implement `src/mentor.js` and rerun the same suite. The request must be exactly `{language, code, question}`. No file paths or full document fallback.

```js
assert.deepEqual(selection(editor, question), {language: 'python', code: selected, question});
```

### 2. Prove the model boundary

- [ ] Test `bridge/runner.mjs` with a controlled stream, including malformed, tool and incomplete responses. Run `node --test test/bridge.test.js` before and after implementing the runner.
- [ ] Add `src/bridge.js` to launch the CLI with a per-invocation overlay and no workspace shell. Verify startup with no source sent. Fail closed on missing handshake, disconnect, timeout or cancellation.

```js
assert.deepEqual(request.tools, []);
assert.equal(request.messages.length, 1);
```

### 3. Exercise a real editor

- [ ] Add `test/host.js` and `test/run-host.js` for an isolated VS Code profile. Before implementation observe an unavailable extension command or missing activation.
- [ ] Add `package.json` and `src/extension.js`. Select the unsaved function, confirm scope, ask for one hint, reject stale results. Run `node test/run-host.js` without a model and `node test/run-host.js --live` with only the synthetic fixture. Compare both buffers and review the real hint separately.

```js
assert.equal(document.getText(), edited);
assert.equal(readFileSync(file, 'utf8'), saved);
```

- [ ] Record actual support, limitations and reproduction steps in `docs/probe.md`. Run `npm test` and `git diff --cached --check` before committing on the feature branch. No release, profile installation or automatic monitoring in this experiment.
