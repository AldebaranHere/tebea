// A static server for a build folder, gzipping like the real host does. Used by the Lighthouse
// check, the smoke test and the browser tests (web/e2e).
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { createGzip } from 'node:zlib';

const TYPES = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.webmanifest': 'application/manifest+json; charset=utf-8',
	'.wasm': 'application/wasm',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.webp': 'image/webp',
	'.woff2': 'font/woff2',
	'.txt': 'text/plain',
	'.xml': 'application/xml; charset=utf-8'
};

/** Starts the server on `port` (a free port if it is 0). Returns `{ origin, close }`. */
export async function serveBuild(dir, port = 0) {
	const buildDir = resolve(dir);
	const rootPrefix = buildDir + sep;
	const server = createServer((req, res) => {
		let decoded;
		try {
			decoded = decodeURIComponent((req.url ?? '/').split('?')[0]).replaceAll('\\', '/');
		} catch {
			return res.writeHead(400).end();
		}
		if (decoded.split('/').includes('..')) return res.writeHead(403).end();
		let path = normalize('/' + decoded.replace(/^\/+/, ''));
		let file = join(buildDir, path);
		if (!file.startsWith(rootPrefix)) return res.writeHead(403).end();
		// Like the real host: /sandbox is served from sandbox.html, even when a folder of the same name
		// exists (/soal has soal.html and the folder soal/ with its __data.json).
		if (!existsSync(file) || statSync(file).isDirectory()) {
			if (existsSync(`${file}.html`)) file = `${file}.html`;
			else if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
		}
		if (!existsSync(file)) return res.writeHead(404).end();
		const type = TYPES[extname(file)] ?? 'application/octet-stream';
		res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip' });
		createReadStream(file).pipe(createGzip()).pipe(res);
	});
	await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
	return {
		origin: `http://127.0.0.1:${server.address().port}`,
		close: () => server.close()
	};
}
