import {recognise} from './recognition.mjs';
import http from 'node:http';
import {readFile, mkdir} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const root = new URL('./',import.meta.url);
await mkdir(new URL('data/',root),{recursive:true});
const db = new DatabaseSync(fileURLToPath(new URL('data/batches.sqlite',root)));
db.exec('CREATE TABLE IF NOT EXISTS batches (code TEXT PRIMARY KEY, visit TEXT UNIQUE, record TEXT NOT NULL)');
const fridges = ['SS15','SS18'];
const files = ['index.html','style.css','app.js','food-groups.mjs','stickers.html','assets/jsQR.js','assets/SS15.png','assets/SS18.png','assets/guide.jpg','assets/food.jpg'];
const mime = {html:'text/html',css:'text/css',js:'text/javascript',mjs:'text/javascript',png:'image/png',jpg:'image/jpeg'};
function json(res,status,data){
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
async function publish(req,res){
  let raw='';
  for await(const chunk of req){
    raw+=chunk;
    if(raw.length>800000)return json(res,413,{error:'Photo too large.'});
  }
  let input;
  try{input=JSON.parse(raw)}catch{return json(res,400,{error:'Invalid donation.'})}
  if(!input || !fridges.includes(input.fridge) || !['clear','confirmed'].includes(input.match) ||
     !['demo','location'].includes(input.check) || typeof input.label!=='string' ||
     !input.label.trim() || input.label.length>80 || !Number.isInteger(input.portions) ||
     input.portions<1 || input.portions>100 || !/^[a-z0-9-]{36}$/.test(input.visit) ||
     typeof input.photo!=='string' || (input.photo && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(input.photo)))
    return json(res,400,{error:'Check the batch details.'});
  const existing=db.prepare('SELECT record FROM batches WHERE visit=?').get(input.visit);
  if(existing)return json(res,200,JSON.parse(existing.record));
  const {safeUntil}=input;
  const wallTime=typeof safeUntil==='string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(safeUntil)
    ? Date.parse(safeUntil+':00Z') : NaN;
  // Round-trip the local clock to reject rolled-over dates such as 31 February.
  if(!Number.isFinite(wallTime)||new Date(wallTime).toISOString().slice(0,16)!==safeUntil||
     wallTime-8*3600000<=Date.now())
    return json(res,400,{field:'safeUntil',error:'Choose a future Safe until date and time (MYT).'});
  const detail=value=>typeof value==='string'?value.trim().slice(0,160):'';
  const halal=['Halal','Non-halal'].includes(input.halal)?input.halal:'Unsure';
  const record={type:detail(input.type),categories:detail(input.categories),allergens:detail(input.allergens),halal,safeUntil,code:randomUUID(),fridge:input.fridge,label:input.label.trim(),portions:input.portions,
    match:input.match,photo:input.photo,created:new Date().toISOString()};
  db.prepare('INSERT INTO batches VALUES (?,?,?)').run(record.code,input.visit,JSON.stringify(record));
  json(res,201,record);
}
const server=http.createServer(async(req,res)=>{
  try{
    const path=new URL(req.url,'http://localhost').pathname;
    if(path==='/api/recognise' && req.method==='POST')return await recognise(req,res,json);
    if(path==='/api/batches' && req.method==='POST')return await publish(req,res);
    if(req.method!=='GET')return json(res,405,{error:'Method unavailable'});
    if(path==='/api/locations'){
      const locations={};
      for(const id of fridges){
        const raw=process.env[id+'_COORDS'];
        if(raw && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(raw)){
          const coords=raw.split(',').map(Number);
          if(Math.abs(coords[0])<=90 && Math.abs(coords[1])<=180)locations[id]=coords;
        }
      }
      return json(res,200,locations);
    }
    if(path.startsWith('/api/fridge/')){
      const rows=db.prepare('SELECT record FROM batches WHERE json_extract(record,\'$.fridge\')=? ORDER BY rowid DESC').all(path.split('/').pop());
      return json(res,200,rows.map(({record})=>{const {photo,...summary}=JSON.parse(record);return summary}));
    }
    if(path.startsWith('/api/batch/')){
      const row=db.prepare('SELECT record FROM batches WHERE code=?').get(path.split('/').pop());
      return json(res,row?200:404,row?JSON.parse(row.record):{error:'Batch not found.'});
    }
    const file=path==='/'?'index.html':path.slice(1);
    if(!files.includes(file))return json(res,404,{error:'Page not found.'});
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()]});
    res.end(await readFile(new URL(file,root)));
  }catch{if(!res.headersSent)json(res,500,{error:'Unable to complete the request.'});else res.end()}
});
server.listen(Number(process.env.PORT||4173),process.env.HOST||'127.0.0.1',()=>console.log('WeFridge ready on port '+server.address().port));

