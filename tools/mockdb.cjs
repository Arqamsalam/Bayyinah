// Stand-in for the hosted page: same content rules (no outside sites, no Range), and a strict document store shared by "devices".
// With { open: true } it stands in for the public site instead, which allows both.
const http=require('http'),fs=require('fs'),path=require('path');
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.mp3':'audio/mpeg','.woff2':'font/woff2','.png':'image/png','.txt':'text/plain','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
exports.serve=(R,port,{open}={})=>new Promise(ok=>{const s=http.createServer((q,r)=>{let f=path.join(R,decodeURIComponent(q.url.split(/[?#]/)[0]));if(f.endsWith('/'))f+='index.html';if(!f.startsWith(R)||!fs.existsSync(f)){r.writeHead(404);return r.end()}
 const part=open&&/bytes=(\d+)-(\d*)/.exec(q.headers.range||''),size=fs.statSync(f).size;
 if(part){const from=+part[1],to=part[2]?+part[2]:size-1;r.writeHead(206,{'content-type':T[path.extname(f)],'accept-ranges':'bytes','content-range':`bytes ${from}-${to}/${size}`,'content-length':to-from+1});return fs.createReadStream(f,{start:from,end:to}).pipe(r)}
 r.writeHead(200,{'content-type':T[path.extname(f)],'content-length':fs.statSync(f).size,...(open?{}:{'content-security-policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' blob: data:"})});fs.createReadStream(f).pipe(r)}).listen(port,()=>ok(s))});
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const merge=(a,b)=>{const o={...a};for(const k in b){if(b[k]===null)delete o[k];else o[k]=obj(b[k])&&obj(o[k])?merge(o[k],b[k]):b[k]}return o};
exports.store=()=>{const docs={},pages=new Set();let writes=0,active={},log=[];
 const send=async(p,cache=false)=>{if(p.offline||p.page.isClosed())return;await p.page.evaluate(([d,c])=>window.__snap?.(d,c),[JSON.parse(JSON.stringify(docs)),cache]).catch(()=>{})};
 return {docs,log,get writes(){return writes},async attach(ctx,opt={}){const me={offline:false,delay:opt.delay??40,fail:0,hang:opt.hang??0};
  await ctx.exposeBinding('__db',async({page},op,id,data)=>{const rec=[...pages].find(x=>x.page===page);
   if(op==='sub'){me.page=page;pages.delete(rec);const p={page,get offline(){return me.offline}};pages.add(p);await new Promise(r=>setTimeout(r,me.delay+me.hang));await send(p);return}
   if(me.offline)return{code:'unavailable'};
   if(me.fail>0){me.fail--;return{code:'unavailable'}}
   if(active[id+op])log.push('OVERLAP '+id);
   await new Promise(r=>setTimeout(r,me.delay));
   if(JSON.stringify(data).includes('null'))log.push('NULL in '+id);
   if(op==='update'){if(!docs[id])return{code:'invalid_argument'};docs[id]=merge(docs[id],data)}else docs[id]=data;
   writes++;log.push(op+' '+id+' '+JSON.stringify(data).slice(0,120));for(const p of pages)send(p);return null});
  await ctx.addInitScript(opt2=>{if(opt2.signedOut){window.claude={use:async()=>null};return}
   const call=async(...a)=>{const e=await window.__db(...a);if(e)throw e};let nxt;
   window.__snap=(docs,cache)=>nxt?.({docs:Object.entries(docs).map(([id,d])=>({id,exists:true,data:()=>Object.freeze(d)})),metadata:{fromCache:cache,hasPendingWrites:false}});
   const col={doc:id=>({set:d=>call('set',id,d),update:d=>call('update',id,d)}),onSnapshot(n){nxt=n;window.__db('sub');return()=>{}}};
   window.__saves=[];window.claude={use:async n=>n==='db'?{collection:p=>{if(p!=='data/users/u_1')throw Error('bad path '+p);return col}}:n==='user'?{id:async()=>'u_1'}:n==='downloads'?{save:async f=>{window.__saves.push([f.filename,f.data.size??f.data.length]);return{status:'saved'}}}:null}},{signedOut:!!opt.signedOut});return me}}};
