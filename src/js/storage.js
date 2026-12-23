/* ---------- storage ---------- */
const S={mode:'local',db:null,uid:null,shapes:[],boards:[],prefs:{}};
const LS={get(k,d){let v=null;try{v=localStorage.getItem('tbm.'+k);const j=v?JSON.parse(v):d;return j==null||Array.isArray(j)!==Array.isArray(d)?d:j}
  catch(e){if(v)try{localStorage.setItem('tbm.'+k+'.unreadable',v);toast('The saved '+k+' could not be read. A copy was kept in this browser.')}catch(e2){}return d}},
 set(k,v){try{localStorage.setItem('tbm.'+k,JSON.stringify(v));return true}catch(e){console.warn(e);return false}}};
// Browser storage keeps all shapes under one key, and all boards under another. Each save changes only its own records in
// what is stored now, so a second tab's work, and records this version can't read, stay as they are.
const unsaved={shapes:new Map(),boards:new Map()}; // didn't fit in the browser's storage: tried again with the next save
function lsWrite(k,list){if(LS.set(k,list))return true;
 lsFull=true;setStore('Storage: full, not saved');toast('This browser\'s storage is full, so that was not saved. Back up the library, then delete some shapes.');return false}
let lsFull=false;
function lsPut(k,recs){for(const r of recs)unsaved[k].set(r.id,r);const list=LS.get(k,[]);for(const r of unsaved[k].values()){const i=list.findIndex(x=>x&&x.id===r.id);if(i<0)list.push(r);else list[i]=r}
 const ok=lsWrite(k,list);if(ok){unsaved[k].clear();lsOk()}return ok}
function lsDel(k,id){unsaved[k].delete(id);const list=LS.get(k,[]).filter(x=>!x||x.id!==id);if(lsWrite(k,list)&&unsaved[k].size)lsPut(k,[])}
function lsOk(){if(lsFull&&!unsaved.shapes.size&&!unsaved.boards.size){lsFull=false;setStore('Storage: this browser')}}
// Saves of one record go out one after another, in the order they were made.
const lines=new Map();
function inOrder(k,f){const p=(lines.get(k)||Promise.resolve()).then(f),q=p.catch(()=>{}).then(()=>{if(lines.get(k)===q)lines.delete(k)});lines.set(k,q);return p}
const copy=o=>JSON.parse(JSON.stringify(o));
// Records come from files and backups that can be damaged or edited by hand. Good ones pass through unchanged; bad numbers get
// a sensible value, and what can't be used at all is left out (in memory only: nothing stored is touched).
const finite=(v,d)=>{const n=v==null||v===''||typeof v==='object'?NaN:+v;return Number.isFinite(n)?n:d};
function tidyShape(s){if(!s||typeof s!=='object'||s.id==null||!Array.isArray(s.pts))return null;
 const pts=s.pts.map(p=>Array.isArray(p)?[finite(p[0],NaN),finite(p[1],NaN)]:[NaN]).filter(p=>p[0]===p[0]&&p[1]===p[1]);if(pts.length<3)return null;
 const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),span=a=>r2(a.reduce((m,v)=>Math.max(m,v),-1e9)-a.reduce((m,v)=>Math.min(m,v),1e9));
 const o={...s,id:String(s.id),name:s.name==null?'Tool':String(s.name),pts,w:finite(s.w,0)>0?+s.w:span(X),h:finite(s.h,0)>0?+s.h:span(Y),clr:Math.max(0,finite(s.clr,0)),depth:finite(s.depth,15)};
 if(s.folder!=null)o.folder=String(s.folder);return o}
function tidyItem(i,b){if(!i||typeof i!=='object')return null;const o={...i,x:finite(i.x,b.w/2),y:finite(i.y,b.h/2),rot:finite(i.rot,0),clr:Math.max(0,finite(i.clr,0)),depth:finite(i.depth,15)};
 if(i.kind==='label'){o.text=i.text==null?'':String(i.text);o.size=finite(i.size,0)>0?+i.size:8;o.amt=finite(i.amt,1)}
 else if(i.kind==='circle'||i.kind==='slot'){o.d=finite(i.d,0)>0?+i.d:25;o.len=finite(i.len,o.d)}
 return o}
