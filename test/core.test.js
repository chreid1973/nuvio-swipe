import test from 'node:test';
import assert from 'node:assert/strict';
import {discoveryParams} from '../worker.js';
import {mutation,identities} from '../public/nuvio.js';
const url=q=>new URL('https://example.test/api/discover?'+q);
test('discovery excludes adult and future releases, validates input',()=>{const p=discoveryParams(url('mode=new&genre=28&page=2'));assert.equal(p.get('include_adult'),'false');assert.equal(p.get('with_genres'),'28');assert.equal(p.get('page'),'2');assert.ok(p.get('primary_release_date.gte'));assert.throws(()=>discoveryParams(url('mode=x')));assert.throws(()=>discoveryParams(url('page=501')));});
test('decade and classic constraints',()=>{const p=discoveryParams(url('mode=classic&decade=1980'));assert.equal(p.get('primary_release_date.gte'),'1980-01-01');assert.equal(p.get('primary_release_date.lte'),'1989-12-31');assert.throws(()=>discoveryParams(url('mode=classic&decade=2020')));});
const movie={id:123,external_ids:{imdb_id:'tt0123456'},title:'Example',vote_average:8,genres:[{name:'Drama'}]};
test('plan writes expected Nuvio fields, does not mislabel TMDB as IMDb',()=>{const x=mutation(movie,'save',2,'client',1234);assert.equal(x.rpc,'sync_push_library_items');assert.equal(x.body.p_profile_id,2);assert.equal(x.body.p_items[0].status,'plantowatch');assert.equal(x.body.p_items[0].content_id,'tt0123456');assert.equal(x.body.p_items[0].imdb_rating,null);assert.deepEqual(identities(movie),['tt0123456','tmdb:123']);});
test('watched writes movie with null episode and season',()=>{const x=mutation(movie,'watched',1,'client',1234);assert.equal(x.rpc,'sync_push_watched_items');assert.deepEqual(x.body.p_items[0],{content_id:'tt0123456',content_type:'movie',title:'Example',season:null,episode:null,watched_at:1234});});

test('read-only profile inspection returns library and watched data without mutations', async()=>{
  const {Nuvio}=await import('../public/nuvio.js');
  const n=new Nuvio(),calls=[];
  n.rpc=async(name,body)=>{calls.push({name,body});switch(name){
    case 'sync_pull_profiles':return [{profile_index:2,name:'Test'},{profile_index:3,name:'Locked'}];
    case 'sync_pull_profile_locks':return [{profile_index:3,pin_enabled:true}];
    case 'sync_pull_library':return [{content_id:'tt123',content_type:'movie',name:'Example',status:'plantowatch',private_field:'not returned'}];
    case 'sync_pull_watched_items':return [{content_id:'tt456',content_type:'series',title:'Series',season:1,episode:2}];
    default:throw Error('Unexpected RPC');
  }};
  const result=await n.inspect(2);
  assert.equal(result.library[0].title,'Example');assert.equal(result.library[0].status,'plantowatch');assert.equal(result.library[0].private_field,undefined);
  assert.equal(result.watched[0].episode,2);
  assert.ok(calls.every(c=>c.name.startsWith('sync_pull_')));
  assert.equal(calls.find(c=>c.name==='sync_pull_library').body.p_profile_id,2);
  await assert.rejects(n.inspect(3),/locked or unavailable/);
});

