/* ---------- auto-generate ---------- */
function toolOrient(s){ // rotation (deg) that lines the tool's smallest bounding rectangle up with the board, long side horizontal
 const h=hullOf(s.pts.map(p=>[p[0],p[1]]));
 const dims=a=>{const c=Math.cos(a),sn=Math.sin(a);let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const[x,y]of h){const u=x*c-y*sn,v=x*sn+y*c;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,v);y1=Math.max(y1,v)}return[x1-x0,y1-y0]};
 const[w0,h0]=dims(0);let best=w0>=h0?0:Math.PI/2,ba=w0*h0;
 for(let i=0;i<h.length;i++){const j=(i+1)%h.length,a=-Math.atan2(h[j][1]-h[i][1],h[j][0]-h[i][0]),[w,hh]=dims(a);if(w*hh<ba*0.98){ba=w*hh;best=w>=hh?a:a+Math.PI/2}}
 let d=Math.round(best*1800/Math.PI)/10;d=((d%180)+180)%180;if(d>90)d-=180;return((d%360)+360)%360}
function polyCentroid(p){let A=0,cx=0,cy=0;for(let i=0,j=p.length-1;i<p.length;j=i++){const f=p[j][0]*p[i][1]-p[i][0]*p[j][1];A+=f;cx+=(p[j][0]+p[i][0])*f;cy+=(p[j][1]+p[i][1])*f}return Math.abs(A)<1e-9?p[0]:[cx/(3*A),cy/(3*A)]}
function spanAt(p,x){let lo=1e9,hi=-1e9;for(let i=0,j=p.length-1;i<p.length;j=i++){const[xa,ya]=p[j],[xb,yb]=p[i];if((xa<=x)!==(xb<=x)){const y=ya+(x-xa)*(yb-ya)/(xb-xa);lo=Math.min(lo,y);hi=Math.max(hi,y)}}return lo<hi?[lo,hi]:null}
function fingerHole(t,kind,d){ // straddles the tool's top edge at its balance point, so a finger can get under it
 const p=itemPts(t);if(!p.length)return null;const[cx,cy]=polyCentroid(p),sp=spanAt(p,cx)||[cy,cy],b=itemBox(t),L=b.x1-b.x0;
 const len=kind==='slot'?Math.max(d*1.6,Math.min(d*3,L*0.35)):d;
 return{id:nid(),kind,d,len,x:cx,y:sp[0],rot:0,clr:0,depth:t.depth,att:t.id}}
function nameLabel(t,o){const s=shapeOf(t),b=groupBox(t),size=o.size;
 const it={id:nid(),kind:'label',text:s?s.name:'Tool',size,mode:o.mode,amt:o.amt||1,x:(b.x0+b.x1)/2,y:b.y1+1.5+size*0.6,rot:0,clr:0,depth:0,att:t.id};
 if(o.fit&&it.y+size*0.6>B.h-B.margin)it.y=b.y0-1.5-size*0.6;return it}
function skyline(gs,order,W,gap){ // bottom-left skyline packing of boxes into width W
 const idx=gs.map((g,i)=>i).sort((a,b)=>order(gs[a],gs[b]));let sky=[{x:0,y:0,w:W+gap}];const pos=[];let uw=0,uh=0;
 for(const i of idx){const w=gs[i].w+gap,h=gs[i].h+gap;let bx=0,by=1e18,ok=false;
  for(let k=0;k<sky.length;k++){const x=sky[k].x;if(x+w>W+gap+1e-6)break;let y=0,rem=w,t=k;while(rem>1e-6&&t<sky.length){y=Math.max(y,sky[t].y);rem-=sky[t].w;t++}if(rem>1e-6)continue;if(y+h<by-1e-6){by=y+h;bx=x;ok=true}}
  if(!ok)return null;pos[i]=[bx,by-h];
  const out=[];for(const sg of sky){const a=sg.x,b2=sg.x+sg.w;if(b2<=bx+1e-6||a>=bx+w-1e-6){out.push(sg);continue}if(a<bx)out.push({x:a,y:sg.y,w:bx-a});if(b2>bx+w)out.push({x:bx+w,y:sg.y,w:b2-bx-w})}
  out.push({x:bx,y:by,w});out.sort((p,q)=>p.x-q.x);sky=[];for(const sg of out){const l=sky[sky.length-1];if(l&&Math.abs(l.y-sg.y)<1e-6)l.w+=sg.w;else sky.push({...sg})}
  uw=Math.max(uw,bx+w-gap);uh=Math.max(uh,by-gap)}
 return{w:uw,h:uh,pos}}
