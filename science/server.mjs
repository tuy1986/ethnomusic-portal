import { createServer } from 'node:http';
import { createReadStream, readFileSync, realpathSync, statSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, extname, sep } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { openCatalog } from './store.mjs';

const root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
const database=resolve(process.env.SCIENCE_DB || '.science-data/catalog.sqlite');
mkdirSync(dirname(database),{recursive:true});
const store=openCatalog(database);
const token=process.env.SCIENCE_ADMIN_TOKEN;
const mimeTypes={
  '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml',
  '.mp3':'audio/mpeg','.mp4':'video/mp4','.ogg':'audio/ogg','.wav':'audio/wav','.glb':'model/gltf-binary',
  '.pdf':'application/pdf','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2'
};
const allowedUploads=new Set(['application/pdf','image/jpeg','image/png','image/webp','audio/mpeg','audio/ogg','audio/wav','video/mp4','model/gltf-binary','text/plain']);
const slug='([a-z0-9-]+)';
const adminMatch=new RegExp(`^/api/science/admin/(materials|terms|files)/${slug}(?:/${slug})?$`);
const fileMatch=new RegExp(`^/api/science/files/${slug}/${slug}$`);
const detailMatch=new RegExp(`^/api/science/materials/${slug}$`);
const escapeHtml=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);

function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}

function authorized(req){
  const prefix='Bearer ';
  const auth=req.headers.authorization || '';
  if(!token || !auth.startsWith(prefix))return false;
  const a=Buffer.from(auth.slice(prefix.length)),b=Buffer.from(token);
  return a.length===b.length && timingSafeEqual(a,b);
}

async function readJson(req,limit=128*1024){
  if(!req.headers['content-type']?.startsWith('application/json'))throw new Error('Ожидается JSON.');
  let size=0;
  const chunks=[];
  for await(const chunk of req){
    size+=chunk.length;
    if(size>limit)throw new Error('Превышен допустимый размер запроса.');
    chunks.push(chunk);
  }
  const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!data || typeof data!=='object' || Array.isArray(data))throw new Error('Ожидается JSON-объект.');
  return data;
}

function sendBytes(req,res,contentType,size,stream,headers={}){
  res.setHeader('Content-Type',contentType);
  res.setHeader('Accept-Ranges','bytes');
  for(const [key,value] of Object.entries(headers))res.setHeader(key,value);
  let start=0,end=size-1;
  if(req.headers.range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(match && (match[1] || match[2]) && size){
      start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
      end=match[1]&&match[2]?Math.min(end,Number(match[2])):end;
    }
    if(!match || (!match[1]&&!match[2]) || start>end || start>=size){
      res.writeHead(416,{'Content-Range':`bytes */${size}`});
      return res.end();
    }
    res.statusCode=206;
    res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  res.setHeader('Content-Length',Math.max(0,end-start+1));
  if(req.method==='HEAD'||!size)return res.end();
  stream(start,end);
}

async function api(req,res,url){
  const {pathname,searchParams}=url;
  const isAdmin=authorized(req);
  if(pathname.startsWith('/api/science/admin/')){
    if(!isAdmin)return json(res,token?401:503,{error:token?'Требуется ключ доступа.':'Доступ администратора не настроен.'});
    if(req.method==='GET'&&pathname==='/api/science/admin/data'){
      return json(res,200,{groups:store.groups(),terms:store.terms(),materials:store.adminMaterials()});
    }
    const match=adminMatch.exec(pathname);
    if(req.method==='GET'&&match?.[1]==='files'&&!match[3])return json(res,200,store.fileList(match[2],true));
    if(req.method!=='PUT'||!match)return json(res,404,{error:'Операция не найдена.'});
    const [,entity,id,sub]=match;
    try {
      const data=await readJson(req,entity==='files'?12*1024*1024:128*1024);
      if(entity==='materials'&&!sub) {
        const previous=store.material(id,true);
        delete data.files;
        store.saveMaterial(id,{...data,files:previous?.files});
      } else if(entity==='terms'&&sub){
        store.saveTerm(id,sub,data);
      } else if(entity==='files'&&sub){
        if(data.base64===undefined)store.updateFile(id,sub,data);
        else {
          if(!allowedUploads.has(data.mime)||typeof data.base64!=='string')throw new Error('Этот формат файла не поддерживается.');
          const body=Buffer.from(data.base64,'base64');
          if(body.length>8*1024*1024)throw new Error('Файл превышает 8 МБ.');
          const extract=data.mime==='application/pdf'
            ? spawnSync('pdftotext',['-','-'],{input:body,encoding:'utf8',timeout:3000,maxBuffer:512*1024}).stdout
            : data.mime==='text/plain' ? body.toString('utf8') : '';
          store.saveFile(id,sub,{...data,body,extract:extract?.slice(0,200000)});
        }
      } else return json(res,404,{error:'Операция не найдена.'});
      return json(res,200,{saved:true});
    } catch(error) {
      return json(res,400,{error:error.message});
    }
  }
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'Метод не поддерживается.'});
  if(pathname==='/api/science/materials')return json(res,200,store.list(searchParams));
  const detail=detailMatch.exec(pathname);
  if(detail){
    const record=store.material(detail[1]);
    if(!record)return json(res,404,{error:'Материал не найден.'});
    const uploads=store.restricted(record)?[]:store.fileList(record.id,false);
    return json(res,200,{record:store.publicRecord(record),related:store.findRelated(record.id,record),terms:store.terms(),uploads});
  }
  const file=fileMatch.exec(pathname);
  if(file){
    const [,id,fileId]=file;
    const record=store.material(id,isAdmin);
    const entry=record&&(isAdmin||!store.restricted(record))&&store.file(id,fileId,isAdmin);
    if(!entry)return json(res,404,{error:'Файл недоступен.'});
    const download=searchParams.has('download');
    if(download&&!entry.downloadable)return json(res,403,{error:'Скачивание недоступно.'});
    const headers={
      'Cache-Control':'private, no-store',
      'Content-Disposition':`${download?'attachment':'inline'}; filename*=UTF-8''${encodeURIComponent(entry.name).replaceAll("'",'%27')}`
    };
    return sendBytes(req,res,entry.mime,entry.body.byteLength,(start,end)=>res.end(entry.body.subarray(start,end+1)),headers);
  }
  return json(res,404,{error:'Запрос не найден.'});
}

