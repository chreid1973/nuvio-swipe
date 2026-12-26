// Published client key from 3HPM's existing Library Catalog integration. Not a secret.
export const BASE='https://api.nuvio.tv';
const KEY='sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';
export const identities=m=>[m.imdb_id,m.external_ids?.imdb_id,Number.isSafeInteger(m.id)&&m.id>0?'tmdb:'+m.id:null].filter(x=>typeof x==='string'&&/^(tt\d+|tmdb:[1-9]\d*)$/.test(x));
export const existingMovie=(data,m)=>[...data.library,...data.watched].some(r=>r.type==='movie'&&identities(m).includes(r.id));
export const confirmedMovie=(data,m,action)=>(action==='save'?data.library:data.watched).some(r=>r.type==='movie'&&identities(m).includes(r.id)&&r.status===(action==='save'?'plantowatch':'watched')&&(action==='save'||(r.season===null&&r.episode===null)));
export const TEST_MOVIES=Object.freeze({
  save:Object.freeze({id:157336,imdb_id:'tt0816692',title:'Interstellar',poster_path:'/yQvGrMoipbRoddT0ZR8tPoR7NfX.jpg',release_date:'2014-11-05',overview:'A group of explorers journeys beyond Earth in search of a new home for humanity.',genres:[{name:'Adventure'},{name:'Science Fiction'}]}),
  watched:Object.freeze({id:603,imdb_id:'tt0133093',title:'The Matrix',release_date:'1999-03-31'})
});
export const isTestProfile=p=>Number.isInteger(p?.profile_index)&&p.profile_index>1&&String(p.name||'').trim().toLowerCase()==='test';
export function testRecordPresent(data,action){
  const m=TEST_MOVIES[action];if(!m)return false;
  return (action==='save'?data.library:data.watched).some(r=>r.type==='movie'&&identities(m).includes(r.id)&&r.status===(action==='save'?'plantowatch':'watched')&&(action==='save'||(r.season===null&&r.episode===null)));
}
export function allowedTestData(data){
  return !!data&&data.library.every(r=>r.type==='movie'&&identities(TEST_MOVIES.save).includes(r.id)&&r.status==='plantowatch')&&data.watched.every(r=>r.type==='movie'&&identities(TEST_MOVIES.watched).includes(r.id)&&r.status==='watched'&&r.season===null&&r.episode===null);
}
export function mutation(movie, action, profile, client, now=Date.now()){
  if(!['save','watched'].includes(action))throw Error('Unsupported write action');
  const ids=identities(movie);
  if(!ids.length||typeof movie.title!=='string'||!movie.title.trim())throw Error('Movie is missing a valid ID or title.');
  const content_id=ids.find(x=>/^tt\d+$/.test(x))||ids[0];
  const image=(path,size)=>typeof path==='string'&&/^\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(path)?'https://image.tmdb.org/t/p/'+size+path:null;
  const item=action==='save'?{content_id,content_type:'movie',name:movie.title,poster:image(movie.poster_path,'w500'),poster_shape:'POSTER',background:image(movie.backdrop_path,'w1280'),description:movie.overview||null,release_info:movie.release_date?.slice(0,4)||null,imdb_rating:null,genres:(movie.genres||[]).map(g=>g.name),addon_base_url:null,added_at:now,status:'plantowatch',status_updated_at:now}:{content_id,content_type:'movie',title:movie.title,season:null,episode:null,watched_at:now};
  return {rpc:action==='save'?'sync_push_library_items':'sync_push_watched_items',body:{p_items:[item],p_profile_id:profile,p_origin_client_id:client}};
}
export class Nuvio {
  #session=null;
  async request(path,body,token){
    let headers={apikey:KEY,'Content-Type':'application/json'};if(token)headers.Authorization='Bearer '+token;
    let res;try{res=await fetch(BASE+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});}catch(e){throw Error(e.name==='TimeoutError'?'Nuvio timed out.':'Could not reach Nuvio directly from the browser (network or CORS).');}
    if(!res.ok)throw Error((path.startsWith('/auth/')?'Nuvio sign-in':'Nuvio '+path.split('/').at(-1))+' failed (HTTP '+res.status+').');
    const raw=await res.text();return raw?JSON.parse(raw):null;
  }
  async login(email,password){const s=await this.request('/auth/v1/token?grant_type=password',{email,password});if(!s?.access_token||!s?.user?.id)throw Error('Unexpected sign-in response.');this.#session=s;return s.user.id;}
  logout(){this.#session=null;}
  async rpc(name,body={}){if(!this.#session)throw Error('Sign in again.');return this.request('/rest/v1/rpc/'+name,body,this.#session.access_token);}
  async profiles(){
    const [profiles,locks]=await Promise.all([this.rpc('sync_pull_profiles'),this.rpc('sync_pull_profile_locks')]);
    if(!Array.isArray(profiles)||!Array.isArray(locks))throw Error('Cannot verify profile locks.');
    return profiles.filter(p=>Number.isInteger(p.profile_index)&&p.profile_index>=1&& !locks.some(l=>l.profile_index===p.profile_index&&l.pin_enabled!==false));
  }
  async rows(profile,kind){
    if(!Number.isInteger(profile)||profile<1||!['library','watched_items'].includes(kind))throw Error('Invalid profile or data type.');
    const out=[];
    for(let i=0;i<100;i++){
      const params=kind==='library'?{p_profile_id:profile,p_limit:500,p_offset:i*500}:{p_profile_id:profile,p_page:i+1,p_page_size:500};
      let rows;
      try{ rows=await this.rpc('sync_pull_'+kind,params); }
      catch(e){throw Error('Unable to read '+kind.replace('_',' ')+': '+e.message);}
      if(!Array.isArray(rows))throw Error('Unexpected '+kind+' response.');
      out.push(...rows);
      if(rows.length<500)return out;
    }
    throw Error('Profile is too large for this prototype.');
  }
  async inspect(profile){
    const profiles=await this.profiles();
    if(!profiles.some(p=>p.profile_index===profile))throw Error('Profile is locked or unavailable.');
    const [library,watched]=await Promise.all([this.rows(profile,'library'),this.rows(profile,'watched_items')]);
    const safe=(r,kind)=>({id:typeof r.content_id==='string'?r.content_id:'',type:typeof r.content_type==='string'?r.content_type:'unknown',title:String((kind==='library'?r.name:r.title)||r.content_id||'Untitled'),status:kind==='library'?String(r.status||'unspecified'):'watched',season:r.season??null,episode:r.episode??null});
    return {library:library.map(r=>safe(r,'library')),watched:watched.map(r=>safe(r,'watched'))};
  }
  async snapshot(profile,only=null){
    const out=new Set();
    for(const kind of only?[only]:['library','watched_items']){
      const rows=await this.rows(profile,kind);
      for(const r of rows)if(r.content_type==='movie'&&typeof r.content_id==='string'&&(!only||kind!=='library'||r.status==='plantowatch'))out.add(r.content_id);
    }
    return out;
  }
  async writeMovie(movie,action,profile,client){
    const {rpc,body}=mutation(movie,action,profile,client);
    const profiles=await this.profiles();
    if(!profiles.some(p=>p.profile_index===profile&&isTestProfile(p)))throw Error('Writes are limited to the unlocked, non-primary Test profile.');
    const existing=await this.inspect(profile);
    if(existingMovie(existing,movie))return {result:'already',data:existing};
    // One new record only; never replace an existing movie in either list.
    await this.rpc(rpc,body);
    const data=await this.inspect(profile);
    if(!confirmedMovie(data,movie,action))throw Error('Write not confirmed. Check Nuvio and refresh profile data before trying again.');
    return {result:'confirmed',data};
  }
  async writeTest(action,profile,client){
    const m=TEST_MOVIES[action];
    if(!Object.hasOwn(TEST_MOVIES,action)||!m)throw Error('Invalid test action.');
    const profiles=await this.profiles();
    if(!profiles.some(p=>p.profile_index===profile&&isTestProfile(p)))throw Error('Writes are limited to the unlocked, non-primary Test profile.');
    const existing=await this.inspect(profile);
    if(!allowedTestData(existing))throw Error('Test profile contains other entries. No write was attempted.');
    if(testRecordPresent(existing,action))return {result:'already',data:existing};
    const {rpc,body}=mutation(m,action,profile,client);
    // Only the explicitly requested fixed test record is sent. No deletion or bulk writes.
    await this.rpc(rpc,body);
    const data=await this.inspect(profile);
    if(!testRecordPresent(data,action))throw Error('Write not confirmed. Check Nuvio and refresh profile data before trying again.');
    return {result:'confirmed',data};
  }
}
