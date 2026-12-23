/* ---------- board ---------- */
let B=null,sel=-1;
function newBoardObj(){return{id:'b'+uid(),name:'Board '+(S.boards.length+1),w:300,h:200,t:20,margin:8,items:[]}}
function afterLoad(){
 if(S.prefs.clr!=null)$('#clr').value=S.prefs.clr;if(S.prefs.dep!=null)$('#dep').value=S.prefs.dep;$('#useplate').checked=S.prefs.usePlate!==false;labels();
 renderPresets();renderCameras();updateCount();renderFolders();
 for(const id of picks)if(!S.shapes.some(s=>s.id===id))picks.delete(id);
 hist.clear();for(const b of dirty)if(!S.boards.includes(b))dirty.delete(b);
 if(!S.boards.length){S.boards.push(newBoardObj())}
 B=S.boards.find(b=>b.id===S.prefs.board)||S.boards[0];sel=-1;
 applyBoardLayout();renderBoardUI();if(!$('#tab-library').hidden)renderLib();
}
function renderBoardUI(){
 renderBed();
 for(const it of B.items)if(!it.id)it.id=nid();
 $('#boardsel').innerHTML=S.boards.map(b=>`<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');$('#boardsel').value=B.id;
 $('#bname').value=B.name;$('#bw').value=B.w;$('#bh').value=B.h;$('#bt').value=B.t;$('#bm').value=B.margin;
 renderAddList();renderSel();renderLabelUI();histUI();checkOverlap();drawBoard();
}
function renderBed(){const P=bedPrefs();$('#pbw').value=P.w;$('#pbh').value=P.h;$('#pdove').checked=P.dove;$('#pgap').value=P.gap;$('#pdsz').value=P.size}
// A number typed in a field, kept within its limits; null when it is blank or not a number (the caller then puts the old value back).
function numField(id,lo,hi){const t=String($('#'+id).value).trim(),v=+t;return t===''||!Number.isFinite(v)?null:Math.min(hi,Math.max(lo,v))}
for(const[id,k,lo,hi]of[['pbw','w',50,5000],['pbh','h',50,5000],['pgap','gap',0,1.5],['pdsz','size',6,40]])$('#'+id).onchange=()=>{const v=numField(id,lo,hi);if(v!=null){S.prefs.bed={...bedPrefs(),[k]:v};savePrefs();planT=null;drawBoard()}renderBed()};
$('#pdove').onchange=()=>{S.prefs.bed={...bedPrefs(),dove:$('#pdove').checked};savePrefs();planT=null;drawBoard()};
let planT=null,planKey='';
function currentPlan(){const key=JSON.stringify([B.w,B.h,B.items,bedPrefs()]);if(key!==planKey){planKey=key;planT=tilePlan()}return planT}
function boardChanged(tag){boardDirty(B);histPush(tag);checkOverlap();renderLabelUI();drawBoard()} // tag: see histPush
/* undo and redo: snapshots of the board, one list per board, kept only while the app is open */
const HK=['name','w','h','t','margin','items','stash','stationText'],hist=new Map();
const snap=()=>JSON.stringify(HK.map(k=>B[k]));
function histOf(){let h=hist.get(B.id);if(!h)hist.set(B.id,h={u:[],r:[],cur:snap(),tag:'',at:0});return h}
function histPush(tag){const h=histOf(),s=snap(),now=Date.now();if(s===h.cur)return; // quick changes with the same tag (a slider, typing, a held key) make one step
 if(!(tag&&tag===h.tag&&now-h.at<1000)){h.u.push(h.cur);if(h.u.length>100)h.u.shift()}h.r=[];h.cur=s;h.tag=tag||'';h.at=now;histUI()}
function histStep(from,to){if(bdrag||rdrag)return;const h=histOf();if(!h[from].length)return;const id=B.items[sel]&&B.items[sel].id;
 h[to].push(h.cur);h.cur=h[from].pop();h.tag='';JSON.parse(h.cur).forEach((v,i)=>{if(v===null)delete B[HK[i]];else B[HK[i]]=v});
 sel=id?B.items.findIndex(o=>o.id===id):-1;boardDirty(B);renderBoardUI()}
function histUI(){const h=histOf();$('#undo').disabled=!h.u.length;$('#redo').disabled=!h.r.length}
$('#undo').onclick=()=>histStep('u','r');$('#redo').onclick=()=>histStep('r','u');
document.addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.altKey||$('#tab-board').hidden||e.target.matches('input:not([type=range]):not([type=checkbox]),textarea'))return; // text fields keep their own undo
 const k=e.key.toLowerCase();if(k!=='z'&&k!=='y')return;e.preventDefault();if(k==='y'||e.shiftKey)histStep('r','u');else histStep('u','r')});
$('#boardsel').onchange=()=>{B=S.boards.find(b=>b.id===$('#boardsel').value);S.prefs.board=B.id;savePrefs();sel=-1;renderBoardUI()};
$('#newboard').onclick=()=>{B=newBoardObj();S.boards.push(B);S.prefs.board=B.id;savePrefs();sel=-1;saveBoard(B);renderBoardUI()};
let delArmed=false;$('#delboard').onclick=e=>{if(!delArmed){delArmed=true;e.target.textContent='Tap again to delete';setTimeout(()=>{delArmed=false;e.target.textContent='Delete board'},3000);return}deleteBoard(B.id);if(!S.boards.length)S.boards.push(newBoardObj());B=S.boards[0];sel=-1;renderBoardUI()};
$('#bname').oninput=()=>{B.name=$('#bname').value;const o=$('#boardsel').selectedOptions[0];if(o)o.textContent=B.name;boardChanged('name')};
for(const[id,k,lo]of[['bw','w',20],['bh','h',20],['bt','t',2],['bm','margin',0]])$('#'+id).onchange=()=>{const v=numField(id,lo,5000);if(v!=null){B[k]=v;renderSel();boardChanged()}$('#'+id).value=B[k]};
function renderAddList(){let last=null;const grp=folderNames().length>0;$('#addlist').innerHTML=S.shapes.length?S.shapes.slice().sort((a,b)=>(a.folder||'\uffff').localeCompare(b.folder||'\uffff')||a.name.localeCompare(b.name)).map(s=>{const f=s.folder||'';const h=grp&&f!==last?`<p class="fold">${esc(f||'Not in a folder')}</p>`:'';last=f;return h+`<button class="sm" data-id="${esc(s.id)}"><span>${esc(s.name)}</span><span class="hint" style="margin:0">${Math.round(s.w)}×${Math.round(s.h)}</span></button>`}).join(''):'<p class="hint">Library is empty.</p>';$('#addlist').querySelectorAll('button').forEach(b=>b.onclick=()=>addItem(S.shapes.find(s=>s.id===b.dataset.id)))}
function addItem(s){if(!B)return;const it={id:nid(),sid:s.id,x:B.w/2,y:B.h/2,rot:0,flip:false,clr:s.clr,depth:s.depth};
 if(s.w<s.h&&s.h>B.h-2*B.margin)it.rot=90;sel=-1;B.items.push(it);sel=B.items.length-1;placeFree(it);renderSel();boardChanged()}
const kindOf=it=>it.kind==='label'?'label':(it.kind==='circle'||it.kind==='slot')?'hole':'tool';
const mctx=document.createElement('canvas').getContext('2d');
const labelFont=it=>`700 ${it.size}px Arial, Helvetica, sans-serif`;
function labelW(it){mctx.font=labelFont({size:100});return mctx.measureText(it.text||' ').width*it.size/100}
function nid(){return 'i'+uid()}
function attachTarget(){const it=B.items[sel];return it&&kindOf(it)==='tool'?it:null}
function addHole(){const t=attachTarget(),kind=$('#fhkind').value,d=Math.max(5,+$('#fhw').value||25),len=Math.max(d,+$('#fhl').value||d);
 const it={id:nid(),kind,d,len,x:t?t.x:B.w/2,y:t?t.y:B.h/2,rot:t?t.rot:0,clr:0,depth:t?t.depth:15,att:t?t.id:null};B.items.push(it);sel=B.items.length-1;renderSel();boardChanged()}
function addLabel(text){const t=attachTarget(),size=Math.max(3,+$('#lbsize').value||8),s=t&&shapeOf(t);text=text||$('#lbtext').value.trim()||(s?s.name:'Label');
 const it={id:nid(),kind:'label',text,size,mode:$('#lbmode').value,amt:Math.max(0.2,+$('#lbamt').value||1),x:B.w/2,y:B.h/2,rot:0,clr:0,depth:0,att:t?t.id:null};
 if(t){const b=itemBox(t);it.x=t.x;it.y=b.y1+size*0.9;if(it.y+size/2>B.h-B.margin)it.y=b.y0-size*0.9}
 B.items.push(it);sel=B.items.length-1;renderSel();boardChanged()}
$('#addhole').onclick=addHole;$('#addlabel').onclick=()=>addLabel();
function shapeOf(it){return kindOf(it)==='tool'?S.shapes.find(s=>s.id===it.sid):null}
function rotPts(it,pts){const a=it.rot*Math.PI/180,c=Math.cos(a),sn=Math.sin(a);return pts.map(([x,y])=>[it.x+x*c-y*sn,it.y+x*sn+y*c])}
function itemPts(it){ // board coords, mm, y-down
 if(it.kind==='circle'||it.kind==='slot'){const r=it.d/2,h=it.kind==='slot'?Math.max(0,(it.len||it.d)-it.d)/2:0,n=32,pts=[];
  for(let i=0;i<=n;i++){const a=-Math.PI/2+i/n*Math.PI;pts.push([h+r*Math.cos(a),r*Math.sin(a)])}for(let i=0;i<=n;i++){const a=Math.PI/2+i/n*Math.PI;pts.push([-h+r*Math.cos(a),r*Math.sin(a)])}return rotPts(it,pts)}
 if(it.kind==='label'){const w=labelW(it)/2+0.5,h=it.size*0.6;return rotPts(it,[[-w,-h],[w,-h],[w,h],[-w,h]])}
 const s=shapeOf(it);if(!s)return[];return rotPts(it,s.pts.map(([x,y])=>[it.flip?-x:x,y]))}
function moveItem(it,dx,dy){it.x+=dx;it.y+=dy;if(it.id)for(const o of B.items)if(o.att===it.id){o.x+=dx;o.y+=dy}}
function rotateItem(it,da){it.rot=((it.rot+da)%360+360)%360;if(!it.id)return;const a=da*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 for(const o of B.items)if(o.att===it.id){const dx=o.x-it.x,dy=o.y-it.y;o.x=it.x+dx*c-dy*s;o.y=it.y+dx*s+dy*c;o.rot=((o.rot+da)%360+360)%360}}
function flipItem(it){it.flip=!it.flip;const a=it.rot*Math.PI/180,c=Math.cos(a),s=Math.sin(a); // attached holes mirror with the tool; labels stay where they can be read
 if(it.id)for(const o of B.items)if(o.att===it.id&&kindOf(o)==='hole'){const k=2*((o.x-it.x)*c+(o.y-it.y)*s);o.x-=k*c;o.y-=k*s;o.rot=((2*it.rot-o.rot)%360+360)%360}}
function groupBox(it){const b={...itemBox(it)};if(it.id)for(const o of B.items)if(o.att===it.id){const q=itemBox(o);b.x0=Math.min(b.x0,q.x0);b.y0=Math.min(b.y0,q.y0);b.x1=Math.max(b.x1,q.x1);b.y1=Math.max(b.y1,q.y1)}return b}
function itemBox(it){let p=itemPts(it);if(!p.length)p=[[it.x,it.y]]; // a tool whose shape was deleted
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[x,y]of p){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}const c=it.clr||0;return{x0:x0-c,x1:x1+c,y0:y0-c,y1:y1+c}}
function placeFree(it){ // find a spot that doesn't overlap bounding boxes
 const others=B.items.filter(o=>o!==it&&o.att!==it.id&&!(it.att&&o.id===it.att)).map(itemBox),b=groupBox(it),bw=b.x1-b.x0,bh=b.y1-b.y0,gap=4;
 for(let y=B.margin;y+bh<=B.h-B.margin+0.01;y+=2)for(let x=B.margin;x+bw<=B.w-B.margin+0.01;x+=2){if(others.every(o=>x+bw+gap<=o.x0||x>=o.x1+gap||y+bh+gap<=o.y0||y>=o.y1+gap)){moveItem(it,x-b.x0,y-b.y0);return true}}
 return false}
$('#arrange').onclick=()=>{ // shelf packing, tallest first, long side horizontal
 const st=B.items.find(o=>o.station),its=B.items.filter(it=>it!==st&&!(it.att&&B.items.some(o=>o.id===it.att)));for(const it of its){if(kindOf(it)!=='tool')continue;const s=shapeOf(it);if(s&&(it.rot%180===0)!==(s.w>=s.h))rotateItem(it,90)}
 const boxes=its.map(it=>({it,b:groupBox(it)})).sort((a,b)=>(b.b.y1-b.b.y0)-(a.b.y1-a.b.y0));
 const gap=6;let x=B.margin,y=B.margin,rowH=0;if(st){st.x=B.w/2;st.y=B.margin+st.size*0.6;st.rot=0;y+=st.size*1.2+gap} // the station label stays along the top
 let maxW=0;
 for(const{it,b}of boxes){const w=b.x1-b.x0,h=b.y1-b.y0;if(x+w>B.w-B.margin&&x>B.margin){x=B.margin;y+=rowH+gap;rowH=0}moveItem(it,x-b.x0,y-b.y0);x+=w+gap;rowH=Math.max(rowH,h);maxW=Math.max(maxW,x-gap)}
 boardChanged()};
$('#fitboard').onclick=()=>{if(!B.items.length)return;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const it of B.items){const b=itemBox(it);x0=Math.min(x0,b.x0);x1=Math.max(x1,b.x1);y0=Math.min(y0,b.y0);y1=Math.max(y1,b.y1)}
 for(const it of B.items){it.x+=B.margin-x0;it.y+=B.margin-y0}B.w=Math.ceil(x1-x0+2*B.margin);B.h=Math.ceil(y1-y0+2*B.margin);$('#bw').value=B.w;$('#bh').value=B.h;boardChanged()};

