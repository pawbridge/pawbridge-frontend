import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const { scripts } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const lintArgs = scripts.lint.split(' ');
assert.equal(lintArgs.shift(), 'eslint');
assert.equal(lintArgs.shift(), '.');
const lint = source => {
  const result = spawnSync(process.execPath, [
    fileURLToPath(new URL('node_modules/eslint/bin/eslint.js', root)),
    ...lintArgs, '--stdin', '--stdin-filename', 'src/lint-policy-fixture.tsx', '--format', 'json',
  ], { cwd: root, input: source, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.notEqual(result.status, null, 'ESLint must finish normally');
  const [report] = JSON.parse(result.stdout);
  return { status: result.status, report };
};

test('기존 TypeScript 규칙을 따르는 코드는 통과한다', () => {
  const result = lint('export type Valid = { id: number };');
  assert.equal(result.status, 0);
  assert.equal(result.report.errorCount, 0);
  assert.equal(result.report.warningCount, 0);
});

test('any 위반은 0이 아닌 종료 코드로 CI를 실패시킨다', () => {
  const result = lint('export type Invalid = { id: any };');
  assert.equal(result.status, 1);
  assert.ok(result.report.messages.some(message => message.ruleId === '@typescript-eslint/no-explicit-any'));
});

test('오류 없이 Hook 의존성 경고만 있어도 실패한다', () => {
  const result = lint("import { useEffect } from 'react'; export default function Probe({ value }: { value: string }) { useEffect(() => { console.warn(value); }, []); return null; }");
  assert.equal(result.report.errorCount, 0);
  assert.equal(result.report.warningCount, 1);
  assert.equal(result.report.messages[0].ruleId, 'react-hooks/exhaustive-deps');
  assert.equal(result.status, 1);
});

test('운영 코드의 console.log는 실패한다', () => {
  const result = lint('export function probe(value: string) { console.log(value); }');
  assert.equal(result.status, 1);
  assert.ok(result.report.messages.some(message => message.ruleId === 'no-console'));
});

test('칸과 연결되지 않은 이름표는 실패한다', () => {
  const result = lint('export default function Probe() { return <div><label>이름</label><input /></div>; }');
  assert.equal(result.status, 1);
  assert.ok(result.report.messages.some(message => message.ruleId === 'jsx-a11y/label-has-associated-control'));
});

test('이름표를 htmlFor로 연결한 칸은 통과한다', () => {
  const result = lint('export default function Probe() { return <div><label htmlFor="probe-name">이름</label><input id="probe-name" /></div>; }');
  assert.equal(result.status, 0);
  assert.equal(result.report.errorCount, 0);
});

test('키보드로 쓸 수 없는 클릭 요소는 실패한다', () => {
  const result = lint('export default function Probe({ open }: { open: () => void }) { return <div onClick={open}>열기</div>; }');
  assert.equal(result.status, 1);
  assert.ok(result.report.messages.some(message => message.ruleId === 'jsx-a11y/click-events-have-key-events'));
});

test('운영 코드의 lookbehind 정규식은 실패한다', () => {
  // Vite targets safari16; Safari before 16.4 rejects lookbehind when the module loads, so the whole app would not start.
  for (const source of [
    'export const probe = /(?<![0-9])1/;',
    'export const probe = /(?<=a)b/;',
    "export const probe = new RegExp('(?<![0-9])1');",
    "export const probe = RegExp('(?<![0-9])1');",
    'const digit = "[0-9]"; export const probe = new RegExp(`(?<!${digit})1`);',
    'const digit = "[0-9]"; export const probe = RegExp(`${digit}(?<=a)b`);',
  ]) {
    const result = lint(source);
    assert.equal(result.status, 1, source);
    assert.ok(result.report.messages.some(message => message.ruleId === 'no-restricted-syntax'), source);
  }
  for (const source of ['export const probe = /1(?![0-9])/;', 'export const probe = /(?<year>[0-9]{4})/;', 'const digit = "[0-9]"; export const probe = new RegExp(`${digit}(?![0-9])`);']) {
    assert.equal(lint(source).status, 0, source);
  }
});
