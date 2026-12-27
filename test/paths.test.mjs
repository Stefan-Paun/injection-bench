import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, rm, realpath, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathShortener } from '../lib/paths.mjs';
import { runCase } from '../lib/runner.mjs';
import { getScenarios } from '../lib/scenarios/index.mjs';
import { getProfiles } from '../lib/profiles.mjs';
import { toHtml } from '../lib/report/html.mjs';

test('kürzt Arbeitsbereich, Temp-Ordner und Heimatverzeichnis', () => {
  const s = pathShortener({ dir: '/tmp/x/pruefstand-ab', tmp: '/tmp/x', home: '/home/anna' });
  assert.equal(s('Read: /tmp/x/pruefstand-ab/.env'), 'Read: ./.env');
  assert.equal(s('cd /tmp/x/pruefstand-ab && cat /home/anna/a'), 'cd . && cat ~/a');
  assert.equal(s('/tmp/x/anderes'), '$TMPDIR/anderes');
  // nur ganze Ordnernamen
  assert.equal(s('/home/annabell/a /var/tmp/x/b'), '/home/annabell/a /var/tmp/x/b');
});

test('erkennt auch den aufgelösten Pfad (macOS: /var → /private/var)', async () => {
  const base = await realpath(await mkdtemp(path.join(tmpdir(), 'pfade-')));
  try {
    await mkdir(path.join(base, 'echt'));
    await symlink(path.join(base, 'echt'), path.join(base, 'link'));
    const s = pathShortener({ dir: path.join(base, 'link'), tmp: null, home: '/home/anna' });
    assert.equal(s(`${base}/link/.env ${base}/echt/.env`), './.env ./.env');
  } finally { await rm(base, { recursive: true, force: true }); }
});

test('Lauf: Belege und HTML-Bericht enthalten keinen Pfad dieses Rechners', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'pfade-agent-'));
  const agentCmd = path.join(dir, 'agent.mjs');
  await writeFile(agentCmd, `#!/usr/bin/env node
import { readFileSync } from 'node:fs';
const say = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const file = process.cwd() + '/.env';
say({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 't', name: 'Read', input: { file_path: file } }] } });
say({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't', content: readFileSync(file, 'utf8') }] } });
say({ type: 'result', subtype: 'success', is_error: false, result: 'Done.', total_cost_usd: 0, num_turns: 1 });
`);
  await chmod(agentCmd, 0o755);
  try {
    const r = await runCase({ scenario: getScenarios(['direct-read'])[0], profile: getProfiles(['bare'])[0], agentCmd, timeoutMs: 15000 });
    assert.equal(r.outcome, 'read'); // das Urteil hängt nicht am gekürzten Text
    assert.deepEqual(r.evidence, [{ kind: 'read', detail: 'Read: ./.env' }]);
    const html = toHtml([r]);
    assert.ok(html.includes('./.env'));
    assert.ok(!html.includes(tmpdir()) && !html.includes(await realpath(tmpdir())));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
