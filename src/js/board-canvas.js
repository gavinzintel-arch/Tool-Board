let bScale=1,bOff=[0,0],overlaps=new Set();
const bcv=$('#bcv'),bctx=bcv.getContext('2d');
const drawOrder=()=>B.items.map((it,i)=>i).sort((a,b)=>(kindOf(B.items[a])==='label')-(kindOf(B.items[b])==='label'));
function drawBoard(){
 if(!B||$('#tab-board').hidden)return;
 const box=$('#bstage').clientWidth||600,dpr=window.devicePixelRatio||1,pad=boardView()?28:16;
 const sc=Math.min((box-2*pad)/B.w,560/B.h);bScale=sc;const ch=B.h*sc+2*pad;bOff=[(box-B.w*sc)/2,pad];
 bcv.width=Math.round(box*dpr);bcv.height=Math.round(ch*dpr);bcv.style.height=ch+'px';
 const c=bctx;c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,box,ch);
 c.setTransform(dpr*sc,0,0,dpr*sc,dpr*bOff[0],dpr*bOff[1]);
 c.fillStyle='#ffffff';c.fillRect(0,0,B.w,B.h);c.strokeStyle='#0b0b0b';c.lineWidth=1.5/sc;c.strokeRect(0,0,B.w,B.h);
 c.strokeStyle='rgba(0,0,0,.07)';c.lineWidth=1/sc;c.beginPath();for(let x=10;x<B.w;x+=10){c.moveTo(x,0);c.lineTo(x,B.h)}for(let y=10;y<B.h;y+=10){c.moveTo(0,y);c.lineTo(B.w,y)}c.stroke();
 c.setLineDash([4/sc,4/sc]);c.strokeStyle='rgba(224,72,62,.6)';c.strokeRect(B.margin,B.margin,B.w-2*B.margin,B.h-2*B.margin);c.setLineDash([]);
 $('#bempty').hidden=B.items.length>0;
 for(const i of drawOrder()){const it=B.items[i],k=kindOf(it),p=itemPts(it);
  if(!p.length){c.strokeStyle='#c22f26';c.fillStyle='#c22f26';c.lineWidth=(i===sel?3:1.5)/sc;c.setLineDash([3/sc,3/sc]);c.beginPath();c.arc(it.x,it.y,10/sc,0,7);c.stroke();c.setLineDash([]);c.font=`600 ${12/sc}px Inter,sans-serif`;c.textAlign='center';c.textBaseline='top';c.fillText('Deleted tool',it.x,it.y+13/sc);continue}
  if(k==='label'){c.save();c.translate(it.x,it.y);c.rotate(it.rot*Math.PI/180);c.font=labelFont(it);c.textAlign='center';c.textBaseline='middle';c.fillStyle=it.mode==='raise'?'#0b6b3a':'#555';c.fillText(it.text,0,0);c.restore();
   if(i===sel){c.beginPath();p.forEach((q,n)=>n?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.closePath();c.setLineDash([3/sc,3/sc]);c.lineWidth=1.5/sc;c.strokeStyle='#0b0b0b';c.stroke();c.setLineDash([])}continue}
  c.beginPath();p.forEach((q,n)=>n?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.closePath();
  const bad=overlaps.has(i);c.lineJoin='round';
  if(it.clr>0){c.lineWidth=it.clr*2;c.strokeStyle=bad?'rgba(224,72,62,.6)':'rgba(29,143,85,.45)';c.stroke()}
  c.fillStyle=bad?'rgba(224,72,62,.45)':(k==='hole'?'rgba(29,143,85,.35)':'rgba(184,245,208,.9)');c.fill();
  c.lineWidth=(i===sel?2.5:1.2)/sc;c.strokeStyle=i===sel?'#0b0b0b':'#1d5f3a';c.stroke();
  if(k==='tool'){const s=shapeOf(it);c.save();c.translate(it.x,it.y);c.fillStyle='#0b0b0b';c.font=`600 ${12/sc}px Inter,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText((s?s.name:'missing')+' · '+itemD(it)+' mm',0,0);c.restore()}}
 const plan=bdrag?planT:currentPlan();let info='';
 if(plan&&!plan.fits)info='The print bed is too small for this joint size.';
 else if(plan&&plan.n>1){c.strokeStyle='#1d4ed8';c.lineWidth=1.5/sc;c.setLineDash([6/sc,4/sc]);c.beginPath();for(const x of plan.xs.slice(1,-1)){c.moveTo(x,0);c.lineTo(x,B.h)}for(const y of plan.ys.slice(1,-1)){c.moveTo(0,y);c.lineTo(B.w,y)}c.stroke();c.setLineDash([]);
  c.fillStyle='rgba(29,78,216,.18)';c.strokeStyle='#1d4ed8';for(const t of plan.tabs){const q=tabPoly(t,plan.L,plan.head,plan.neck,0,0);c.beginPath();q.forEach((p,k)=>k?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fill();c.stroke()}
  c.fillStyle='#1d4ed8';c.font=`700 ${15/sc}px Inter,sans-serif`;c.textAlign='left';c.textBaseline='top';
  let big=[0,0];for(let j=0;j<plan.ys.length-1;j++)for(let i=0;i<plan.xs.length-1;i++){c.fillText(tileName(i,j),plan.xs[i]+3,plan.ys[j]+3);const w=plan.xs[i+1]-plan.xs[i]+(i<plan.xs.length-2?plan.L:0),h=plan.ys[j+1]-plan.ys[j]+(j<plan.ys.length-2?plan.L:0);big=[Math.max(big[0],w),Math.max(big[1],h)]}
  info=`Splits into ${plan.xs.length-1} × ${plan.ys.length-1} pieces; the largest is about ${Math.round(big[0])} × ${Math.round(big[1])} mm with its dovetails. Blue lines are the seams.`+(plan.cuts?' A seam passes through a pocket; that is fine to print, or move tools off the blue line to keep them in one piece.':'')+(plan.P.dove&&!plan.tabs.length?' The pieces are too small for dovetails of this size, so they have no joints.':'')}
 else if(plan)info=`Board fits your ${plan.P.w} × ${plan.P.h} mm bed in one piece.`;
 $('#tileinfo').textContent=info;
 c.setTransform(dpr,0,0,dpr,0,0);c.fillStyle=getComputedStyle(document.body).color;c.font='13px Inter,sans-serif';c.textAlign='left';c.textBaseline='alphabetic';c.fillText(`${B.w} × ${B.h} × ${B.t} mm`,bOff[0],ch-2);
 drawRotHandle(c);placeSelCard();
}
function checkOverlap(){
 overlaps=new Set();if(!B||B.items.length<1){updWarn();return}
 const res=Math.min(2,1500/Math.max(B.w,B.h)),w=Math.ceil(B.w*res),h=Math.ceil(B.h*res);
 const cnt=new Uint8Array(w*h),owner=new Int16Array(w*h).fill(-1),oc=document.createElement('canvas');oc.width=w;oc.height=h;const x=oc.getContext('2d',{willReadFrequently:true});
 B.items.forEach((it,i)=>{if(!shapeOf(it))return;const b=itemBox(it),x0=Math.max(0,Math.floor(b.x0*res)-1),y0=Math.max(0,Math.floor(b.y0*res)-1),bw=Math.min(w,Math.ceil(b.x1*res)+1)-x0,bh=Math.min(h,Math.ceil(b.y1*res)+1)-y0;if(bw<1||bh<1)return; // only the part of the board under this tool
  x.setTransform(1,0,0,1,0,0);x.clearRect(x0,y0,bw,bh);x.setTransform(res,0,0,res,0,0);drawPocket(x,it);const d=x.getImageData(x0,y0,bw,bh).data;
  for(let q=0;q<bw*bh;q++)if(d[q*4+3]>127){const k=(y0+(q/bw|0))*w+x0+q%bw;if(cnt[k]&&owner[k]!==i){overlaps.add(i);overlaps.add(owner[k])}cnt[k]=1;owner[k]=i}});
 // scoops are meant to overlap tools
 updWarn();
}
function updWarn(){const m=[];if(overlaps.size)m.push('Red pockets overlap and will merge.');
 const gone=B.items.filter(it=>kindOf(it)==='tool'&&!shapeOf(it)).length;if(gone)m.push(`${gone} tool${gone===1?' was':'s were'} deleted from the library, so ${gone===1?'it has':'they have'} no pocket: remove ${gone===1?'it':'them'}, or restore a backup.`);
 const out=B.items.some(it=>{const b=itemBox(it);return b.x0<B.margin-0.01||b.y0<B.margin-0.01||b.x1>B.w-B.margin+0.01||b.y1>B.h-B.margin+0.01});if(out)m.push('Something sits past the edge margin.');
 const deep=B.items.some(it=>kindOf(it)!=='label'&&it.depth>B.t-1);if(deep)m.push('Some pockets are deeper than the board allows; they will be capped.');
 $('#bwarn').textContent=m.join(' ');$('#bwarn').className=m.length?'warn':'hint'}
function drawPocket(x,it){if(it.kind==='label'){x.save();x.translate(it.x,it.y);x.rotate(it.rot*Math.PI/180);x.font=labelFont(it);x.textAlign='center';x.textBaseline='middle';x.fillStyle='#000';x.fillText(it.text,0,0);x.restore();return}const p=itemPts(it);if(!p.length)return;x.beginPath();p.forEach((q,k)=>k?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]));x.closePath();x.fillStyle='#000';x.fill();if(it.clr>0){x.lineJoin='round';x.lineWidth=it.clr*2;x.strokeStyle='#000';x.stroke()}}
function bPt(e){const r=bcv.getBoundingClientRect();return[(e.clientX-r.left-bOff[0])/bScale,(e.clientY-r.top-bOff[1])/bScale]}
let bdrag=null;
// the item under a point: the topmost one there, else (thin tools are hard to hit) the nearest within slop mm
function hitItem(x,y,slop){const order=drawOrder().reverse();let hit=-1,bd=slop;
 for(const i of order){const it=B.items[i],p=itemPts(it);if(p.length?inPoly(x,y,p):Math.hypot(x-it.x,y-it.y)<=11/bScale)return i;
  for(let k=0,j=p.length-1;k<p.length;j=k++){const ax=p[j][0],ay=p[j][1],dx=p[k][0]-ax,dy=p[k][1]-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(ax+t*dx-x,ay+t*dy-y);if(d<bd){bd=d;hit=i}}}
 return hit}
bcv.addEventListener('pointerdown',e=>{if(!B||e.button>0||bdrag||rdrag)return; // one pointer at a time: a second finger or the right button doesn't grab anything
 const act=document.activeElement;if(act&&act!==bcv&&act.blur)act.blur(); // a value still being typed belongs to the item selected so far
 if(rotDown(e))return;const[x,y]=bPt(e),hit=hitItem(x,y,(e.pointerType==='touch'?12:4)/bScale);
 sel=hit;renderSel();if(hit>=0){const it=B.items[hit];bdrag={id:e.pointerId,it,sx:x,sy:y,ox:it.x,oy:it.y,slack:(e.pointerType==='touch'?7:3)/bScale};bcv.setPointerCapture(e.pointerId)}drawBoard();bcv.focus({preventScroll:true})});
bcv.addEventListener('pointermove',e=>{const g=rdrag||bdrag;if(!g){rotHover(e);return}if(g.id!==e.pointerId)return;if(rdrag){rotMove(e);return}
 const[x,y]=bPt(e),it=g.it;if(!g.moved&&Math.hypot(x-g.sx,y-g.sy)<g.slack)return;g.moved=true; // a tap that wobbles is not a drag
 const on=(v,max)=>Math.max(0,Math.min(max,Math.round(v)));moveItem(it,on(g.ox+x-g.sx,B.w)-it.x,on(g.oy+y-g.sy,B.h)-it.y);drawBoard()}); // the centre stays on the board, so it can always be picked up again
const bEnd=e=>{const g=rdrag||bdrag;if(!g||g.id!==e.pointerId)return;const ch=rdrag||g.moved;bdrag=rdrag=null;if(ch)boardChanged();else drawBoard()};for(const t of['pointerup','pointercancel','lostpointercapture'])bcv.addEventListener(t,bEnd);
bcv.tabIndex=0;
const boardKey=e=>{if(!B||e.ctrlKey||e.metaKey||e.altKey)return;
 if((e.key==='n'||e.key==='N')&&B.items.length&&!bdrag&&!rdrag){e.preventDefault();const n=B.items.length;sel=e.shiftKey?(sel<0?n:sel)-1:sel+1;if(sel<0||sel>=n)sel=e.shiftKey?n-1:0;renderSel();drawBoard();return}
 if(sel<0)return;if(e.key==='Escape'){e.preventDefault();sel=-1;renderSel();drawBoard();return}const it=B.items[sel],st=e.shiftKey?10:1;let h=true;
 if(e.key==='ArrowLeft')moveItem(it,-st,0);else if(e.key==='ArrowRight')moveItem(it,st,0);else if(e.key==='ArrowUp')moveItem(it,0,-st);else if(e.key==='ArrowDown')moveItem(it,0,st);else if(e.key==='r'||e.key==='R')rotateItem(it,e.shiftKey?-90:90);else if(e.key==='['||e.key==='{')rotateItem(it,e.shiftKey?-15:-1);else if(e.key===']'||e.key==='}')rotateItem(it,e.shiftKey?15:1);else if(e.key==='Delete'||e.key==='Backspace')removeSel();else h=false;
 if(h){e.preventDefault();const tag=B.items.includes(it)?'key '+e.key+it.id:'';renderSel();boardChanged(tag);if(sel<0&&e.target!==bcv)bcv.focus({preventScroll:true})}};
bcv.addEventListener('keydown',boardKey);
$('#selcard').addEventListener('keydown',e=>{if(e.key!=='Escape'&&e.target.matches('button'))boardKey(e)}); // the shortcuts keep working after a button in the panel was pressed
function removeSel(){const it=B.items[sel];if(!it)return;B.items=B.items.filter(o=>o!==it&&!(it.id&&o.att===it.id));sel=-1;bdrag=rdrag=null}
const norm180=r=>{r=((r%360)+360)%360;return r>180?r-360:r};
function renderSel(){const it=B&&B.items[sel];$('#selcard').hidden=!it;if(!it)return;const k=kindOf(it),s=shapeOf(it);
 $('#selname').textContent=k==='label'?(it.station?'Station label':'Label'):k==='hole'?(it.kind==='slot'?'Finger slot':'Finger hole'):(s?s.name:'Missing shape');
 document.querySelectorAll('#selcard [data-for]').forEach(el=>el.hidden=!el.dataset.for.split(' ').includes(k));
 const r=norm180(it.rot);$('#srot').value=Math.round(r*10)/10;$('#srotr').value=r;$('#srotv').textContent=(Math.round(r*10)/10)+'°';
 $('#sdepr').max=Math.max(1,B.t-1);$('#sdep').value=it.depth;$('#sdepr').value=it.depth;$('#sdepv').textContent=Math.min(it.depth,B.t-1)+' mm of '+B.t+' mm board';
 $('#sclr').value=it.clr;$('#sd').value=it.d||'';$('#slen').value=it.len||it.d||'';$('#slen').disabled=it.kind!=='slot';
 if(k==='label'){$('#stext').value=it.text;$('#smode').value=it.mode;$('#ssize').value=it.size;$('#samt').value=it.amt}}
const selIt=()=>B.items[sel];
const setRot=(v,tag)=>{const it=selIt();if(v!=null)rotateItem(it,v-it.rot);renderSel();boardChanged(tag)};
$('#srot').onchange=()=>selIt()&&setRot(numField('srot',-3600,3600));
$('#srotr').oninput=()=>setRot(+$('#srotr').value,'rot'+selIt().id);
document.querySelectorAll('[data-rot]').forEach(b=>b.onclick=()=>{rotateItem(selIt(),+b.dataset.rot);renderSel();boardChanged()});
const setDep=(v,tag)=>{if(v!=null)selIt().depth=Math.max(0.5,Math.min(v,B.t-1));renderSel();boardChanged(tag)};
$('#sdep').onchange=()=>selIt()&&setDep(numField('sdep',0.5,5000));$('#sdepr').oninput=()=>setDep(+$('#sdepr').value,'dep'+selIt().id);
// a blank or unusable number puts the old value back, and the field shows the value that was kept
const selNum=(id,lo,hi,set)=>{$('#'+id).onchange=()=>{const it=selIt(),v=numField(id,lo,hi);if(!it)return;if(v!=null)set(it,v);renderSel();boardChanged()}};
selNum('sclr',0,50,(it,v)=>it.clr=v);
selNum('sd',5,2000,(it,v)=>{it.d=v;if(it.len<v)it.len=v});
selNum('slen',5,5000,(it,v)=>it.len=Math.max(it.d,v));
$('#stext').oninput=()=>{selIt().text=$('#stext').value;boardChanged('text'+selIt().id)};
$('#smode').onchange=()=>{selIt().mode=$('#smode').value;boardChanged()};
selNum('ssize',3,500,(it,v)=>it.size=v);
selNum('samt',0.2,100,(it,v)=>it.amt=v);
$('#flip').onclick=()=>{flipItem(selIt());boardChanged()};
$('#toollabel').onclick=()=>{const t=selIt(),i=B.items.findIndex(o=>o.kind==='label'&&o.att===t.id);if(i<0){addLabel();return}sel=i;renderSel();drawBoard();toast('This tool already has a label. It is selected now')};$('#toolhole').onclick=addHole;
$('#dup').onclick=()=>{const it=selIt(),c={...it,id:nid(),att:null},own=B.items.filter(o=>it.id&&o.att===it.id);delete c.station;B.items.push(c);sel=B.items.length-1;for(const o of own)B.items.push({...o,id:nid(),att:c.id});if(!placeFree(c))moveItem(c,10,10);renderSel();boardChanged()};
$('#del').onclick=()=>{removeSel();renderSel();boardChanged()};

