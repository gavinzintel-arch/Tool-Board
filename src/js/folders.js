/* ---------- folders (tool groups) ---------- */
// A shape's folder is a name in shape.folder ('' = none). The desktop app keeps each folder as a subfolder of shapes\.
let libFolder='*',stationTyped=false;const picks=new Set();
function folderNames(){const set=new Map();const add=f=>{f=String(f||'').trim();if(f&&!set.has(f.toLowerCase()))set.set(f.toLowerCase(),f)};S.shapes.forEach(s=>add(s.folder));(S.diskFolders||[]).forEach(add);return[...set.values()].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))}
function canonFolder(f){f=String(f||'').trim().replace(/\s+/g,' ').slice(0,60);if(!f)return'';return folderNames().find(n=>n.toLowerCase()===f.toLowerCase())||f} // match an existing folder's spelling
const inFolder=f=>S.shapes.filter(s=>(s.folder||'')===f);
function renderFolders(){
 const names=folderNames();
 $('#folderlist').innerHTML=names.map(n=>`<option value="${esc(n)}">`).join('');
 const loose=inFolder('').length;
 if(libFolder!=='*'&&!(libFolder===''?loose&&names.length:names.includes(libFolder)))libFolder='*';
 $('#libfolder').innerHTML=`<option value="*">All tools (${S.shapes.length})</option>`+names.map(n=>`<option value="${esc('f:'+n)}">${esc(n)} (${inFolder(n).length})</option>`).join('')+(loose&&names.length?`<option value="">Not in a folder (${loose})</option>`:'');
 $('#libfolder').value=libFolder==='*'?'*':libFolder===''?'':'f:'+libFolder;
 $('#renamerow').hidden=!libFolder||libFolder==='*';if(document.activeElement!==$('#foldername'))$('#foldername').value=libFolder==='*'?'':libFolder;
 $('#folderhint').textContent=S.mode==='disk'?' Each folder is a subfolder of shapes in the library folder.':'';
 $('#pickinfo').textContent=picks.size+' tool'+(picks.size===1?'':'s')+' picked.';renderGenSrc();
}
function genSources(){const out=[{v:'p',t:`Picked tools (${picks.size})`,ids:[...picks]}];
 for(const n of folderNames())out.push({v:'f:'+n,t:`Folder: ${n} (${inFolder(n).length})`,ids:inFolder(n).map(s=>s.id),folder:n});
 out.push({v:'*',t:`All tools (${S.shapes.length})`,ids:S.shapes.map(s=>s.id)});return out}
function renderGenSrc(want){const sel=$('#gsrc'),cur=want||sel.value,srcs=genSources();
 sel.innerHTML=srcs.map(o=>`<option value="${esc(o.v)}">${esc(o.t)}</option>`).join('');
 // with nothing picked, start from a folder or all tools rather than an empty choice, unless it was chosen by hand
 sel.value=srcs.some(o=>o.v===cur)&&(cur!=='p'||picks.size||want==='p')?cur:(picks.size?'p':(srcs.length>2?srcs[1].v:'*'));
 if(!stationTyped)$('#gstation').value=genFolderName();
 $('#generate').disabled=!genIds().length}
function genSrc(){return genSources().find(o=>o.v===$('#gsrc').value)}
function genIds(){const o=genSrc();return o?o.ids.filter(id=>S.shapes.some(s=>s.id===id)):[]}
function genFolderName(){const o=genSrc();if(!o)return'';if(o.folder)return o.folder;if(o.v==='p'){const fs=new Set(genIds().map(id=>(S.shapes.find(s=>s.id===id)||{}).folder||''));if(fs.size===1)return[...fs][0]}return''}
function pickChanged(){$('#pickinfo').textContent=picks.size+' tool'+(picks.size===1?'':'s')+' picked.';renderGenSrc(picks.size?'p':undefined)}
$('#libfolder').onchange=()=>{const v=$('#libfolder').value;libFolder=v==='*'?'*':v===''?'':v.slice(2);renderLib();if(libFolder&&libFolder!=='*')renderGenSrc('f:'+libFolder)};
$('#gsrc').onchange=()=>{stationTyped=false;renderGenSrc($('#gsrc').value)};
$('#gstation').oninput=()=>{stationTyped=!!$('#gstation').value.trim()};
$('#pickall').onclick=()=>{for(const s of shownList())picks.add(s.id);renderLib();pickChanged()};
$('#pickclear').onclick=()=>{picks.clear();renderLib();pickChanged()};
$('#movepicked').onclick=async()=>{const name=canonFolder($('#movefolder').value);
 if(!picks.size){if(name&&S.mode==='disk'){try{await DESK.makeFolder(name);S.diskFolders=(S.diskFolders||[]).concat(name);renderLib();toast('Folder '+name+' made')}catch(e){toast('Could not make the folder: '+e.message)}}else toast('Pick some tools first');return}
 const was=new Set(),mv=S.shapes.filter(s=>picks.has(s.id)&&(s.folder||'')!==name);for(const s of mv){if(s.folder)was.add(s.folder);s.folder=name}const n=await saveShapes(mv);
 if(S.mode==='disk')for(const f of was)if(!inFolder(f).length)try{await DESK.removeFolder(f)}catch(e){}
 $('#movefolder').value='';renderLib();toast(n+' tool'+(n===1?'':'s')+(name?' moved to '+name:' taken out of their folder'))};
let mergeArm='';$('#folderrename').onclick=async()=>{let old=libFolder;const raw=$('#foldername').value.trim().replace(/\s+/g,' ').slice(0,60);if(!old||old==='*'||!raw||raw===old)return;
 const other=folderNames().find(n=>n.toLowerCase()===raw.toLowerCase()&&n!==old),name=other||raw;
 if(other&&mergeArm!==other){mergeArm=other;const b=$('#folderrename');b.textContent='Tap again to merge';toast(`There is already a folder ${other}. Tap again to put these tools in it.`);setTimeout(()=>{mergeArm='';b.textContent='Rename'},4000);return}
 const its=inFolder(old);
 // Windows sees Bits and bits as one folder, where saving under the new spelling would remove the file it just wrote: go through another name
 if(S.mode==='disk'&&raw.toLowerCase()===old.toLowerCase()){const tmp=old.slice(0,48)+' renaming';for(const s of its)s.folder=tmp;if(await saveShapes(its)<its.length){renderLib();return}try{await DESK.removeFolder(old)}catch(e){}old=tmp}
 for(const s of its)s.folder=name;const ok=await saveShapes(its)===its.length;
 if(S.mode==='disk'){S.diskFolders=(S.diskFolders||[]).filter(f=>f!==old);try{await DESK.removeFolder(old);if(!its.length){await DESK.makeFolder(name);S.diskFolders.push(name)}}catch(e){}} // an empty folder keeps existing under its new name
 libFolder=name;renderLib();renderGenSrc('f:'+name);if(ok)toast('Folder renamed to '+name)};

