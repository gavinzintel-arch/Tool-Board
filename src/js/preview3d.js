/* ---------- 3D preview ---------- */
let three=null;
function show3d(m){const el=$('#view3d');el.hidden=false;if(!window.THREE){el.textContent='3D preview library did not load.';return}
 if(!three){let r;try{r=new THREE.WebGLRenderer({antialias:true})}catch(e){el.textContent='The 3D preview needs WebGL, which is off or unavailable here. The STL export still works.';return}el.textContent='';r.setPixelRatio(window.devicePixelRatio||1);el.append(r.domElement);const sc=new THREE.Scene();sc.background=new THREE.Color(0x111111);const cam=new THREE.PerspectiveCamera(40,1,1,10000);
  sc.add(new THREE.HemisphereLight(0xffffff,0x334433,0.9));const dl=new THREE.DirectionalLight(0xffffff,0.7);dl.position.set(1,-1.5,2);sc.add(dl);
  three={r,sc,cam,mesh:null,rx:-0.9,rz:0.3,dist:1};let dr=null;
  el.addEventListener('pointerdown',e=>{dr=[e.clientX,e.clientY];el.setPointerCapture(e.pointerId)});el.addEventListener('pointermove',e=>{if(!dr)return;three.rz+=(e.clientX-dr[0])*0.01;three.rx=Math.max(-1.55,Math.min(0,three.rx+(e.clientY-dr[1])*0.01));dr=[e.clientX,e.clientY];render3d()});el.addEventListener('pointerup',()=>dr=null);
  el.addEventListener('wheel',e=>{e.preventDefault();three.dist*=e.deltaY>0?1.1:0.9;render3d()},{passive:false});
  new ResizeObserver(render3d).observe(el)}
 if(three.mesh){three.sc.remove(three.mesh);three.mesh.geometry.dispose()}
 const pos=new Float32Array(m.tris.length*3);m.tris.forEach((p,i)=>{pos[i*3]=p[0]-B.w/2;pos[i*3+1]=p[1]-B.h/2;pos[i*3+2]=p[2]});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.computeVertexNormals();
 three.mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xb8f5d0,roughness:0.7,metalness:0}));three.sc.add(three.mesh);three.size=Math.max(B.w,B.h);render3d()}
function render3d(){if(!three)return;const el=$('#view3d'),w=el.clientWidth,h=el.clientHeight;three.r.setSize(w,h,false);three.cam.aspect=w/h;three.cam.updateProjectionMatrix();
 const d=three.size*1.6*three.dist,c=three.cam;const x=Math.sin(three.rz)*Math.sin(-three.rx)*d,y=-Math.cos(three.rz)*Math.sin(-three.rx)*d,z=Math.cos(three.rx)*d;c.position.set(x,y,z+B.t/2);c.up.set(0,0,1);c.lookAt(0,0,B.t/2);three.r.render(three.sc,c)}
$('#pv3d').onclick=()=>{if(!B.items.length){toast('Add some tools first');return}const r=buildTiles();const n=r.tiles.reduce((a,t)=>a+t.m.tris.length/3,0);$('#exinfo').textContent=(r.tiles.length>1?r.tiles.length+' pieces · ':'')+n.toLocaleString()+' triangles'+missingNote();show3dTiles(r)};
function show3dTiles(r){const gap=r.tiles.length>1?8:0,all=[];for(const t of r.tiles){const dx=t.i*gap,dy=-t.j*gap;for(const v of t.m.tris)all.push([v[0]+dx,v[1]+dy,v[2]])}show3d({tris:all})}