function packBoard(gap){ // packs every tool (with its holes and labels) and sizes the board to fit
 const st=B.items.find(o=>o.station),m=B.margin;
 const tops=B.items.filter(it=>it!==st&&!(it.att&&B.items.some(o=>o.id===it.att)));
 const gs=tops.filter(it=>kindOf(it)!=='tool'||shapeOf(it)).map(it=>{const b=groupBox(it);return{it,b,w:b.x1-b.x0,h:b.y1-b.y0}});if(!gs.length)return false; // a tool deleted from the library has no shape to pack: leave it where it is
 const stW=st?labelW(st)+4:0,strip=st?st.size*1.2+Math.max(gap,4):0;
 const P=bedPrefs(),maxW=Math.max(stW,...gs.map(g=>g.w)),sumW=gs.reduce((a,g)=>a+g.w+gap,0);
 const orders=[(a,b)=>b.h-a.h||b.w-a.w,(a,b)=>b.w*b.h-a.w*a.h,(a,b)=>b.w-a.w||b.h-a.h];let best=null;
 for(let k=0;k<=48;k++){const W=maxW+(Math.max(maxW,sumW)-maxW)*k/48;for(const o of orders){const r=skyline(gs,o,W,gap);if(!r)continue;
  const bw=Math.max(r.w,stW)+2*m,bh=r.h+strip+2*m,ratio=Math.max(bw,bh)/Math.min(bw,bh);let sc=bw*bh*(ratio>2?1+0.25*(ratio-2):1);if(bw<=P.w&&bh<=P.h)sc*=0.92;
  if(!best||sc<best.sc)best={sc,r,bw,bh}}}
 if(!best)return false;
 B.w=Math.ceil(best.bw);B.h=Math.ceil(best.bh);const ox=m+(B.w-2*m-best.r.w)/2,oy=m+strip;
 gs.forEach((g,i)=>moveItem(g.it,ox+best.r.pos[i][0]-g.b.x0,oy+best.r.pos[i][1]-g.b.y0));
 if(st){st.x=B.w/2;st.y=m+st.size*0.6;st.rot=0}
 return true}
function stationItem(text,size,mode,amt){return{id:nid(),kind:'label',station:true,text,size,mode,amt:amt||1,x:B.w/2,y:B.margin+size*0.6,rot:0,clr:0,depth:0,att:null}}
$('#generate').onclick=()=>{const ids=genIds(),shapes=ids.map(id=>S.shapes.find(s=>s.id===id)).filter(Boolean);if(!shapes.length){toast('Pick some tools or choose a folder first');return}
 const src=genSrc(),station=$('#gstation').value.trim(),lsize=Math.max(3,+$('#glsize').value||7),lmode=$('#glmode').value,hole=$('#ghole').value,hd=Math.max(5,+$('#ghd').value||25),gap=Math.max(0,+$('#ggap').value||0);
 const name=station||src.folder||'Station '+(S.boards.length+1);
 B={id:'b'+uid(),name,w:300,h:200,t:Math.max(2,+$('#gt').value||20),margin:Math.max(0,+$('#gm').value||0),items:[],auto:{gap,lsize,lmode,ssize:Math.max(10,Math.round(lsize*1.6)),hole,hd,source:src.folder||''}};
 for(const s of shapes.slice().sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}))){
  const t={id:nid(),sid:s.id,x:0,y:0,rot:toolOrient(s),flip:false,clr:s.clr,depth:s.depth};B.items.push(t);
  if(hole){const h=fingerHole(t,hole,hd);if(h)B.items.push(h)}
  if($('#glab').checked)B.items.push(nameLabel(t,{size:lsize,mode:lmode}))}
 if($('#gston').checked)B.items.push(stationItem(station||src.folder||name,B.auto.ssize,lmode));
 else if(station)B.stationText=station;
 packBoard(gap);
 S.boards.push(B);S.prefs.board=B.id;savePrefs();saveBoard(B);sel=-1;showTab('board');renderBoardUI();checkOverlap();
 toast(`Placed ${shapes.length} tool${shapes.length===1?'':'s'} on a ${B.w} × ${B.h} mm board`)};
$('#repack').onclick=()=>{if(!B.items.length){toast('Add some tools first');return}const gap=B.auto&&B.auto.gap!=null?B.auto.gap:8;if(packBoard(gap)){sel=-1;renderBoardUI();boardChanged()}};

