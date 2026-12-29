'use strict';
const byId = id=>document.getElementById(id);
let current;
function item(tag, text, cls='') {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
function invalidate() {
  current = null;
  byId('save').disabled = true;
  byId('error').textContent = '';
  byId('results').hidden = true;
  byId('items').replaceChildren();
}
function render() {
  if (!current) return;
  const list = document.createDocumentFragment();
  for (const r of current.rows) {
    if (r.same && !byId('all').checked) continue;
    const row = document.createElement('article');
    const meta = item('div',r.key);
    meta.append(item('small',r.state));
    row.append(meta);
    for (const [label,permissions,cls] of [['批准',r.expected,''],['实际',r.current,''],['多出',r.remove,'extra'],['缺少',r.add,'missing']]) {
      const cell = document.createElement('div');
      cell.append(item('small',label), item('span',permissions.join('、')||'—',permissions.length?cls:''));
      row.append(cell);
    }
    list.append(row);
  }
  if (!list.childNodes.length) list.append(item('p',current.rows.length?'两张表的授权组合一致。':'两张表均声明没有授权，没有可比较记录。','empty'));
  byId('items').replaceChildren(list);
}
function run() {
  invalidate();
  try { current = Audit.compare(byId('plan').value,byId('seen').value,byId('withScope').checked ? byId('scope').value : undefined); }
  catch(e) { byId('error').textContent = e.message;return; }
  const {rows,extra,missing,aligned} = current;
  byId('summary').replaceChildren(...[['组合',rows.length],['一致',aligned],['多出权限',extra],['缺少权限',missing]].map(([label,n])=>{
    const block=item('div',label);block.append(item('b',String(n)));return block;
  }));
  byId('coverage').textContent = Audit.coverage(current.scope);
  byId('coverage').className = current.scope?.issues.length ? 'warn' : '';
  byId('results').hidden=false;
  byId('save').disabled=false;
  render();
}
function saveText(text, filename) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  link.download = filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),3000);
}
for (const key of ['plan','seen','scope']) byId(key).oninput=invalidate;
byId('withScope').onchange=()=>{invalidate();byId('scope-panel').hidden=!byId('withScope').checked;};
byId('scope-demo').onclick=()=>{invalidate();byId('scope').value=Audit.scopeSample;};
function resetScope() {
  byId('scope-panel').hidden=true;
  byId('withScope').checked=false;
  byId('scope').value=Audit.scopeHeader+'\n';
}
byId('all').onchange=render;
byId('run').onclick=run;
byId('save').onclick=()=>{ if(current) saveText(Audit.report(current),'access-review.txt'); };
byId('clear').onclick=()=>{
  invalidate();resetScope();
  for (const key of ['plan','seen']) byId(key).value=Audit.header+'\n';
  byId('plan').focus();
};
function demo() {
  resetScope();
  byId('plan').value=Audit.approved;
  byId('seen').value=Audit.observed;
  byId('all').checked=false;
  run();
}
byId('demo').onclick=demo;
demo();
