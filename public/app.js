import {Nuvio,identities,isTestProfile,allowedTestData,testRecordPresent,TEST_MOVIES} from './nuvio.js?v=0.1.3';
const $=id=>document.getElementById(id), nuvio=new Nuvio();
const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const demo=[
{id:157336,poster_path:'/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',imdb_id:'tt0816692',title:'Interstellar',release_date:'2014-11-05',overview:'A group of explorers journeys beyond Earth in search of a new home for humanity.',genre_ids:[878,18]},
{id:120467,poster_path:'/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',imdb_id:'tt2278388',title:'The Grand Budapest Hotel',release_date:'2014-03-07',overview:'A hotel concierge and his young protégé are swept into an unexpected adventure.',genre_ids:[35,18]},
{id:603,poster_path:'/dXNAPwY7VrqMAo51EKhhCJfaGb5.jpg',imdb_id:'tt0133093',title:'The Matrix',release_date:'1999-03-31',overview:'A computer hacker discovers that the world is not what it seems.',genre_ids:[28,878]},
{id:329,poster_path:'/oU7Oq2kFAAlGqbU4VoAE36g4hoI.jpg',imdb_id:'tt0107290',title:'Jurassic Park',release_date:'1993-06-11',overview:'A visit to an extraordinary island theme park turns into a fight for survival.',genre_ids:[28,878]},
{id:550,poster_path:'/jSziioSwPVrOy9Yow3XhWIBDjq1.jpg',imdb_id:'tt0137523',title:'Fight Club',release_date:'1999-10-15',overview:'An insomniac meets an unconventional stranger and begins questioning his own life.',genre_ids:[18]},
{id:680,poster_path:'/vQWk5YBFWF4bZaofAbv0tShwBvQ.jpg',imdb_id:'tt0110912',title:'Pulp Fiction',release_date:'1994-10-14',overview:'Several intertwined stories unfold in the Los Angeles criminal underworld.',genre_ids:[18,80]}
].map(m=>({...m,demo:true}));
let skipped=new Set(load('ns-skipped',[])), guest=load('ns-guest',{}), count=load('ns-count',0), client=load('ns-client',null);
if(!client){client='nuvio-swipe-'+crypto.randomUUID();store('ns-client',client);}
let live=false,profile=null,profileName="",profileData=null,writeBusy=false,dataPage=0,exclude=new Set(),queue=[],current=null,page=1,total=1,busy=false,undo=null,generation=0;
const status=s=>{$('status').textContent=s};
const enable=()=>{for(const id of ['watched','skip','save','details'])$(id).disabled=busy||!current||!!profile&&['watched','save'].includes(id);$('undo').disabled=busy||!undo;$('connect').disabled=busy;for(const id of ['mode','genre','decade','reset','retry','openfilters','applyfilters'])$(id).disabled=busy;};
function draw(){
  $('count').textContent=count;
  $('title').textContent=current?.title||'No more movies';
  $('overview').textContent=current?.overview||'Try another discovery filter or reset skipped titles.';
  $('year').textContent=current?.release_date?.slice(0,4)||'';
  $('rating').textContent=current?.vote_average?'TMDB '+current.vote_average.toFixed(1):'';
  $('runtime').textContent=current?.runtime?current.runtime+' min':'';
  const p=current?.poster_path;$('poster').alt=current?current.title+' poster':'';$('fallbacktext').textContent=busy?'Loading…':current?'Poster unavailable':'No movie to show';$('poster').hidden=!p;$('fallback').hidden=!!p;if(p){const url='https://image.tmdb.org/t/p/w500'+p;if($('poster').getAttribute('src')!==url)$('poster').src=url;else if($('poster').complete&&!$('poster').naturalWidth){$('poster').hidden=true;$('fallback').hidden=false;}}else $('poster').removeAttribute('src');
  $('retry').hidden=!!current;
  enable();
}
$('poster').addEventListener('error',()=>{$('poster').hidden=true;$('fallback').hidden=false});
async function api(path){const r=await fetch('./api/'+path);const data=await r.json();if(!r.ok)throw Error(data.error||'Discovery unavailable');return data;}
const filters=()=>({mode:$('mode').value,genre:$('genre').value,decade:$('decade').value});
function filterSummary(){const f=filters();$('filtersummary').textContent=[$('mode').selectedOptions[0].textContent,f.genre!=='0'?$('genre').selectedOptions[0].textContent:'',f.decade!=='0'?$('decade').selectedOptions[0].textContent:''].filter(Boolean).join(' · ');}
let previousFilters=null;
$('openfilters').onclick=()=>{previousFilters=filters();$('filtersdialog').showModal();};
$('applyfilters').onclick=()=>{previousFilters=null;$('filtersdialog').close();filterSummary();restart();};
$('closefilters').onclick=()=>$('filtersdialog').close();
$('filtersdialog').addEventListener('close',()=>{if(previousFilters){for(const id of ['mode','genre','decade'])$(id).value=previousFilters[id];previousFilters=null;filterSummary();}});
$('about').onclick=()=>$('aboutdialog').showModal();$('closeabout').onclick=()=>$('aboutdialog').close();
function filtered(m){return skipped.has(m.id)||(!profile&&guest[m.id])||identities(m).some(x=>exclude.has(x));}
function demoFilter(){let {mode,genre,decade}=filters();return demo.filter(m=>(!Number(genre)||m.genre_ids.includes(Number(genre)))&&(!Number(decade)||Math.floor(Number(m.release_date.slice(0,4))/10)*10===Number(decade))&&(mode!=='classic'||Number(m.release_date.slice(0,4))<2000)&&mode!=='new'&&mode!=='gems');}
async function next(gen=generation){
  current=null;draw();
  try{
    let scans=0;
    while(gen===generation&&scans++<10){
      if(!queue.length){
        if(!live||page>total)break;
        const params=new URLSearchParams({...filters(),page:String(page++)});
        const data=await api('discover?'+params);
        if(gen!==generation)return;
        total=Math.min(data.total_pages||1,500);queue=data.results||[];if(filters().mode==='random') queue.sort(()=>Math.random()-.5);continue;
      }
      const candidate=queue.shift();if(filtered(candidate))continue;
      if(live){const detail=await api('movie/'+candidate.id);if(gen!==generation)return;Object.assign(candidate,detail);}
      if(filtered(candidate))continue;
      current=candidate;break;
    }
  }catch(e){if(gen===generation)status(e.message);}
  if(gen===generation)draw();
}
async function restart(){
  const gen=++generation;queue=[];current=null;page=1;total=1;undo=null;busy=true;draw();status('');
  if(!live){queue=demoFilter();if(filters().mode==='random')queue.sort(()=>Math.random()-.5);}
  try{await next(gen);}finally{if(gen===generation){busy=false;draw();}}
}
async function action(type){
  if(busy||!current)return;if(profile&&type!=='skip'){status('Use the isolated write test in View Nuvio data. Discovery cards cannot write yet.');return;}const m=current;busy=true;enable();undo=null;
  try{
    if(type==='skip'){skipped.add(m.id);store('ns-skipped',[...skipped]);undo={m,type};status('Skipped on this device.');}
    else if(!profile){guest[m.id]=type;store('ns-guest',guest);undo={m,type};status(type==='save'?'Saved locally in guest mode.':'Marked watched locally in guest mode.');}

    count++;store('ns-count',count);await next();
  }catch(e){status(e.message+' No local swipe recorded. If a request was sent, check Nuvio before retrying.');}
  finally{busy=false;draw();}
}
$('watched').onclick=()=>action('watched');$('save').onclick=()=>action('save');$('skip').onclick=()=>action('skip');
$('undo').onclick=()=>{if(busy||!undo)return;const {m,type}=undo;if(current)queue.unshift(current);if(type==='skip'){skipped.delete(m.id);store('ns-skipped',[...skipped]);}else{delete guest[m.id];store('ns-guest',guest);}current=m;undo=null;count=Math.max(0,count-1);store('ns-count',count);status('Local swipe reversed.');draw();};
$('reset').onclick=()=>{skipped.clear();store('ns-skipped',[]);previousFilters=null;$('filtersdialog').close();filterSummary();restart();};
$('retry').onclick=restart;
$('details').onclick=()=>{if(!current)return;$('infotitle').textContent=current.title;$('infotext').textContent=current.overview||'No description available.';$('info').showModal();};
$('closeinfo').onclick=()=>$('info').close();
let start=null;const card=$('card');card.style.touchAction='none';card.addEventListener('pointerdown',e=>{if(!current||busy)return;start={x:e.clientX,y:e.clientY};card.setPointerCapture(e.pointerId);});
card.addEventListener('pointermove',e=>{if(!start)return;let dx=e.clientX-start.x,dy=e.clientY-start.y;card.style.transform='translate('+dx*.35+'px,'+dy*.2+'px) rotate('+dx/40+'deg)';$('cue').textContent=Math.max(Math.abs(dx),Math.abs(dy))<30?'':Math.abs(dx)>Math.abs(dy)?dx>0?'PLAN TO WATCH':'WATCHED':dy>0?'SKIP':'DETAILS';});
function end(e,commit){if(!start)return;let dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;card.style.transform='';$('cue').textContent='';if(!commit||Math.max(Math.abs(dx),Math.abs(dy))<65)return;if(Math.abs(dx)>Math.abs(dy))action(dx>0?'save':'watched');else if(dy>0)action('skip');else $('details').click();}
card.addEventListener('pointerup',e=>end(e,true));card.addEventListener('pointercancel',e=>end(e,false));
document.addEventListener('keydown',e=>{if(e.target!==card||busy||!current)return;const fn={ArrowLeft:()=>action('watched'),ArrowRight:()=>action('save'),ArrowDown:()=>action('skip'),ArrowUp:()=>$('details').click()}[e.key];if(fn){e.preventDefault();fn();}});
$('connect').onclick=()=>{if(profile){nuvio.logout();profile=null;profileData=null;profileName='';exclude.clear();$('datarows').replaceChildren();$('writestatus').textContent='';$('viewdata').hidden=true;$('connect').textContent='Connect Nuvio';$('connection').textContent='Guest mode';restart();return;}$('loginform').hidden=false;$('profiles').hidden=true;$('loginstatus').textContent='';$('login').showModal();};
$('close').onclick=()=>$('login').close();
$('login').addEventListener('close',()=>{$('email').value='';$('password').value='';if(!profile)nuvio.logout();});
$('loginform').onsubmit=async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;$('loginstatus').textContent='Signing in…';try{await nuvio.login($('email').value,$('password').value);$('password').value='';$('loginstatus').textContent='Signed in. Reading unlocked profiles…';const profiles=await nuvio.profiles();if(!$('login').open){nuvio.logout();return;}if(!profiles.length)throw Error('No unlocked profiles available.');$('profile').replaceChildren(...profiles.map(p=>new Option(p.name||'Profile '+p.profile_index,p.profile_index)));$('loginform').hidden=true;$('profiles').hidden=false;$('loginstatus').textContent='';}catch(e){nuvio.logout();$('loginstatus').textContent=e.message+' If browser access is blocked, use guest mode.';}finally{b.disabled=false;$('password').value='';}};
function renderData(){
  const d=profileData;if(!d)return;const test=isTestProfile({name:profileName,profile_index:profile});$('datamode').textContent=test?'Test mode • Each write requires confirmation.':'Read-only • Titles stay in this browser session.';$('writepanel').hidden=!test;const allowed=test&&allowedTestData(d);$('testsave').disabled=writeBusy||!allowed||testRecordPresent(d,'save');$('testwatched').disabled=writeBusy||!allowed||testRecordPresent(d,'watched');$('testsave').querySelector('span').textContent=testRecordPresent(d,'save')?'Confirmed in library':'Add to Plan to Watch';$('testwatched').querySelector('span').textContent=testRecordPresent(d,'watched')?'Confirmed in watched history':'Mark as Watched';if(test&&!allowed)$('writestatus').textContent='This Test profile contains other data. Writes are blocked.';
  $('datatitle').textContent=profileName+' – Nuvio data';
  $('librarycount').textContent=d.library.length;
  $('watchedcount').textContent=d.watched.length;
  $('databreakdown').textContent='Library: '+d.library.filter(r=>r.type==='movie').length+' movies • '+d.library.filter(r=>r.type!=='movie').length+' other items. Watched: '+d.watched.filter(r=>r.type==='movie').length+' movie records • '+d.watched.filter(r=>r.type!=='movie').length+' other records.';
  const q=$('dataquery').value.trim().toLowerCase();
  const rows=d[$('datatype').value].filter(r=>!q||r.title.toLowerCase().includes(q)||r.id.toLowerCase().includes(q));
  const pages=Math.max(1,Math.ceil(rows.length/20));dataPage=Math.min(dataPage,pages-1);
  $('datarows').replaceChildren();
  for(const row of rows.slice(dataPage*20,dataPage*20+20)){
    const box=document.createElement('div');box.className='datarow';
    const title=document.createElement('strong');title.textContent=row.title;
    const meta=document.createElement('span');meta.textContent=[row.type,row.status,row.season!==null?'S'+row.season:'',row.episode!==null?'E'+row.episode:'',row.id].filter(Boolean).join(' · ');
    box.append(title,meta);$('datarows').append(box);
  }
  if(!rows.length){const p=document.createElement('p');p.textContent='No matching records returned.';$('datarows').append(p);}
  $('datapage').textContent=rows.length?((dataPage*20+1)+'–'+Math.min(rows.length,(dataPage+1)*20)+' of '+rows.length):'0 records';
  $('prevdata').disabled=dataPage===0;$('nextdata').disabled=dataPage>=pages-1;
}
function applyData(d){profileData=d;exclude=new Set([...d.library,...d.watched].filter(r=>r.type==='movie'&&r.id).map(r=>r.id));dataPage=0;renderData();}
$('viewdata').onclick=()=>{if(!profileData)return;renderData();$('data').showModal();};
$('closedata').onclick=()=>{if(!writeBusy)$('data').close();};$('data').addEventListener('cancel',e=>{if(writeBusy)e.preventDefault();});
$('datatype').onchange=$('dataquery').oninput=()=>{dataPage=0;renderData();};
$('prevdata').onclick=()=>{dataPage=Math.max(0,dataPage-1);renderData();};
$('nextdata').onclick=()=>{dataPage++;renderData();};
$('refreshdata').onclick=async()=>{const id=profile;if(!id||writeBusy)return;$('refreshdata').disabled=true;$('dataerror').textContent='Reading profile…';try{const d=await nuvio.inspect(id);if(profile===id){applyData(d);$('dataerror').textContent='Refresh complete.';}}catch(e){$('dataerror').textContent=e.message;}finally{$('refreshdata').disabled=false;}};
async function runWriteTest(action){
  if(writeBusy||!profile||!isTestProfile({profile_index:profile,name:profileName})||!allowedTestData(profileData)||testRecordPresent(profileData,action))return;
  const verb=action==='save'?'Add to Plan to Watch':'Mark as Watched';
  if(!window.confirm(verb+': '+TEST_MOVIES[action].title+' on the Test profile? This will change Nuvio.'))return;
  const target=profile;writeBusy=true;$('closedata').disabled=true;$('refreshdata').disabled=true;renderData();
  $('writestatus').textContent='Writing the test movie, then checking Nuvio…';
  try{
    const {result,data}=await nuvio.writeTest(action,target,client);
    if(profile!==target)return;
    applyData(data);$('datatype').value=action==='save'?'library':'watched';$('dataquery').value='';dataPage=0;renderData();
    $('writestatus').textContent=(result==='already'?'Already present in Nuvio: ':'Nuvio read-back confirmed: ')+TEST_MOVIES[action].title+' — '+verb+'. Check the Test profile in the official app.';
  }catch(e){$('writestatus').textContent=e.message+' Check the official Test profile and refresh before retrying.';}
  finally{writeBusy=false;$('closedata').disabled=false;$('refreshdata').disabled=false;renderData();}
}
$('testsave').onclick=()=>runWriteTest('save');
$('testwatched').onclick=()=>runWriteTest('watched');
$('activate').onclick=async()=>{$('activate').disabled=true;$('loginstatus').textContent='Reading library and watched records…';try{const id=Number($('profile').value);const name=$('profile').selectedOptions[0].textContent;const data=await nuvio.inspect(id);if(!$('login').open)return;profile=id;profileName=name;applyData(data);$('connection').textContent=(isTestProfile({profile_index:id,name})?'Test mode • ':'Read-only • ')+name;$('connect').textContent='Disconnect';$('viewdata').hidden=false;$('login').close();$('data').showModal();restart();}catch(e){$('loginstatus').textContent=e.message;}finally{$('activate').disabled=false;}};
try{live=(await api('health')).tmdb===true;}catch{}$('source').textContent=live?'TMDB discovery':'Preview · TMDB not configured';await restart();
