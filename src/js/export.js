function zipStore(files){ // files: [{name, data:Uint8Array}] -> ArrayBuffer (no compression)
 const crcT=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crcT[n]=c>>>0}
 const crc=d=>{let c=0xFFFFFFFF;for(let i=0;i<d.length;i++)c=crcT[(c^d[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
 const enc=new TextEncoder(),parts=[],cen=[];let off=0;
 for(const f of files){const nm=enc.encode(f.name),c=crc(f.data),h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint32(14,c,true);h.setUint32(18,f.data.length,true);h.setUint32(22,f.data.length,true);h.setUint16(26,nm.length,true);
  parts.push(new Uint8Array(h.buffer),nm,f.data);const cd=new DataView(new ArrayBuffer(46));cd.setUint32(0,0x02014b50,true);cd.setUint16(4,20,true);cd.setUint16(6,20,true);cd.setUint32(16,c,true);cd.setUint32(20,f.data.length,true);cd.setUint32(24,f.data.length,true);cd.setUint16(28,nm.length,true);cd.setUint32(42,off,true);cen.push(new Uint8Array(cd.buffer),nm);off+=30+nm.length+f.data.length}
 const cs=cen.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)]);
}
function stlBinary(tris){const n=tris.length/3,buf=new ArrayBuffer(84+n*50),dv=new DataView(buf);const hdr='Tool board maker STL';for(let i=0;i<hdr.length;i++)dv.setUint8(i,hdr.charCodeAt(i));dv.setUint32(80,n,true);let o=84;
 for(let i=0;i<tris.length;i+=3){const a=tris[i],b=tris[i+1],c=tris[i+2];let nx=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),nz=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);const L=Math.hypot(nx,ny,nz)||1;
  for(const v of[nx/L,ny/L,nz/L])dv.setFloat32(o,v,true),o+=4;for(const p of[a,b,c])for(const v of p)dv.setFloat32(o,v,true),o+=4;o+=2}return buf}
const fname=()=>(B.name||'board').normalize('NFD').replace(/[^\w\- ]+/g,'').trim().slice(0,80).trim().replace(/\s+/g,'-')||'board';
const missingNote=()=>{const n=B.items.filter(it=>kindOf(it)==='tool'&&!shapeOf(it)).length;return n?` · ${n} tool${n===1?' is':'s are'} no longer in the library, so there is no pocket for ${n===1?'it':'them'}`:''};
$('#exstl').onclick=async()=>{if(!B.items.length){toast('Add some tools first');return}$('#exinfo').textContent='Building…';await new Promise(r=>setTimeout(r,30));
 const r=buildTiles();if(!r.plan.fits){$('#exinfo').textContent='';toast('The print bed is too small for the joints');return}
 const n=r.tiles.reduce((a,t)=>a+t.m.tris.length/3,0);show3dTiles(r);
 if(r.tiles.length===1){const buf=stlBinary(r.tiles[0].m.tris);$('#exinfo').textContent=`${n.toLocaleString()} triangles · ${(buf.byteLength/1048576).toFixed(1)} MB`+missingNote();await saveFile(fname()+'.stl',buf,'model/stl');return}
 const files=r.tiles.map(t=>({name:`${fname()}-${t.name}.stl`,data:new Uint8Array(stlBinary(t.m.tris))}));const zip=zipStore(files);
 $('#exinfo').textContent=`${r.tiles.length} pieces · ${n.toLocaleString()} triangles · ${(zip.size/1048576).toFixed(1)} MB zip`+missingNote();await saveFile(fname()+'-pieces.zip',zip,'application/zip')};
function outlineRings(){const res=Math.min(5,3000/Math.max(B.w,B.h)),w=Math.ceil(B.w*res)+2,h=Math.ceil(B.h*res)+2;return regionRings(B.items.filter(i=>i.kind!=='label'),res,w,h)}
$('#exsvg').onclick=()=>{const rs=outlineRings();const paths=rs.map(r=>`<path d="${pathD(r.pts)}"/>`).join('');
 const tools=B.items.filter(i=>i.kind!=='circle'&&itemPts(i).length).map(it=>`<path d="${pathD(itemPts(it))}"/>`).join('');
 const svg=`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${B.w}mm" height="${B.h}mm" viewBox="0 0 ${B.w} ${B.h}"><rect x="0" y="0" width="${B.w}" height="${B.h}" fill="none" stroke="#000" stroke-width="0.3"/><g id="pockets" fill="none" stroke="#1d8f55" stroke-width="0.3">${paths}</g><g id="tools" fill="none" stroke="#000" stroke-width="0.2" stroke-dasharray="1 1">${tools}</g></svg>`;
 saveFile(fname()+'.svg',svg,'image/svg+xml')};
$('#cpdxf').onclick=async()=>{const rs=outlineRings();const L=['0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES'];
 // R12 polylines: a newer LWPOLYLINE needs handles, subclass markers and tables, and strict readers refuse it without them
 const poly=(pts,layer)=>{L.push('0','POLYLINE','8',layer,'66','1','70','1','10','0.0','20','0.0','30','0.0');for(const p of pts)L.push('0','VERTEX','8',layer,'10',p[0].toFixed(3),'20',(B.h-p[1]).toFixed(3),'30','0.0');L.push('0','SEQEND','8',layer)};
 poly([[0,0],[B.w,0],[B.w,B.h],[0,B.h]],'BOARD');for(const r of rs)poly(r.pts,'POCKETS');L.push('0','ENDSEC','0','EOF');
 if(DESK){await saveFile(fname()+'.dxf',L.join('\n'),'application/dxf');return}
 try{await navigator.clipboard.writeText(L.join('\n'));toast('DXF copied. Paste it into a text file named board.dxf')}catch(e){toast('Copy was blocked here')}};

