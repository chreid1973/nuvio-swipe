const genres = new Set([28,12,16,35,80,99,18,10751,14,36,27,10402,9648,10749,878,10770,53,10752,37]);
const iso = d => d.toISOString().slice(0,10);
const daysAgo = n => iso(new Date(Date.now()-n*86400000));
export function discoveryParams(url) {
  const q=url.searchParams, mode=q.get('mode')||'popular', page=Number(q.get('page')||1);
  if(!['popular','new','gems','classic','random'].includes(mode)||!Number.isInteger(page)||page<1||page>500) throw Error('Invalid discovery request');
  const p=new URLSearchParams({include_adult:'false',include_video:'false',language:'en-US',page:String(page),'primary_release_date.lte':iso(new Date()),sort_by:'popularity.desc'});
  if(mode==='new') {p.set('primary_release_date.gte',daysAgo(90));p.set('sort_by','primary_release_date.desc');}
  if(mode==='gems'){p.set('vote_average.gte','7');p.set('vote_count.gte','100');p.set('vote_count.lte','2000');p.set('sort_by','vote_average.desc');}
  if(mode==='classic'){p.set('primary_release_date.lte','1999-12-31');p.set('vote_count.gte','100');}
  if(mode==='random') p.set('vote_count.gte','50');
  let genre=Number(q.get('genre')||0);if(genre){if(!genres.has(genre))throw Error('Invalid genre');p.set('with_genres',String(genre));}
  let decade=Number(q.get('decade')||0);if(decade){if(!Number.isInteger(decade)||decade<1900||decade>2030||decade%10)throw Error('Invalid decade');let start=decade+'-01-01',end=(decade+9)+'-12-31';if(start>(p.get('primary_release_date.lte')||''))throw Error('No releases in that range');p.set('primary_release_date.gte',[start,p.get('primary_release_date.gte')||''].sort().at(-1));p.set('primary_release_date.lte',[end,p.get('primary_release_date.lte')].sort()[0]);}
  return p;
}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export default {async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
  if(request.method!=='GET')return json({error:'Method not allowed'},405);
  if(url.pathname==='/api/health')return json({tmdb:Boolean(env.TMDB_TOKEN)});
  if(!env.TMDB_TOKEN)return json({error:'TMDB is not configured yet.'},503);
  let path,params;
  try {
    if(url.pathname==='/api/discover'){path='/discover/movie';params=discoveryParams(url);}
    else if(/^\/api\/movie\/[1-9]\d{0,9}$/.test(url.pathname)){path=url.pathname.slice(4);params=new URLSearchParams({language:'en-US',append_to_response:'external_ids'});}
    else return json({error:'Not found'},404);
  }catch(e){return json({error:e.message},400);}
  if(env.DISCOVERY_LIMIT){const {success}=await env.DISCOVERY_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});if(!success)return json({error:'Too many requests. Try again in a minute.'},429);}
  const cacheKey=new Request(url.origin+'/api/cache'+path+'?'+params);
  const cache=globalThis.caches?.default;
  const hit=await cache?.match(cacheKey);if(hit)return hit;
  try{
    const r=await fetch('https://api.themoviedb.org/3'+path+'?'+params,{headers:{Authorization:'Bearer '+env.TMDB_TOKEN,Accept:'application/json'},signal:AbortSignal.timeout(12000),redirect:'error'});
    if(!r.ok)return json({error:'TMDB request failed ('+r.status+').'},r.status===429?429:502);
    const out=new Response(await r.text(),{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=900','X-Content-Type-Options':'nosniff'}});
    if(cache)ctx.waitUntil(cache.put(cacheKey,out.clone()));return out;
  }catch{return json({error:'TMDB temporarily unavailable.'},502);}
}};
