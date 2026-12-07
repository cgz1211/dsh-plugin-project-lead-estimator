import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const name = 'project-lead-estimator';
export const inject = ['skills'];

// This is a native Harness bundle. Register an optional skill, without
// overriding the host prompt, changing permissions, or making network calls.
export function apply(ctx) {
  const content = readFileSync(new URL('./resources/INSTRUCTIONS.md', import.meta.url), 'utf8');
  ctx.skills.register({
    name: 'project-lead-estimator',
    description: '项目线索估价。收到客户原始需求、项目线索、预算询问、报价复核或“简短回复客户”请求时使用。先给有假设的报价范围，按需拆分，输出可直接转发的简讯。跨境、特殊环境、赶工等仅作为相关时启用的特殊报价因素。',
    whenToUse: '项目大概多少钱、先给报价范围、按需求估价、拆分预算、检查报价、更新报价口径、直接回复客户。',
    source: 'bundled',
    resourceBase: { kind: 'directory', path: fileURLToPath(new URL('./', import.meta.url)) },
    invocation: { modelInvocable: true, userInvocable: true },
    content,
  });
}