function tidyBoard(b){if(!b||typeof b!=='object'||b.id==null)return null;
 const o={...b,id:String(b.id),name:b.name==null?'Board':String(b.name),w:finite(b.w,0)>0?+b.w:300,h:finite(b.h,0)>0?+b.h:200,t:finite(b.t,0)>0?+b.t:20,margin:Math.max(0,finite(b.margin,8))};
 const fix=l=>(Array.isArray(l)?l:[]).map(i=>tidyItem(i,o)).filter(Boolean);o.items=fix(b.items);if(b.stash!=null)o.stash=fix(b.stash);return o}
function tidyAll(list,f){const seen=new Set();return(Array.isArray(list)?list:[]).map(f).filter(r=>r&&!seen.has(r.id)&&seen.add(r.id))}
function setStore(txt){$('#store').textContent=txt}
const DESK=window.tbmDesktop||null; // set by the Windows desktop app (desktop/preload.js)
function useDisk(d){S.mode='disk';S.folder=d.folder;S.shapes=tidyAll(d.shapes,tidyShape);S.diskFolders=d.folders||[];S.boards=tidyAll(d.boards,tidyBoard);S.prefs=d.prefs||{};$('#diskbar').hidden=false;$('#diskpath').textContent=d.folder;setStore(d.portable?'Storage: portable folder beside the app':'Storage: folder on this PC')}
async function initStore(){
 if(DESK){
  try{
   const d=await DESK.load();useDisk(d);
   // first run: carry over anything saved in this app's browser storage
   if(!d.shapes.length&&!d.boards.length){const ls=tidyAll(LS.get('shapes',[]),tidyShape),lb=tidyAll(LS.get('boards',[]),tidyBoard);if(ls.length||lb.length){S.shapes=ls;S.boards=lb;S.prefs={...LS.get('prefs',{}),...S.prefs};for(const x of ls)await DESK.saveShape(x);for(const b of lb)await DESK.saveBoard(b);await DESK.savePrefs(S.prefs)}}
  }catch(e){console.error(e);S.shapes=tidyAll(LS.get('shapes',[]),tidyShape);S.boards=tidyAll(LS.get('boards',[]),tidyBoard);S.prefs=LS.get('prefs',{});setStore('Storage: library folder unavailable');toast('Could not open the library folder: '+e.message)}
  afterLoad();return;
 }
 S.shapes=tidyAll(LS.get('shapes',[]),tidyShape);S.boards=tidyAll(LS.get('boards',[]),tidyBoard);S.prefs=LS.get('prefs',{});
 setStore('Storage: this browser');afterLoad();
 // the installed app asks the browser not to clear its storage when the device runs low on space
 if(window.matchMedia&&matchMedia('(display-mode: standalone)').matches&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
 try{
  if(!window.claude||!claude.use)return;
  const [db,user]=await Promise.all([claude.use('db'),claude.use('user')]);
  const id=user?await user.id():null;
  if(!db||!id)return;
  const base=db.doc('data/users/'+id+'/lib');
  const cols={shapes:base.collection('shapes'),boards:base.collection('boards')},prefs=db.doc('data/users/'+id+'/prefs');
  setStore('Storage: loading your account…');
  const tm=new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),12000));
  const [sh,bo,pr]=await Promise.race([Promise.all([cols.shapes.get(),cols.boards.get(),prefs.get()]),tm]);
  S.db=db;S.cols=cols;S.prefsDoc=prefs;S.mode='db';
  const dbShapes=tidyAll(sh.docs.map(d=>({...d.data(),id:d.id})),tidyShape),dbBoards=tidyAll(bo.docs.map(d=>({...d.data(),id:d.id})),tidyBoard);
  // carry over anything saved only in this browser before account storage worked, once: what was carried over
  // before and is no longer in the account was deleted there
  const carried=new Set(LS.get('carried',[])),inDb=l=>new Set(l.docs.map(d=>d.id));
  const have=inDb(sh);const extra=S.shapes.filter(s=>!have.has(s.id)&&!carried.has(s.id));
  const haveB=inDb(bo);const extraB=S.boards.filter(b=>!haveB.has(b.id)&&!carried.has(b.id)&&b.items&&b.items.length);
  for(const x of S.shapes)if(have.has(x.id))carried.add(x.id);for(const b of S.boards)if(haveB.has(b.id))carried.add(b.id);
  S.shapes=dbShapes.concat(extra);S.boards=dbBoards.concat(extraB);
  if(pr.exists)S.prefs={...S.prefs,...pr.data()};
  for(const s of extra)if(await saveShape(s,true))carried.add(s.id);for(const b of extraB)if(await saveBoard(b))carried.add(b.id);
  LS.set('carried',[...carried]);
  setStore('Storage: your Claude account');afterLoad();
 }catch(e){setStore(S.mode==='db'?'Storage: your Claude account':'Storage: this browser only');console.warn(e)}
}
async function saveShape(s){
 if(S.mode==='local')return lsPut('shapes',[s]);
 const o=copy(s);
 try{await inOrder('s:'+s.id,()=>S.mode==='disk'?DESK.saveShape(o):S.cols.shapes.doc(s.id).set(o));return true}
 catch(e){toast(S.mode==='disk'?'Could not save to the library folder: '+e.message:'Could not save to your account: '+(e.code||e.message));return false}
}
async function saveShapes(list){if(S.mode==='local')return!list.length||lsPut('shapes',list)?list.length:0;let n=0;for(const s of list)if(await saveShape(s))n++;return n} // returns how many were saved
async function deleteShape(id){S.shapes=S.shapes.filter(s=>s.id!==id);picks.delete(id);if(S.mode==='local'){lsDel('shapes',id);return}
 try{await inOrder('s:'+id,()=>S.mode==='disk'?DESK.deleteShape(id):S.cols.shapes.doc(id).delete())}catch(e){toast('Delete failed: '+(e.code||e.message))}}
