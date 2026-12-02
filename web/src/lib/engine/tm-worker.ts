// The only runtime module allowed to import the Turing WASM package (see eslint.config.js).
import init, * as wasm from './tm-wasm/engine_tm_wasm.js';
import { createTmHandlers, runTm } from './tm-handlers.ts';
import type { CallMessage, ReplyMessage } from './tm-protocol.ts';

const ready = init();
// Mark init rejection as handled so the first call reports a crash cleanly instead of an uncaught rejection.
ready.catch(() => undefined);
const handlers = createTmHandlers(wasm);

self.onmessage = async (event: MessageEvent<CallMessage>) => {
	const { id, method, args } = event.data;
	try {
		await ready;
		self.postMessage({ id, result: runTm(handlers, method, args) } satisfies ReplyMessage);
	} catch {
		// An exception from the engine can be a WASM trap. Close this worker so the client starts a new one.
		self.postMessage({ id, crashed: true } satisfies ReplyMessage);
		self.close();
	}
};
