const test = require('node:test');
const assert = require('node:assert/strict');
const {header, approved, observed, compare, report} = require('../audit.js');
const wrap = r=>header+'\n'+r;
const empty = wrap('EMPTY');
const one = wrap('S-A\tU-1\t查看,管理');

test('example covers a stale member, a role change and a missing assignment',()=>{
  for (const [name,data] of Object.entries({approved,observed})) {
    const file = require('node:path').join(__dirname,'../examples/'+name+'.tsv');
    assert.equal(require('node:fs').readFileSync(file,'utf8').trimEnd(),data);
  }
  const x = compare(approved,observed);
  assert.deepEqual([x.rows.length,x.extra,x.missing,x.aligned],[5,2,2,2]);
  assert.deepEqual(x.rows[1].remove,['发布']);
  assert.deepEqual(x.rows[1].add,['编辑']);
  assert.match(report(x),/S-01\/U-A \| 计划外成员/);
});
test('row order, action order, Chinese commas and BOM do not affect results',()=>{
  const x = compare(one,'\uFEFF'+wrap('S-A\tU-1\t管理，查看').replaceAll('\n','\r\n'));
  assert.equal(x.aligned,1);
  assert.equal(compare(approved,approved).missing,0);
});
test('an explicit empty list differs from missing input; comparisons are directional',()=>{
  assert.equal(compare(empty,empty).rows.length,0);
  assert.equal(compare(empty,one).extra,2);
  assert.equal(compare(one,empty).missing,2);
  for(const bad of ['',header,one+'\nEMPTY',empty+'\nEMPTY',one+'\nS-A\tU-1\t查看']) assert.throws(()=>compare(bad,empty));
});
test('no implicit hierarchy between permissions',()=>{
  const x=compare(wrap('S-3\tU-Q\t查看'),wrap('S-3\tU-Q\t管理'));
  assert.deepEqual([x.extra,x.missing],[1,1]);
});
test('refuse emails, malformed aliases, duplicate actions and unknown permissions',()=>{
  for (const bad of ['S-01\tU-A@example.invalid\t查看','S-01\tU-B\t编辑,编辑','1\t2\t查看','S-A\tU-B\t审批','S-A\tU-B\t查看\t备注']) {
    assert.throws(()=>compare(empty,wrap(bad)),/实际清单/);
  }
});
