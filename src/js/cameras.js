/* ---------- camera library ----------
   Each camera profile is kept in the settings (S.prefs.cameras), so it is saved wherever the settings are:
   prefs.json in the desktop app's library folder, the Claude account, or browser storage.
   S.prefs.camera is the profile used for new photos on the Capture tab ('' for none). */
const cameras=()=>S.prefs.cameras||[];
function currentCam(){return cameras().find(c=>c.id===S.prefs.camera)||null}
function setCameras(list){S.prefs.cameras=list;if(S.prefs.camera&&!list.some(c=>c.id===S.prefs.camera))S.prefs.camera='';savePrefs();renderCameras()}
function camMeta(c){return`${c.w} × ${c.h} photos · ${c.mode==='plates'?c.n+' plates in one photo (fixed camera)':c.n+' shots'} · error ${c.rms.toFixed(2)} px (${lensVerdict(c.rms,Math.max(c.w,c.h)).word.toLowerCase()})`}
function renderCamSelect(){const list=cameras(),cur=S.prefs.camera||'';
 $('#camsel').innerHTML='<option value="">No lens correction</option>'+list.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
 $('#camsel').value=list.some(c=>c.id===cur)?cur:''}
function renderCameras(){
 const list=cameras(),cur=S.prefs.camera||'';renderCamSelect();
 $('#camlist').innerHTML=list.length?list.map(c=>`<div class="fitem${c.id===cur?' on':''}" data-id="${esc(c.id)}"><span></span><div><input type="text" value="${esc(c.name)}" aria-label="Camera name"><div class="meta">${esc(camMeta(c))}</div><div class="row" style="margin-top:6px"><button class="sm" data-a="use">${c.id===cur?'Used for new photos':'Use for new photos'}</button><button class="sm" data-a="del">Delete</button></div></div></div>`).join(''):'<p class="hint">No cameras yet. Follow the steps on the right to calibrate one.</p>';
 $('#camlist').querySelectorAll('.fitem').forEach(el=>{const id=el.dataset.id;
  // renamed in place: redrawing the list here would pull the input out from under its own change event
  el.querySelector('input').onchange=e=>{const name=e.target.value.trim();if(!name){e.target.value=cameras().find(c=>c.id===id).name;return}S.prefs.cameras=cameras().map(c=>c.id===id?{...c,name}:c);savePrefs();renderCamSelect();renderLensStat()};
  el.querySelector('[data-a=use]').onclick=()=>{if(id===S.prefs.camera)return;S.prefs.camera=id;savePrefs();renderCameras();if(C.raw)openPhoto()};
  let armed=false;el.querySelector('[data-a=del]').onclick=e=>{if(!armed){armed=true;e.target.textContent='Tap again to delete';setTimeout(()=>{armed=false;e.target.textContent='Delete'},3000);return}const used=S.prefs.camera===id;setCameras(cameras().filter(c=>c.id!==id));if(used&&C.raw)openPhoto()}});
 renderLensStat();
}
$('#camsel').onchange=()=>{S.prefs.camera=$('#camsel').value;savePrefs();renderCameras();if(C.raw)openPhoto()};
$('#gocal').onclick=()=>showTab('cameras');
function renderLensStat(){
 const el=$('#lensstat'),prof=currentCam();
 if(!prof){el.textContent=cameras().length?'Pick the camera that took the photo to take out its lens distortion.':'Calibrate your camera once on the Cameras tab to take out its lens distortion.';return}
 if(!C.raw){el.textContent=`New photos are corrected for ${prof.name}.`;return}
 if(!C.lens){el.textContent=`Not corrected: this photo is ${C.raw.w} × ${C.raw.h}, a different shape from the ${prof.w} × ${prof.h} photos ${prof.name} was calibrated with. Use the same camera and photo size, or calibrate again.`;return}
 el.textContent=`Lens corrected for ${prof.name}: edges moved up to ${lensMaxShift(C.lens.L,C.iw,C.ih).toFixed(1)} px.`+(C.lens.L.turned?' The profile was turned a quarter to suit this photo; for the best result calibrate holding the camera the same way as here.':'');
}

/* ---------- guided lens calibration ----------
   One step per shot in LENS_SHOTS: a picture of what the photo should look like, a photo button, and an
   instant check of the photo against the shot. Then the fit, its error, and saving it as a camera. */
