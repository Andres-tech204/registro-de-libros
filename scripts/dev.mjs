// Desarrollo: recompila la página (esbuild --watch) y reinicia el servidor (tsx watch) a la vez.
import { spawn } from 'node:child_process';

const children = [
  spawn(process.execPath, ['scripts/build-web.mjs', '--watch'], { stdio: 'inherit' }),
  spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'watch', 'src/server.ts'], { stdio: 'inherit' }),
];

function stopAll(code = 0) {
  for (const child of children) if (child.exitCode === null) child.kill();
  process.exit(code);
}

for (const child of children) child.on('exit', (code) => stopAll(code ?? 0));
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
