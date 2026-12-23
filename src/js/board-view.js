/* ---------- board view: board stays in view, the selected item is edited beside it ---------- */
// Two layouts for the Board tab, picked in the stage bar and kept in the settings:
//  board view (default): the board column stays on screen while the left column scrolls,
//   the selected item's settings float next to it on the board (a bottom sheet on phones),
//   and a round handle above it turns it.
//  classic: the original layout, settings at the bottom of the left column.
const boardView=()=>S.prefs.boardLayout!=='classic';
function applyBoardLayout(){
 const bv=boardView(),card=$('#selcard');
 $('#tab-board').classList.toggle('bview',bv);
 $('#lyboard').setAttribute('aria-pressed',bv);$('#lyclassic').setAttribute('aria-pressed',!bv);
 if(bv){if(card.parentNode!==$('#bstage'))$('#bstage').append(card)}
 else if(card.parentNode!==$('#bside')){$('#bside').append(card);card.style.left=card.style.top=''}
 drawBoard();
}
function setBoardLayout(v){S.prefs.boardLayout=v;savePrefs();applyBoardLayout()}
$('#lyboard').onclick=()=>setBoardLayout('board');
$('#lyclassic').onclick=()=>setBoardLayout('classic');
$('#selx').onclick=()=>{sel=-1;renderSel();drawBoard();bcv.focus({preventScroll:true})};
$('#selcard').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();$('#selx').focus();$('#selx').click()}}); // moving the focus first keeps the value being typed

// Distance from the item's centre to its farthest point (with clearance), the same at any angle,
// so the panel and the handle don't jump while the item turns.
function selReach(it){const p=itemPts(it);let r=0;for(const[x,y]of p)r=Math.max(r,Math.hypot(x-it.x,y-it.y));return r+(it.clr||0)}
const narrowView=()=>!!window.matchMedia&&matchMedia('(max-width:860px)').matches;
let sheetFor=null;
function placeSelCard(){
 const card=$('#selcard'),it=B&&B.items[sel];
 if(!boardView()||!it||narrowView()){card.style.left=card.style.top='';
  // phones: the settings are a sheet along the bottom, so scroll a newly selected item into the space above it
  if(bdrag||rdrag)return;
  if(boardView()&&it&&it!==sheetFor)requestAnimationFrame(()=>{const r=bcv.getBoundingClientRect(),y=r.top+bOff[1]+it.y*bScale,top=innerHeight-card.offsetHeight;
   if(y>top-40||y<0)scrollBy({top:y-Math.max(60,top/2),behavior:'smooth'})});
  sheetFor=it||null;return}
 sheetFor=null;
 const st=$('#bstage'),W=st.clientWidth,H=bcv.clientHeight,cw=card.offsetWidth||290,chh=card.offsetHeight||300,gap=14;
 const r=selReach(it)*bScale,cx=bOff[0]+it.x*bScale,cy=bOff[1]+it.y*bScale;
 let x=cx+r+gap;
 if(x+cw>W-6){const lx=cx-r-gap-cw;x=lx>=6?lx:(W-cx>cx?W-cw-6:6)} // right side, else left, else the roomier edge
 let y=cy-chh/2;y=Math.max(6,Math.min(y,Math.max(6,H-chh-6)));
 card.style.left=Math.round(x)+'px';card.style.top=Math.round(y)+'px';
}

// Rotate handle: a round knob on a stalk above the selected item (in the item's own "up"
// direction, so it turns with it). Drag it round the item's centre; Shift snaps to 15°.
let rdrag=null;
function handlePos(it){
 if(!boardView()||!it)return null;
 const a=it.rot*Math.PI/180,ux=Math.sin(a),uy=-Math.cos(a),p=itemPts(it),ext=d=>{let m=0;for(const[x,y]of p)m=Math.max(m,(x-it.x)*ux*d+(y-it.y)*uy*d);return m};
 const off=20/bScale+(it.clr||0);
 for(const d of[1,-1]){const L=ext(d)+off,hx=it.x+ux*d*L,hy=it.y+uy*d*L,px=bOff[0]+hx*bScale,py=bOff[1]+hy*bScale;
  if(px>8&&py>8&&px<bcv.clientWidth-8&&py<bcv.clientHeight-8||d===-1)return{x:hx,y:hy,bx:it.x+ux*d*(ext(d)+(it.clr||0)),by:it.y+uy*d*(ext(d)+(it.clr||0))}}
}
function drawRotHandle(c){
 const it=B.items[sel],h=handlePos(it);if(!h)return;
 const dpr=window.devicePixelRatio||1,P=(x,y)=>[bOff[0]+x*bScale,bOff[1]+y*bScale],[hx,hy]=P(h.x,h.y),[sx,sy]=P(h.bx,h.by);
 c.setTransform(dpr,0,0,dpr,0,0);c.strokeStyle='#0b0b0b';c.lineWidth=1.5;c.beginPath();c.moveTo(sx,sy);c.lineTo(hx,hy);c.stroke();
 c.beginPath();c.arc(hx,hy,8,0,Math.PI*2);c.fillStyle=rdrag?'#0b0b0b':'#b8f5d0';c.fill();c.stroke();
 // a little turning arrow on the knob
 c.strokeStyle=rdrag?'#b8f5d0':'#0b0b0b';c.lineWidth=1.4;c.beginPath();c.arc(hx,hy,4,-Math.PI*0.9,Math.PI*0.5);c.stroke();
 if(rdrag){const r=norm180(it.rot);c.font='600 13px Inter,sans-serif';c.textAlign='center';c.textBaseline='bottom';const t=(Math.round(r*10)/10)+'°',w=c.measureText(t).width+10;
  c.fillStyle='#0b0b0b';c.fillRect(hx-w/2,hy-34,w,20);c.fillStyle='#b8f5d0';c.fillText(t,hx,hy-17)}
}
function onHandle(e){const it=B&&B.items[sel],h=handlePos(it);if(!h)return false;const r=bcv.getBoundingClientRect();
 const d=Math.hypot(e.clientX-r.left-(bOff[0]+h.x*bScale),e.clientY-r.top-(bOff[1]+h.y*bScale));return d<=(e.pointerType==='touch'?22:13)}
function rotDown(e){if(!onHandle(e))return false;const it=B.items[sel],[x,y]=bPt(e);
 rdrag={id:e.pointerId,a0:Math.atan2(y-it.y,x-it.x),r0:it.rot};bcv.setPointerCapture(e.pointerId);e.preventDefault();drawBoard();return true}
function rotMove(e){const it=B.items[sel];if(!it){rdrag=null;return}const[x,y]=bPt(e);
 let t=rdrag.r0+(Math.atan2(y-it.y,x-it.x)-rdrag.a0)*180/Math.PI;t=e.shiftKey?Math.round(t/15)*15:Math.round(t);
 const da=norm180(t-it.rot);if(da){rotateItem(it,da);renderSel()}drawBoard()}
function rotHover(e){bcv.style.cursor=onHandle(e)?'grab':''}

if(window.ResizeObserver){let rw=0;new ResizeObserver(()=>{const w=$('#bstage').clientWidth;if(w!==rw){rw=w;drawBoard()}}).observe($('#bstage'))}
window.addEventListener('resize',()=>placeSelCard());
applyBoardLayout();
// A tap that selects an item opens the settings sheet under the finger on phones; stop the
// browser's follow-up click from landing on the sheet (the canvas uses pointer events only).
bcv.addEventListener('touchstart',e=>{if(e.touches.length===1)e.preventDefault()},{passive:false});
