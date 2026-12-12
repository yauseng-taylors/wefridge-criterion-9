import {mapFood} from './food-groups.mjs';
import {spawn} from 'node:child_process';

import {fileURLToPath} from 'node:url';

let running = false;
export async function recognise(req,res,json){
  if(running)return json(res,429,{error:'Photo recognition is busy. Try again in a moment.'});
  let raw='';
  for await(const chunk of req){
    raw+=chunk;
    if(raw.length>800000)return json(res,413,{error:'Choose a smaller photo.'});
  }
  let input;
  try{input=JSON.parse(raw)}catch{return json(res,400,{error:'Invalid image.'})}
  if(typeof input?.photo!=='string' || (!input.photo || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(input.photo)))
    return json(res,400,{error:'Choose a JPEG photo.'});
  if(running)return json(res,429,{error:'Photo recognition is busy.'});
  running=true;
  try{
    const bytes=Buffer.from(input.photo.split(',')[1],'base64');
    if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)return json(res,400,{error:'Choose a JPEG photo.'});
    const python=fileURLToPath(new URL(process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python',import.meta.url));
    const result=await new Promise((resolve,reject)=>{
      const worker=spawn(python,[fileURLToPath(new URL('classify.py',import.meta.url))],{windowsHide:true,stdio:['pipe','pipe','ignore']});
      const timer=setTimeout(()=>worker.kill(),30000);
      let output='';
      worker.stdout.on('data',chunk=>output+=chunk);
      worker.on('error',reject);
      worker.stdin.on('error',()=>{});
      worker.on('close',code=>{clearTimeout(timer);if(code===0)resolve(output);else reject(Error('Classifier unavailable'))});
      worker.stdin.end(bytes);
    });
    const prediction=JSON.parse(result);
    json(res,200,{...prediction,...mapFood(prediction.label),provider:'Swin Food-101'});
  }catch{json(res,503,{error:'Could not analyse this photo. Retry or enter the food name.'})}
  finally{running=false}
}