const LC={mode:'quick',shots:LENS_SHOTS.map(()=>null),cur:0,w:0,h:0,res:null,busy:0,quick:null};
const LC_MIN=6;// fewest photos with the plate found that the fit is allowed to run on
const lcUsable=()=>LC.shots.filter(s=>s&&s.found);
const lcBadge={pass:'✓',warn:'!',fail:'✕'};
function renderLensCal(){
 $('#mquick').setAttribute('aria-pressed',LC.mode==='quick');$('#mguided').setAttribute('aria-pressed',LC.mode==='guided');$('#lquick').hidden=LC.mode!=='quick';$('#lguided').hidden=LC.mode!=='guided';
 if(LC.mode==='quick')renderQuick();
 const i=LC.cur,sh=LENS_SHOTS[i],got=LC.shots[i];
 $('#lstepn').textContent=`Shot ${i+1} of ${LENS_SHOTS.length}`;$('#lstepname').textContent=sh.name;$('#lsteptip').textContent=sh.tip;
 $('#lstepsvg').innerHTML=shotSVG(sh);
 const r=$('#lstepres');
 if(LC.busy){r.className='lres';r.textContent='Checking the photo…'}
 else if(!got){r.className='lres';r.textContent='No photo yet for this shot.'}
 else{r.className='lres '+got.check.state;r.innerHTML=`<strong>${got.check.state==='pass'?'Good shot.':got.check.state==='warn'?'Usable, but could be better:':'Not usable:'}</strong> `+(got.check.notes.length?'<ul>'+got.check.notes.map(n=>`<li>${esc(n)}</li>`).join('')+'</ul>':`Plate found with all ${got.found.n} holes, in the right place.`)}
 $('#lprev').disabled=i===0;$('#lnext').textContent=i===LENS_SHOTS.length-1?'Finish':got&&got.check.state!=='fail'?'Next shot':'Skip this shot';
 $('#lshots').innerHTML=LENS_SHOTS.map((s,k)=>{const g=LC.shots[k],st=g?g.check.state:'';return`<button class="lshot${k===i?' cur':''} ${st}" data-k="${k}" aria-label="Shot ${k+1}: ${esc(s.name)}${st?', '+st:''}">${g&&g.thumb?`<img src="${g.thumb}" alt="">`:shotSVG(s)}<span>${k+1}. ${esc(s.name)}</span><b>${st?lcBadge[st]:''}</b></button>`}).join('');
 $('#lshots').querySelectorAll('.lshot').forEach(b=>b.onclick=()=>{LC.cur=+b.dataset.k;renderLensCal()});
 const n=lcUsable().length,pass=LC.shots.filter(s=>s&&s.check.state==='pass').length;
 if(LC.mode==='quick'){const q=LC.quick;$('#lprog').textContent=!q?'Add the photo of the plates to start.':q.check.state==='fail'?'This photo can\'t be used: see what to fix above.':`${q.found.length} plates found. `+(q.check.state==='pass'?'Calibrate when ready.':'You can calibrate now, but fixing the points above gives a better result.');$('#lcal').disabled=!q||q.check.state==='fail'||!!LC.busy;$('#lcov').innerHTML=coverageSVG();renderLensResult();return}
 $('#lprog').textContent=`${pass} of ${LENS_SHOTS.length} shots passed, ${n} usable. `+(n<LC_MIN?`Calibrating needs at least ${LC_MIN} usable shots; all ${LENS_SHOTS.length} give the best result.`:n<LENS_SHOTS.length?`You can calibrate now, but every extra shot makes it more reliable.`:'All shots are in: calibrate when ready.');
 $('#lcal').disabled=n<LC_MIN||!!LC.busy;
 $('#lcov').innerHTML=coverageSVG();
 renderLensResult();
}
/* every plate found so far, drawn into one frame: shows which parts of the frame have been covered */
function coverageSVG(){
 const q=LC.mode==='quick'?LC.quick:null,w=q?q.w:LC.w,h=q?q.h:LC.h;if(!w||(LC.mode==='quick'&&!q))return'';const W=240,s=W/w,Hh=h*s,col={pass:'rgba(29,143,85,.35)',warn:'rgba(230,150,0,.35)'};
 const items=q?q.found.map(f=>({found:f,check:{state:q.check.state==='pass'?'pass':'warn'}})):LC.shots;
 const quads=items.map(g=>{if(!g||!g.found)return'';const q=[[0,0],[PLATE.w,0],[PLATE.w,PLATE.h],[0,PLATE.h]].map(p=>hApply(g.found.H,p[0],p[1]));return`<path d="M${q.map(p=>(p[0]*s).toFixed(1)+' '+(p[1]*s).toFixed(1)).join('L')}Z" fill="${col[g.check.state]}" stroke="#0b0b0b" stroke-width=".6"/>`}).join('');
 return`<svg viewBox="-1 -1 ${W+2} ${Hh+2}" role="img" aria-label="Where the plate has been in the frame"><rect width="${W}" height="${Hh}" fill="#ececec" stroke="#0b0b0b"/>${quads}</svg>`;
}
async function lcCheckFile(f,k){
 const im=await loadImageFile(f),g=greyOf(im.ctx.getImageData(0,0,im.w,im.h).data,im.w,im.h);
 const thumb=(()=>{const s=160/Math.max(im.w,im.h),c=document.createElement('canvas');c.width=Math.round(im.w*s);c.height=Math.round(im.h*s);c.getContext('2d').drawImage(im.canvas,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.7)})();
 if(LC.w&&(im.w!==LC.w||im.h!==LC.h)){const turned=im.w===LC.h&&im.h===LC.w;return{name:f.name,w:im.w,h:im.h,thumb,found:null,check:{state:'fail',notes:[turned?'This photo is turned the other way from the earlier ones. Hold the camera the same way (all landscape or all portrait) for every shot.':`This photo is ${im.w} × ${im.h}, but the earlier ones are ${LC.w} × ${LC.h}. Use the same camera, zoom and photo size for every shot, or start over.`]}}}
 const found=findPlate(g,im.w,im.h,5);
 return{name:f.name,w:im.w,h:im.h,thumb,found,check:checkShot(LENS_SHOTS[k],found,im.w,im.h)};
}
function lcStore(k,r){LC.shots[k]=r;if(r.found&&!LC.w){LC.w=r.w;LC.h=r.h}LC.res=null}
$('#lfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const k=LC.cur;LC.busy++;renderLensCal();
 try{const r=await lcCheckFile(f,k);lcStore(k,r);
  if(r.check.state==='pass'){const nx=LC.shots.findIndex((s,j)=>j>k&&!s);toast(`Shot ${k+1} passed`);if(nx>=0)LC.cur=nx}}
 catch(err){toast('Could not open that image');console.error(err)}
 LC.busy--;renderLensCal()};
