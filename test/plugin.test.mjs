import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { name, inject, apply } from '../index.js';

test('native skill registration has supported identity, invocation policy and resolvable resources', () => {
  const calls = [];
  apply({ skills: { register(value) { calls.push(value); return () => {}; } } });
  assert.equal(name, 'project-lead-estimator');
  assert.deepEqual(inject, ['skills']);
  assert.equal(calls.length, 1);
  const s = calls[0];
  assert.match(s.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  assert.ok(s.description.length < 500);
  assert.deepEqual(s.invocation, { modelInvocable: true, userInvocable: true });
  assert.equal(s.resourceBase.kind, 'directory');
  assert.ok(s.content.includes('跨境是特殊报价因素'));
  for (const rel of ['resources/estimating.md','resources/client-copy.md','resources/special-factors.md','resources/math-input.md','scripts/quote-math.mjs','examples/australia-factory.json']) {
    assert.ok(existsSync(new URL(`../${rel}`, import.meta.url)), `Missing resource: ${rel}`);
  }
  assert.equal(s.resourceBase.path, fileURLToPath(new URL('../', import.meta.url)));
});

test('native bundle entry and patch names agree, with no installation hooks or dependencies', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.main, './index.js');
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml');
  assert.ok(patch.includes(`name: ${pkg.name}`));
  for (const key of ['preinstall','install','postinstall','prepare']) assert.equal(pkg.scripts?.[key], undefined);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.peerDependencies, undefined);
});
