/**
 * LocalConnect - Master Unified Startup Script
 * Starts Backend Server (Port 5000) and Android Frontend (Port 3000) concurrently
 */

const { spawn } = require('child_process');
const path = require('path');

console.log('================================================================');
console.log('  🚀 LocalConnect - ಸ್ಥಳೀಯ ಸಂಪರ್ಕ (Bengaluru, Karnataka)');
console.log('  Starting Backend & Android Mobile Web Environment...');
console.log('================================================================');

// 1. Start Backend Server
const backend = spawn(process.execPath, ['server.js'], {
  cwd: path.join(__dirname, 'backend'),
  stdio: 'inherit',
  env: { ...process.env, PORT: '5000' }
});

// 2. Start Frontend Dev Server
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const frontend = spawn(npmCmd, ['run', 'dev', '--', '--host', '0.0.0.0', '--port', '3000'], {
  cwd: path.join(__dirname, 'frontend'),
  stdio: 'inherit'
});

function cleanup() {
  console.log('\nGracefully shutting down LocalConnect services...');
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