/* several photos at once: each goes to the open shot it fits best */
$('#lbulk').onchange=async e=>{const files=[...e.target.files];e.target.value='';if(!files.length)return;LC.busy++;renderLensCal();let placed=0;
 for(const f of files){try{
  $('#lstepres').textContent=`Checking ${f.name}…`;await new Promise(r=>setTimeout(r,0));
  const r=await lcCheckFile(f,0);if(!r.found)continue;
  let best=-1,bs=1e9;LENS_SHOTS.forEach((s,k)=>{const old=LC.shots[k];if(old&&old.check.state==='pass')return;const c=checkShot(s,r.found,r.w,r.h),sc=c.notes.length*10+(old?5:0)+Math.hypot(c.at[0]-s.x,c.at[1]-s.y);if(sc<bs){bs=sc;best=k}});
  if(best<0)continue;
  lcStore(best,{...r,check:checkShot(LENS_SHOTS[best],r.found,r.w,r.h)});placed++}catch(err){console.error(err)}}
 LC.busy--;toast(`${placed} of ${files.length} photos matched to shots`+(placed<files.length?'; the rest had no plate, a different size, or no open shot':''));const nx=LC.shots.findIndex(s=>!s||s.check.state!=='pass');if(nx>=0)LC.cur=nx;renderLensCal()};
$('#lprev').onclick=()=>{if(LC.cur>0){LC.cur--;renderLensCal()}};
$('#lnext').onclick=()=>{if(LC.cur<LENS_SHOTS.length-1){LC.cur++;renderLensCal()}else $('#lcal').scrollIntoView({behavior:'smooth',block:'center'})};
$('#lreset').onclick=()=>{LC.shots=LENS_SHOTS.map(()=>null);LC.cur=0;LC.w=LC.h=0;LC.res=null;renderLensCal()};
$('#mquick').onclick=()=>{LC.mode='quick';LC.res=null;renderLensCal()};
$('#mguided').onclick=()=>{LC.mode='guided';LC.res=null;renderLensCal()};
/* quick mode: one photo with several plates */
function renderQuick(){
 $('#qsvg').innerHTML=platesSVG();const q=LC.quick,r=$('#qres');
 if(LC.busy){r.className='lres';r.textContent='Looking for the plates…';return}
 if(!q){r.className='lres';r.textContent='No photo yet.';return}
 r.className='lres '+q.check.state;r.innerHTML=`<strong>${q.check.state==='pass'?`Good photo: ${q.found.length} plates found, covering the corners and the middle.`:q.check.state==='warn'?`${q.found.length} plates found. Usable, but could be better:`:'Not usable:'}</strong>`+(q.check.notes.length?'<ul>'+q.check.notes.map(n=>`<li>${esc(n)}</li>`).join('')+'</ul>':'');
}
$('#qfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;LC.busy++;LC.res=null;renderLensCal();
 try{const im=await loadImageFile(f),g=greyOf(im.ctx.getImageData(0,0,im.w,im.h).data,im.w,im.h),found=findPlates(g,im.w,im.h);LC.quick={w:im.w,h:im.h,found,check:checkPlates(found,im.w,im.h)}}
 catch(err){toast('Could not open that image');console.error(err)}
 LC.busy--;renderLensCal()};
