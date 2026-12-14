export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname==='/api/planner') return handleSync(request,env,url);
    if(!['GET','HEAD'].includes(request.method)) return new Response(null,{status:405});
    const target=url.pathname==='/'?'/index.html':(['/planner','/planner/'].includes(url.pathname)?'/planner/index.html':url.pathname);
    const route=routes[target];
    if(!Array.isArray(route)) return new Response(null,{status:404});
    const [id,type]=route;
    const headers={'Content-Type':type,'ETag':'"'+id+'"','Access-Control-Allow-Origin':'*','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'};
    if(request.headers.get('If-None-Match')===headers.ETag) return new Response(null,{status:304,headers});
    if(request.method==='HEAD') return new Response(null,{headers});
    const compressed=Uint8Array.from(atob(objects[id]),c=>c.charCodeAt(0));
    return new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')),{headers});
  }
};
