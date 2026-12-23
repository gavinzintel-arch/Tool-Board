/* ---------- board labels: all tool labels on/off, station label ---------- */
const isToolLabel=o=>o.kind==='label'&&!o.station&&o.att&&B.items.some(t=>t.id===o.att&&kindOf(t)==='tool');
function renderLabelUI(){if(!B)return;$('#tlabels').checked=B.items.some(isToolLabel);const st=B.items.find(o=>o.station);$('#ston').checked=!!st;if(document.activeElement!==$('#sttext'))$('#sttext').value=st?st.text:(B.stationText||'')}
function hideToolLabels(){const keep=[],stash=[];for(const o of B.items){if(isToolLabel(o)){const t=B.items.find(x=>x.id===o.att),a=-t.rot*Math.PI/180,dx=o.x-t.x,dy=o.y-t.y;stash.push({...o,_dx:dx*Math.cos(a)-dy*Math.sin(a),_dy:dx*Math.sin(a)+dy*Math.cos(a),_dr:o.rot-t.rot})}else keep.push(o)}B.items=keep;B.stash=(B.stash||[]).filter(o=>!stash.some(q=>q.att===o.att)).concat(stash);sel=-1}
function showToolLabels(){
 const has=new Set(B.items.filter(isToolLabel).map(x=>x.att));
 for(const o of B.stash||[]){const t=B.items.find(x=>x.id===o.att&&kindOf(x)==='tool');if(!t||has.has(t.id))continue;const a=t.rot*Math.PI/180,{_dx,_dy,_dr,...it}=o;it.x=t.x+_dx*Math.cos(a)-_dy*Math.sin(a);it.y=t.y+_dx*Math.sin(a)+_dy*Math.cos(a);it.rot=((t.rot+_dr)%360+360)%360;B.items.push(it)}
 B.stash=[];const A=B.auto||{};
 for(const t of B.items.filter(x=>kindOf(x)==='tool'))if(!B.items.some(x=>isToolLabel(x)&&x.att===t.id))B.items.push(nameLabel(t,{size:A.lsize||+$('#lbsize').value||8,mode:A.lmode||$('#lbmode').value,amt:+$('#lbamt').value||1,fit:true}))}
$('#tlabels').onchange=()=>{if($('#tlabels').checked)showToolLabels();else hideToolLabels();renderSel();boardChanged()};
function addStation(text){const A=B.auto||{},size=A.ssize||Math.max(10,Math.round((+$('#lbsize').value||8)*1.5)),it=stationItem(text,size,A.lmode||$('#lbmode').value,+$('#lbamt').value||1);
 // make room along the top edge, and widen the board if the text is wider than it
 const need=it.size*1.2+4,others=B.items.map(itemBox);const top=others.length?Math.min(...others.map(b=>b.y0)):1e9,dy=B.margin+need-top;
 if(dy>0){for(const o of B.items)o.y+=dy;B.h=Math.ceil(B.h+dy)}
 const lw=labelW(it)+4+2*B.margin;if(lw>B.w){const dx=(lw-B.w)/2;for(const o of B.items)o.x+=dx;B.w=Math.ceil(lw)}
 it.x=B.w/2;B.items.push(it)}
$('#ston').onchange=()=>{const st=B.items.find(o=>o.station);
 if($('#ston').checked){if(!st)addStation($('#sttext').value.trim()||B.stationText||(B.auto&&B.auto.source)||B.name)}
 else if(st){B.stationText=st.text;B.items=B.items.filter(o=>o!==st);sel=-1}
 renderBoardUI();boardChanged()};
$('#sttext').oninput=()=>{const v=$('#sttext').value,st=B.items.find(o=>o.station);B.stationText=v;if(st){st.text=v;if(B.items[sel]===st)$('#stext').value=v;boardChanged('station')}};