test('fixed write-test checks target, confirms individual movie and never repeats a confirmed write',async()=>{
  const {Nuvio,TEST_MOVIES}=await import('../public/nuvio.js');
  const n=new Nuvio(),calls=[],library=[],watched=[];
  n.rpc=async(name,body)=>{calls.push({name,body});if(name==='sync_pull_profiles')return [{profile_index:1,name:'Main'},{profile_index:2,name:'Test'},{profile_index:3,name:'Other'}];
    if(name==='sync_pull_profile_locks')return [];
    assert.equal(body.p_profile_id,2);
    if(name==='sync_pull_library')return library;
    if(name==='sync_pull_watched_items')return watched;
    if(name==='sync_push_library_items'){assert.equal(body.p_items.length,1);assert.equal(body.p_items[0].content_id,TEST_MOVIES.save.imdb_id);library.push(body.p_items[0]);return null;}
    if(name==='sync_push_watched_items'){assert.equal(body.p_items.length,1);assert.equal(body.p_items[0].content_id,TEST_MOVIES.watched.imdb_id);watched.push(body.p_items[0]);return null;}
    throw Error('Unexpected RPC');
  };
  await assert.rejects(n.writeTest('save',1,'client'),/limited/);
  await assert.rejects(n.writeTest('save',3,'client'),/limited/);
  assert.equal((await n.writeTest('save',2,'client')).result,'confirmed');
  assert.equal((await n.writeTest('save',2,'client')).result,'already');
  assert.equal((await n.writeTest('watched',2,'client')).result,'confirmed');
  assert.equal(calls.filter(c=>c.name.startsWith('sync_push_')).length,2);
  library.push({content_id:'tt0000000',content_type:'movie',status:'plantowatch'});
  await assert.rejects(n.writeTest('watched',2,'client'),/other entries/);
  assert.equal(calls.filter(c=>c.name.startsWith('sync_push_')).length,2);
});
test('unconfirmed write fails safely instead of retrying',async()=>{
  const {Nuvio}=await import('../public/nuvio.js');
  const n=new Nuvio();let writes=0;
  n.profiles=async()=>[{profile_index:2,name:'Test'}];n.inspect=async()=>({library:[],watched:[]});
  n.rpc=async()=>{writes++;return null};
  await assert.rejects(n.writeTest('save',2,'client'),/not confirmed/);assert.equal(writes,1);
});

test('swipe saves metadata and only one new movie; matching aliases and watched movies are not overwritten',async()=>{
  const {Nuvio}=await import('../public/nuvio.js');
  const n=new Nuvio(),library=[],watched=[],writes=[];
  n.rpc=async(name,body)=>{
    if(name==='sync_pull_profiles')return [{profile_index:1,name:'Test'},{profile_index:2,name:'Test'},{profile_index:3,name:'Other'},{profile_index:4,name:'Test'}];
    if(name==='sync_pull_profile_locks')return [{profile_index:4,pin_enabled:true}];
    assert.equal(body.p_profile_id,2);
    if(name==='sync_pull_library')return library;
    if(name==='sync_pull_watched_items')return watched;
    if(name==='sync_push_library_items'){writes.push(body);library.push(...body.p_items);return null;}
    if(name==='sync_push_watched_items'){writes.push(body);watched.push(...body.p_items);return null;}
    throw Error('Unexpected RPC');
  };
  const a={id:123,title:'Example',imdb_id:'tt0123456',poster_path:'/poster.jpg',backdrop_path:'/backdrop.jpg',overview:'Synopsis',release_date:'2010-01-01',genres:[{name:'Drama'}]};
  const b={id:456,title:'Another',imdb_id:'tt0123457'};
  for(const profile of [1,3,4])await assert.rejects(n.writeMovie(a,'save',profile,'client'),/limited/);
  assert.equal(writes.length,0);
  assert.equal((await n.writeMovie(a,'save',2,'client')).result,'confirmed');
  assert.equal(writes[0].p_items.length,1);
  assert.equal(library[0].poster,'https://image.tmdb.org/t/p/w500/poster.jpg');
  assert.equal(library[0].background,'https://image.tmdb.org/t/p/w1280/backdrop.jpg');
  assert.equal(library[0].release_info,'2010');
  assert.deepEqual(library[0].genres,['Drama']);
  assert.equal((await n.writeMovie(a,'watched',2,'client')).result,'already');
  assert.equal((await n.writeMovie(b,'watched',2,'client')).result,'confirmed');
  assert.equal((await n.writeMovie(b,'save',2,'client')).result,'already');
  library.push({content_id:'tmdb:789',content_type:'movie',status:'watching'});
  assert.equal((await n.writeMovie({id:789,imdb_id:'tt1237890',title:'Alias'},'save',2,'client')).result,'already');
  assert.equal(writes.length,2);
});
test('swipe rejects missing IDs, unsupported actions and unconfirmed writes',async()=>{
  const {Nuvio}=await import('../public/nuvio.js');
  const n=new Nuvio();let writes=0;
  n.profiles=async()=>[{profile_index:2,name:'Test'}];n.inspect=async()=>({library:[],watched:[]});
  n.rpc=async()=>{writes++;return null;};
  await assert.rejects(n.writeMovie({title:'No ID'},'save',2,'client'),/valid ID/);
  await assert.rejects(n.writeMovie(movie,'skip',2,'client'),/Unsupported/);
  assert.equal(writes,0);
  await assert.rejects(n.writeMovie(movie,'watched',2,'client'),/not confirmed/);
  assert.equal(writes,1);
});
