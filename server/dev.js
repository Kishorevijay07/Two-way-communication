import { spawn } from 'node:child_process';
const backend = spawn(process.execPath, ['server/index.js'], { stdio: 'inherit' });
const frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1'], { stdio: 'inherit' });
function stop() { backend.kill(); frontend.kill(); }
backend.on('exit', code => { stop(); process.exitCode = code || 0; });
frontend.on('exit', code => { stop(); process.exitCode = code || 0; });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