$('#lcal').onclick=()=>{
 if(LC.mode==='quick'){const q=LC.quick;if(!q||q.check.state==='fail')return;
  try{const r=calibrateLensPlates(q.found.map(f=>({obj:f.obj,img:f.holes})),q.w,q.h);LC.res={...r,shots:q.found.map((f,k)=>k),w:q.w,h:q.h}}catch(err){toast('Calibration failed: '+err.message);console.error(err);return}
  renderLensCal();return}
 const use=LC.shots.map((s,k)=>({s,k})).filter(o=>o.s&&o.s.found);if(use.length<LC_MIN)return;
 try{const r=calibrateLens(use.map(o=>({obj:o.s.found.obj,img:o.s.found.holes})),LC.w,LC.h);LC.res={...r,shots:use.map(o=>o.k),w:LC.w,h:LC.h}}
 catch(err){toast('Calibration failed: '+err.message);console.error(err);return}
 renderLensCal();
};
function renderLensResult(){
 const el=$('#lres'),R=LC.res;$('#lsave').disabled=!R;
 if(!R){el.innerHTML='';return}
 const v=lensVerdict(R.rms,Math.max(R.w,R.h)),label=k=>R.mode==='plates'?`plate ${k+1}`:`${k+1} (${esc(LENS_SHOTS[k].name)})`,med=[...R.per].sort((a,b)=>a-b)[R.per.length>>1],bad=R.shots.filter((k,j)=>R.per[j]>Math.max(3*med,1.5));
 el.innerHTML=`<p class="lres ${v.ok?'pass':'fail'}"><strong>${v.word}: average error ${R.rms.toFixed(2)} px.</strong> ${v.ok?'Below one pixel is what to aim for on a sharp photo.':'Retake blurry shots, check the plate is flat and fully in frame, and calibrate again.'}</p>`+
  (bad.length?`<p class="hint warn">${R.mode==='plates'?'These plates fit much worse than the rest; check they lie flat and are in focus':'These shots fit much worse than the rest and may be blurred or mismatched'}: ${bad.map(label).join(', ')}. Retake and calibrate again.</p>`:'')+
  (R.gaps.length?`<p class="lres fail"><strong>Not reliable near the edges of the frame.</strong> No plate reached the ${R.gaps.join(', ')} of the frame, so the correction there is a guess and can make sizes wrong. Add ${R.mode==='plates'?'a plate':'a shot'} there and calibrate again.</p>`:'')+
  `<p class="hint">Focal length ${R.cam.f.toFixed(0)} px, centre ${R.cam.cx.toFixed(0)}, ${R.cam.cy.toFixed(0)} · k1 ${R.cam.k1.toFixed(4)}, k2 ${R.cam.k2.toFixed(4)}, p1 ${R.cam.p1.toFixed(5)}, p2 ${R.cam.p2.toFixed(5)} · moves the frame's edges up to ${lensMaxShift(R.cam,R.w,R.h).toFixed(1)} px.</p>`+(R.mode==='plates'?'<p class="hint">Made from one photo of flat plates, so the focal length is a typical value rather than measured. This corrects the lens fully for tracing, but keep the camera in this position and at this zoom; use the guided photos for a handheld camera.</p>':'');
}
$('#lsave').onclick=()=>{const R=LC.res;if(!R)return;const name=$('#lname').value.trim()||'Camera '+(cameras().length+1);
 const c=R.cam,prof={id:'c'+uid(),name,mode:R.mode,w:R.w,h:R.h,f:c.f,cx:c.cx,cy:c.cy,k1:c.k1,k2:c.k2,p1:c.p1,p2:c.p2,rms:R.rms,n:R.shots.length,created:Date.now()};
 S.prefs.camera=prof.id;setCameras(cameras().concat(prof));toast(`${name} saved and picked for new photos`);$('#lname').value='';if(C.raw)openPhoto()};
/* a camera profile from a backup, checked; null if it isn't one */
function cleanCamera(c){if(!c||typeof c!=='object')return null;const o={id:String(c.id||'c'+uid()),name:String(c.name||'Camera').slice(0,80),mode:c.mode==='plates'?'plates':'photos',created:+c.created||Date.now()};
 for(const k of['w','h','f','cx','cy','k1','k2','p1','p2','rms','n']){o[k]=+c[k];if(!isFinite(o[k]))return null}return o.w>0&&o.h>0&&o.f>0?o:null}
$('#plstl2').onclick=()=>$('#plstl').click();
renderLensCal();