async function saveBoard(b){dirty.delete(b);if(S.mode==='local')return lsPut('boards',[b]);
 const o=copy(b);
 try{await inOrder('b:'+b.id,()=>S.mode==='disk'?DESK.saveBoard(o):S.cols.boards.doc(b.id).set(o));return true}catch(e){toast('Board not saved: '+(e.code||e.message));return false}}
async function deleteBoard(id){for(const b of dirty)if(b.id===id)dirty.delete(b);S.boards=S.boards.filter(b=>b.id!==id);if(S.mode==='local'){lsDel('boards',id);return}
 try{await inOrder('b:'+id,()=>S.mode==='disk'?DESK.deleteBoard(id):S.cols.boards.doc(id).delete())}catch(e){toast('Delete failed: '+(e.code||e.message))}}
// Board edits and settings are saved a moment after the last change, and at once when the page is hidden or closed.
const dirty=new Set();let bsaveT,prefT,prefDirty=false;
function boardDirty(b){dirty.add(b);clearTimeout(bsaveT);bsaveT=setTimeout(saveDirty,1200)}
function saveDirty(){clearTimeout(bsaveT);return Promise.all([...dirty].map(saveBoard))}
function savePrefs(){prefDirty=true;clearTimeout(prefT);prefT=setTimeout(writePrefs,600)}
async function writePrefs(){clearTimeout(prefT);if(!prefDirty)return;prefDirty=false;if(S.mode==='local'){if(!LS.set('prefs',S.prefs))toast('This browser\'s storage is full, so the settings were not saved.');return}
 const o=copy(S.prefs);try{await inOrder('prefs',()=>S.mode==='disk'?DESK.savePrefs(o):S.prefsDoc.set(o))}catch(e){console.warn(e);toast('Settings not saved: '+(e.code||e.message))}}
function flushSaves(){return Promise.all([saveDirty(),writePrefs()])}
window.addEventListener('pagehide',flushSaves);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushSaves()});
