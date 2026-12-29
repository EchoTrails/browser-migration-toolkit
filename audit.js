// Offline access review: compare anonymous, normalized permission lists only.
const Audit = (() => {
  'use strict';
  const header = '店铺\t成员\t权限';
  const approved = "店铺\t成员\t权限\nS-01\tU-B\t查看,编辑\nS-01\tU-C\t查看\nS-02\tU-D\t查看,发布\nS-03\tU-E\t查看";
  const observed = "店铺\t成员\t权限\nS-01\tU-A\t查看\nS-01\tU-B\t查看,发布\nS-01\tU-C\t查看\nS-02\tU-D\t查看,发布";
  const actions = ['查看','编辑','发布','管理'];
  function parse(text, label) {
    const fail = msg => { throw new Error(label + '：' + msg); };
    if (text.length > 500000) fail('文件过长，请拆分为每份 50 万字符以内。');
    const raw = text.replace(/^\uFEFF/,'').split(/\r?\n/);
    if (raw.shift() !== header) fail('首行应为制表符分开的「店铺、成员、权限」。');
    const data = new Map();
    let empty = false;
    raw.forEach((line,i) => {
      if (!line.trim()) return;
      const prefix = '第 ' + (i+2) + ' 行：';
      if (line.trim() === 'EMPTY' && !empty && !data.size) { empty = true; return; }
      if (empty || line.trim() === 'EMPTY') fail('EMPTY 只能独占表头下唯一的数据行。');
      const parts = line.split('\t').map(x=>x.trim());
      const [shop, member, values] = parts;
      if (parts.length !== 3) fail(prefix+'应为三列。');
      if (!/^S-[A-Z0-9_-]{1,18}$/.test(shop) || !/^U-[A-Z0-9_-]{1,18}$/.test(member)) {
        fail(prefix + '请使用匿名代号，如 S-01 与 U-B。不要输入真实账号。');
      }
      const tokens = values.split(/[,，]/).map(s=>s.trim());
      if (!tokens.every(s => actions.includes(s)) || tokens.length !== new Set(tokens).size) {
        fail(prefix+'权限须为不重复的 查看、编辑、发布、管理，用逗号分开。');
      }
      const key = shop + '/' + member;
      if (data.has(key)) fail(prefix+'同一店铺和成员只能出现一次，请合并权限。');
      data.set(key, new Set(tokens));
    });
    if (!data.size && !empty) fail('未填写数据；确认没有授权时请在表头下一行写 EMPTY。');
    if (data.size > 3000) fail('超过 3000 条，请按相同店铺范围拆分两张表。');
    return data;
  }
  const scopeSample = "店铺\t目标状态\nS-01\t有授权\nS-02\t有授权\nS-03\t有授权\nS-04\t有授权\nS-05\t无授权";
  const scopeHeader = scopeSample.split('\n')[0];
  // Check for stores missing from BOTH lists, independently of role differences.
  function inspectScope(text,plan,actual) {
    if (text === undefined) return null;
    if (text.length > 150000) throw Error('范围表超过 15 万字符。');
    const lines = text.replace(/^\uFEFF/,'').split(/\r?\n/);
    if (lines.shift() !== scopeHeader) throw Error('范围表需含店铺、目标状态两列表头。');
    const target = new Map();
    lines.forEach((line,i)=>{
      if (!line.trim()) return;
      const parts = line.split('\t').map(s=>s.trim());
      const [shop,state] = parts;
      if (parts.length !== 2 || !/^S-[A-Z0-9_-]{1,18}$/.test(shop) || !['有授权','无授权'].includes(state) || target.has(shop)) {
        throw Error('范围表第 '+(i+2)+' 行：检查店铺代号、重复项及目标状态（有授权或无授权）。');
      }
      target.set(shop,state === '有授权');
    });
    if (!target.size || target.size > 3000) throw Error('范围表需要 1–3000 家店。');
    const shops = data => new Set([...data.keys()].map(k=>k.split('/')[0]));
    const expected = shops(plan), seen = shops(actual), issues = [];
    for (const shop of [...new Set([...target.keys(),...expected,...seen])].sort()) {
      const left = expected.has(shop), right = seen.has(shop);
      if (!target.has(shop)) issues.push(shop+'：范围外店铺（'+(left&&right?'两表均有':left?'仅在批准清单':'仅在实际清单')+'）');
      else if (target.get(shop) !== left || target.get(shop) !== right) {
        const where = left === right ? '两份清单均' : left === target.get(shop) ? '实际清单' : '批准清单';
        issues.push(shop+'：'+where+(target.get(shop)?'未见授权，目标为有授权':'存在授权，目标为无授权'));
      }
    }
    return {count:target.size,issues};
  }
  function coverage(scope) {
    if (!scope) return '未核对独立店铺范围。两张表都漏掉的店铺无法识别。';
    return ['范围表 '+scope.count+' 家 · 需核实 '+scope.issues.length+' 家（不计入权限项数）',...scope.issues].join('\n');
  }
  function compare(left, right, scopeText) {
    const plan = parse(left,'批准清单');
    const actual = parse(right,'实际清单');
    const rows = [];
    let extra = 0, missing = 0, aligned = 0;
    const keys = [...new Set([...plan.keys(),...actual.keys()])].sort();
    for (const key of keys) {
      const expected = plan.get(key) || new Set();
      const current = actual.get(key) || new Set();
      const remove = actions.filter(t=>current.has(t) && !expected.has(t));
      const add = actions.filter(t=>expected.has(t) && !current.has(t));
      extra += remove.length; missing += add.length;
      const same = !remove.length && !add.length;
      if (same) aligned++;
      const state = same ? '一致' : !plan.has(key) ? '计划外成员' : !actual.has(key) ? '未见成员' : '权限有差异';
      rows.push({key, state, same, remove, add,
        expected: actions.filter(t=>expected.has(t)), current: actions.filter(t=>current.has(t))});
    }
    return {rows, extra, missing, aligned, scope:inspectScope(scopeText,plan,actual)};
  }
  function report(result) {
    const {extra,missing,aligned,rows} = result;
    return ['迁移授权核对 · 仅对比输入清单',
      '店铺与成员组合 ' + rows.length + '；一致 ' + aligned + '；多出权限 ' + extra + ' 项；缺少权限 ' + missing + ' 项。',
      coverage(result.scope),
      '范围检查仅比较店铺是否出现。请由负责人核实，不要据此自动增删权限。','',
      '店铺/成员 | 结论 | 批准 | 实际 | 多出 | 缺少',
      ...rows.map(r=>[r.key,r.state,...[r.expected,r.current,r.remove,r.add].map(a=>a.join('、')||'—')].join(' | ')), ''].join('\n');
  }
  return {header, approved, observed, scopeHeader, scopeSample, coverage, compare, report};
})();

if (typeof module !== 'undefined') {
  module.exports = Audit;
  if (require.main === module) {
    try {
      if (![4,5].includes(process.argv.length)) throw new Error('用法：node audit.js 批准.tsv 实际.tsv [范围.tsv]');
      const pair = process.argv.slice(2).map(p=>require('node:fs').readFileSync(p,'utf8'));
      const result = Audit.compare(...pair);
      process.stdout.write(Audit.report(result));
      if (result.extra || result.missing || result.scope?.issues.length) process.exitCode = 1;
    } catch (e) { console.error(e.message);process.exitCode = 2; }
  }
}