function staticAsset(req,res,url){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
  const path=decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'portal-prototype.html';
  const fileType=extname(path).toLowerCase();
  const publicPath=/^(public|prototype)\//.test(path);
  if(path.split('/').some(part=>!part||part.startsWith('.')) || (!publicPath && !/^[\w-]+\.(html|js|css)$/.test(path))) {
    res.writeHead(404);return res.end('Страница не найдена.');
  }
  try {
    const file=realpathSync(resolve(root,path));
    if(!file.startsWith(root+sep) || (publicPath && !file.startsWith(resolve(root,path.split('/')[0])+sep)))throw new Error();
    const stat=statSync(file);
    if(!stat.isFile())throw new Error();
    if(path==='science.html' && (url.searchParams.has('record') || url.searchParams.has('entity'))){
      const id=url.searchParams.get('record');
      const kind=url.searchParams.get('entity');
      const entry=id?store.material(id):['author','collection'].includes(kind)
        ? store.terms().find(t=>t.kind===kind&&t.id===url.searchParams.get('id')) : null;
      const title=entry?.title||entry?.label||'Материал не найден';
      const markup=readFileSync(file,'utf8').replace(/<title>[^<]*<\/title>/,()=>`<title>${escapeHtml(title)} — Научная деятельность</title>`)
        .replace(/(<meta name="description" content=")[^"]*(">)/,(_,start,end)=>start+escapeHtml(entry?.abstract||entry?.description||title)+end);
      res.writeHead(entry?200:404,{'Content-Type':mimeTypes['.html'],'Cache-Control':'no-cache'});
      return res.end(req.method==='HEAD'?undefined:markup);
    }
    return sendBytes(req,res,mimeTypes[fileType]||'application/octet-stream',stat.size,(start,end)=>{
      const stream=createReadStream(file,{start,end});
      stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);
    });
  } catch {
    res.writeHead(404);return res.end('Страница не найдена.');
  }
}

createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  try {
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/science/'))await api(req,res,url);
    else staticAsset(req,res,url);
  } catch(error) {
    if(!res.headersSent)json(res,500,{error:'Не удалось выполнить запрос.'});
    else res.destroy();
    console.error(error.message);
  }
}).listen(Number(process.env.PORT||3000),process.env.HOSTNAME_BIND||'127.0.0.1',()=>console.log('Science catalog server ready.'));
