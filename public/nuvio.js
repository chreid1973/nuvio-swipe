// Published client key from 3HPM's existing Library Catalog integration. Not a secret.
export const BASE='https://api.nuvio.tv';
const KEY='sb_publishable_1Clq8rlTVACkdcZuqr6_AD__xUUC_EN';
export const identities=m=>[m.imdb_id,m.external_ids?.imdb_id,'tmdb:'+m.id].filter(Boolean);
export function mutation(movie, action, profile, client, now=Date.now()){
  if(!['save','watched'].includes(action))throw Error('Unsupported write action');
  const content_id=identities(movie).find(x=>/^tt\d+$/.test(x))||'tmdb:'+movie.id;
  const item=action==='save'?{content_id,content_type:'movie',name:movie.title,poster:movie.poster_path?'https://image.tmdb.org/t/p/w500'+movie.poster_path:null,poster_shape:'POSTER',background:movie.backdrop_path?'https://image.tmdb.org/t/p/w1280'+movie.backdrop_path:null,description:movie.overview||null,release_info:movie.release_date?.slice(0,4)||null,imdb_rating:null,genres:(movie.genres||[]).map(g=>g.name),addon_base_url:null,added_at:now,status:'plantowatch',status_updated_at:now}:{content_id,content_type:'movie',title:movie.title,season:null,episode:null,watched_at:now};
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
  async write(movie,action,profile,client){
    const profiles=await this.profiles();
    if(!profiles.some(p=>p.profile_index===profile))throw Error('Profile is locked or unavailable.');
    const existing=await this.snapshot(profile);
    if(identities(movie).some(x=>existing.has(x)))return 'already';
    const {rpc,body}=mutation(movie,action,profile,client);
    await this.rpc(rpc,body);
    const check=await this.snapshot(profile,action==='save'?'library':'watched_items');
    if(!identities(movie).some(x=>check.has(x)))throw Error('Write not confirmed. Check Nuvio before retrying.');
    return 'confirmed';
  }
}
