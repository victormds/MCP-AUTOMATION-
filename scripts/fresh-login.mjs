// npm run login:fresh: logs in as a new, untrusted browser would. Mi Claro then
// asks for device validation: an SMS code is sent and a window asks for it.
// The new session (trusted again) is saved for the next runs.
import { spawnSync } from 'node:child_process';

const result = spawnSync('npx', ['playwright', 'test', '--project=setup', '--reporter=list'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, FRESH_LOGIN: '1' },
});
process.exit(result.status ?? 1);
