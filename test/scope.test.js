const test=require('node:test');
const assert=require('node:assert/strict');
const {approved,observed,header,scopeHeader,scopeSample,compare,report}=require('../audit.js');
const none=header+'\nEMPTY';
const one=header+'\nS-01\tU-B\t查看';
const scope=(state='有授权') => scopeHeader+'\nS-01\t'+state;

test('store scope catches what permission deltas miss',()=>{
  assert.equal(require('node:fs').readFileSync(require('node:path').join(__dirname,'../examples/scope.tsv'),'utf8').trimEnd(),scopeSample);
  const r=compare(approved,observed,scopeSample);
  assert.deepEqual([r.extra,r.missing,r.scope.count,r.scope.issues.length],[2,2,5,2]);
  assert.match(report(r),/S-03：实际清单未见授权/);
  assert.match(report(r),/S-04：两份清单均未见授权/);
  assert.equal(compare(approved,approved,scopeSample).scope.issues.length,1);
});
test('an intentional empty store is not an omission, unknown stores are flagged',()=>{
  assert.deepEqual(compare(none,none,scope('无授权')).scope.issues,[]);
  assert.match(compare(one,one,scope('无授权')).scope.issues[0],/均存在授权/);
  assert.match(compare(none,one,scope()).scope.issues[0],/批准清单未见授权/);
  assert.match(compare(one,none,scope().replace('S-01','S-02')).scope.issues[0],/范围外店铺/);
  assert.deepEqual(compare(one,one,'\uFEFF'+scope().replaceAll('\n','\r\n')).scope.issues,[]);
});
test('an optional empty or repeated scope is not silently skipped',()=>{
  assert.equal(compare(one,one).scope,null);
  for(const s of ['',scopeHeader,scope()+'\nS-01\t无授权',scope('其他'),scope().replace('S-01','foo')]) assert.throws(()=>compare(one,one,s),/范围表/);
});
