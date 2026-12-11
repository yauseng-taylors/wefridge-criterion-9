const app=document.querySelector('#app');
const status=document.querySelector('#status');
const sound=document.querySelector('#sound');
const fridges=['SS15','SS18'];
let draft={},audio,enabled=true,busy=false,screenVersion=0;
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(id,label,primary=false)=>'<button id="'+id+'" class="'+(primary?'primary':'')+'">'+label+'</button>';
const link=(route,label)=>'<a class="action" href="#'+route+'">'+label+'</a>';
const on=(id,fn)=>document.getElementById(id)?.addEventListener('click',fn);
function screen(role,title,body){
  document.body.classList.toggle('public-shell',role==='D01'||role==='D06'||/visitor|public batch/i.test(role));
  screenVersion++;
  status.textContent='';
  app.innerHTML='<div class="eyebrow">'+role+'</div><h1 tabindex="-1">'+title+'</h1>'+body;
  document.querySelector('#workspace').textContent=/visitor|public batch/i.test(role)?'Visitor view':'Donor workspace';
  app.querySelector('h1').focus({preventScroll:true});window.scrollTo(0,0);
}
function unlockAudio(){
  if(!enabled)return;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(Audio){audio??=new Audio();if(audio.state==='suspended')audio.resume().catch(()=>{});}
}
document.addEventListener('click',unlockAudio);
sound.onclick=()=>{enabled=!enabled;sound.textContent=enabled?'Sound on':'Sound off';sound.setAttribute('aria-pressed',String(enabled))};
function tone(success){
  if(!enabled||!audio)return;
  (success?[523,784]:[392,330]).forEach((hz,i)=>{
    const start=audio.currentTime+i*.15,osc=audio.createOscillator(),gain=audio.createGain();
    osc.frequency.value=hz;gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(.095,start+.02);
    gain.gain.exponentialRampToValueAtTime(.0001,start+.14);
    osc.connect(gain).connect(audio.destination);osc.start(start);osc.stop(start+.15);
  });
}
async function api(url,options){
  const res=await fetch(url,options),data=await res.json();
  if(!res.ok)throw Error(data.error||'Try again.');
  return data;
}
const drawer=document.querySelector('#drawer');
on('menu',()=>drawer.showModal());on('closeMenu',()=>drawer.close());
drawer.querySelectorAll('a').forEach(a=>a.onclick=()=>drawer.close());
function card(title,description,kind='',caption=''){
  return '<section class="panel '+kind+'">'+(caption?'<div class="kicker">'+caption+'</div>':'')+'<h2>'+title+'</h2>'+description+'</section>';
}
function task(title,intro,content,actions,context=draft.fridge+' / Donor drop-off'){
  screen(context,title,'<p class="lead">'+intro+'</p><div class="task-content">'+content+'</div><div class="task-actions">'+actions+'</div>');
}
const previewPhoto=()=>'<img class="food-shot" alt="'+(draft.photo?'Your donation':'Sample nasi lemak')+'" src="'+(draft.photo||'/assets/food.jpg')+'">';
const footer=()=>card('Shared food. Shared responsibility.','<p>WeFridge connects neighbours, donors and fridge hosts through clear, timestamped information. Food is collected directly from community fridges.</p><small>SDG 2 · Zero Hunger　 /　 SDG 12 · Responsible Consumption and Production</small>','project-footer');
async function home(){
  screen('D01','Your donor workspace','<p>Neighbour A · Household donor</p>'+button('scan','Scan fridge QR',true)
    +card('Nearby food requests','<p>Bread · Fresh vegetables</p><small>Posted by SS15 host · Sample request</small>'+button('request','View food request'))
    +card('Your recent donations','<div id="recent">Loading donations…</div>')
    +button('account','My account')+'<small>At the fridge, scan its QR code to start your donation.</small>'+footer());
  const back=document.createElement('button');back.textContent='Back';app.prepend(back);back.onclick=()=>drawer.showModal();
  on('request',()=>{screen('D01R','Food request at SS15',card('Bread · Fresh vegetables','<p>SS15 Community Fridge · Sample host request</p>')+button('scan','Scan fridge QR',true)+button('back','Back'));on('scan',scanner);on('back',home)});
  on('account',()=>{screen('Donor workspace','My account',card('Neighbour A','<p>Household donor</p>')+button('back','Back'));on('back',home)});
  on('scan',scanner);
  const recent=document.querySelector('#recent');
  try{
    const rows=(await Promise.all(fridges.map(id=>api('/api/fridge/'+id)))).flat().sort((a,b)=>b.created.localeCompare(a.created));
    recent.innerHTML=rows.slice(0,4).map(b=>'<p><strong>'+escape(b.label)+' × '+b.portions+'</strong><small>'+b.fridge+' Community Fridge</small></p>'+link('batch/'+b.code,'More details')).join('')||'<p>No confirmed donations yet.</p>';
  }catch{recent.textContent='Recent donations could not be loaded.'}
}
async function canvasFrom(file,width){
  const url=URL.createObjectURL(file),image=new Image();
  try{
    image.src=url;await image.decode();
    const scale=Math.min(1,width/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);return canvas;
  }finally{URL.revokeObjectURL(url)}
}
function scanner(){
  screen('D06','Scan the fridge QR','<p>Scan the QR sticker to identify the fridge. Adding food requires a location check within 100 m.</p><section><img class="scene" src="/assets/guide.jpg" alt="Fridge sticker scanning guide"><h2>Locate the fridge QR</h2><p>Centre the fridge sticker in the guide.</p></section><label class="capture">Scan fridge QR<input id="qr" type="file" accept="image/*" capture="environment"></label><details><summary>QR stickers and sample fridges</summary><a href="/stickers.html" target="_blank" rel="noopener">Open printable QR stickers</a><p>Choose a fridge for the classroom demonstration.</p>'+fridges.map(id=>button(id,id+' sample')).join('')+'</details>'+link('home','Donor workspace'));
  for(const id of fridges)on(id,()=>identified(id));
  const version=screenVersion;
  document.querySelector('#qr').onchange=async e=>{
    if(!e.target.files.length)return;
    try{
      const canvas=await canvasFrom(e.target.files[0],1280),ctx=canvas.getContext('2d');
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      const match=window.jsQR(pixels.data,pixels.width,pixels.height);
      const id=fridges.find(id=>match?.data==='wefridge:'+id);
      if(!id)throw Error('No WeFridge sticker recognised. Centre the whole QR and try again.');
      if(version===screenVersion)identified(id);
    }catch(err){if(version===screenVersion)status.textContent=err.message}
  };
}
function identified(id){
  draft={fridge:id,visit:crypto.randomUUID(),photo:'',label:'',suggestion:'',portions:5};
  screen('Fridge identified',id+' Community Fridge','<p>Check in within 100 metres. Your coordinates are used once and never saved.</p>'+button('gps','Check my location',true)+'<details><summary>Classroom location test</summary>'+button('near','Simulate within 100 m')+button('far','Simulate outside 100 m')+'</details>'+button('again','Scan again'));
  on('again',scanner);on('near',()=>{draft.check='demo';foodPhoto()});on('far',()=>warning());
  const version=screenVersion;
  on('gps',async()=>{
    try{
      const coords=(await api('/api/locations'))[id];
      if(!coords)throw Error('A verified fridge location has not been configured. Use the classroom location test.');
      if(!navigator.geolocation)throw Error('Location unavailable. Check browser permissions.');
      const pos=await new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(ok,fail,{enableHighAccuracy:true,timeout:12000,maximumAge:0}));
      if(version!==screenVersion)return;
      const rad=x=>x*Math.PI/180,[lat,lon]=coords,{latitude,longitude}=pos.coords;
      const a=Math.sin(rad(latitude-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(latitude))*Math.sin(rad(longitude-lon)/2)**2;
      if(12742000*Math.asin(Math.min(1,Math.sqrt(a)))>100)return warning();
      draft.check='location';foodPhoto();
    }catch(err){if(version===screenVersion)status.textContent=err.message||'Location unavailable. Try again.'}
  });
}
function warning(){
  screen('Check-in','Outside the check-in area','<section class="warning">Move within 100 m of '+draft.fridge+' before posting food.</section>'+button('retry','Retry check-in'));
  on('retry',()=>identified(draft.fridge));tone(false);
}
function foodPhoto(){
  task('Take a food photo','Within 100 m · '+draft.fridge+' Community Fridge',
    card('You’re at the right fridge','<p>Location is used once at check-in. Coordinates are not stored.</p>','forest','Check-in verified')
    +card('Camera preview','<p>Frame the food inside its container, then take the photo.</p>','sage')+previewPhoto(),
    '<label class="capture">Take photo<input id="food" type="file" accept="image/*" capture="environment"></label>'+button('back','Back to fridge')+'<details><summary>Demo photo</summary>'+button('sample','Continue with demo food')+'</details>');
  on('back',()=>identified(draft.fridge));
  on('sample',()=>{draft.photo='';reviewPhoto()});
  const version=screenVersion;
  document.querySelector('#food').onchange=async e=>{
    if(!e.target.files.length)return;
    try{const canvas=await canvasFrom(e.target.files[0],700);if(version!==screenVersion)return;draft.photo=canvas.toDataURL('image/jpeg',.7);reviewPhoto()}catch{status.textContent='Choose a readable food image.'}
  };
}
function reviewPhoto(){
  task('Review your photo','Within 100 m · '+draft.fridge+' Community Fridge',card('You’re at the right fridge','<p>Location is used once at check-in. Coordinates are not stored.</p>','forest','Check-in verified')+card(draft.photo?'Your food photo':'Sample food photo','<p>Use the photo below to create a pending label.</p>','sage')+previewPhoto(),button('use','Use this food photo',true)+button('retryPhoto','Retake photo'));
  on('use',analysePhoto);on('retryPhoto',foodPhoto);
}
async function analysePhoto(){
  draft.label='';draft.suggestion='';
  task('Identifying the food','Checking your photo against food categories.',previewPhoto(),button('manual','Enter food name manually'));
  on('manual',editLabel);
  const version=screenVersion;
  try{
    const result=await api('/api/recognise',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({photo:draft.photo})});
    if(version!==screenVersion)return;
    draft.suggestion=result.label;draft.score=result.score;draft.label=result.label;review();
  }catch(err){
    if(version!==screenVersion)return;
    task('Review the food label',escape(err.message),previewPhoto(),button('manual','Enter food name',true)+button('retry','Try recognition again'));
    on('manual',editLabel);on('retry',analysePhoto);
  }
}
function review(){
  task('Review the food label','Compare the suggested name with the food you brought.',previewPhoto()
    +card(escape(draft.suggestion||'No suggestion'),draft.score<0.5?'<p>Uncertain match. Check the food name before continuing.</p>':'<p>Check the suggested name against your food.</p>','forest','AI suggestion')
    +card('Donor’s label','<p>'+draft.portions+' portions</p>','sage'),
    (draft.suggestion?button('correct','Use suggested name',true):'')+button('custom','Edit food details')+button('retake','Back to photo'));
  on('correct',()=>{draft.label=draft.suggestion;correction()});on('custom',editLabel);on('retake',reviewPhoto);
}
function editLabel(){
  task('Edit food details','Enter the name and quantity on your container.','<form id="detailsForm"><label>Food name<input id="label" required maxlength="80"></label><label>Portions<input id="portions" type="number" required min="1" max="100"></label></form>',
    '<button class="primary" form="detailsForm">Review correction</button>'+button('cancel','Back'));
  document.querySelector('#label').value=draft.label;document.querySelector('#portions').value=draft.portions;
  document.querySelector('#detailsForm').onsubmit=e=>{e.preventDefault();const label=document.querySelector('#label').value.trim();if(!label){status.textContent='Enter a food name.';return}draft.label=label;draft.portions=Number(document.querySelector('#portions').value);correction()};
  on('cancel',review);
}
function correction(){
  task('Check your correction','Review the name and details before placing your food.',previewPhoto()+card(escape(draft.label),'<p>Original suggestion: '+escape(draft.suggestion||'Manually labelled')+'</p>','forest','Donor correction')+card('Donor-confirmed details','<p>'+draft.portions+' portions</p>','sage'),button('continue','Confirm label and continue',true)+button('edit','Edit food name'));
  on('continue',scenario);on('edit',editLabel);
}
function scenario(){
  task('Camera-assisted drop-off','Your location check is complete. Choose a sample visit to try the shelf match.',
    card('One pending label','<p>One pending food label belongs to this visit.</p>','forest','Demo / Clear match')+
    card('Two similar containers','<p>The camera will ask which container you placed.</p>','sage','Demo / Uncertain match'),
    button('clear','Try clear match',true)+button('uncertain','Try uncertain match'));
  on('clear',()=>placement(false));on('uncertain',()=>placement(true));
}
function placement(uncertain){
  task('Place your donation','Verified check-in · Neighbour A',card(escape(draft.label),'<p>'+draft.portions+' portions</p>','forest','Your pending label')+
    (uncertain?card('Vegetable rice','<p>Earlier pending donation · 4 portions</p>'):'')+
    card('Close the fridge door','<p>Place one labelled batch on the shelf. Closing the door checks it against your pending label.</p>','sage'),
    button('placed','I placed the food and closed the door',true)+button('edit','Back to demo visits'));
  on('edit',scenario);on('placed',()=>uncertain?choices():publish(false,false));
}
function choices(){
  task('Which batch did you place?','One new container appeared. Two pending labels look similar.',card('Match needs your help','<p>Choose the label on the container you just placed. Both posts are still pending.</p>','forest','Shelf match'),button('current',escape(draft.label)+' · '+draft.portions+' portions')+button('earlier','Vegetable rice · 4 portions (earlier donation)')+button('pending','Leave pending'));
  tone(false);
  for(const [id,earlier] of [['current',false],['earlier',true]])on(id,()=>{
    task('Confirm your match','Check this label against the container before publishing.',card(escape(earlier?'Vegetable rice':draft.label),'<p>'+(earlier?4:draft.portions)+' portions · '+draft.fridge+'</p>','forest','Selected label')+card('Only this post will go live','<p>The other donation stays pending until its own drop-off.</p>','sage'),button('publish','Confirm and publish',true)+button('choose','Choose a different label'));
    on('publish',()=>publish(true,earlier));on('choose',choices);
  });
  on('pending',()=>{screen('Donor workspace','Match left pending','<p>No public batch was created.</p>'+button('resume','Return to label choices')+link('fridge/'+draft.fridge,'View fridge profile'));on('resume',choices)});
}
async function publish(confirmed,earlier){
  if(busy)return;busy=true;
  const version=screenVersion;
  app.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
    const batch=await api('/api/batches',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft,label:earlier?'Vegetable rice':draft.label,portions:earlier?4:draft.portions,photo:earlier?'':draft.photo,match:confirmed?'confirmed':'clear'})});
    if(version!==screenVersion)return;
    task('Donation recorded',confirmed?'Your selection published the matched post.':'One clear camera match published your pending post.',
      card(escape(batch.label)+' · '+escape(batch.code.slice(0,8).toUpperCase()),'<p>'+batch.portions+' portions · '+batch.fridge+'</p>'+link('batch/'+batch.code,'Open published batch'),'forest','Published batch')+
      card(confirmed?'Donor confirmed match':'Camera matched',confirmed?'<p>You identified the new container.</p>':'<p>The new shelf object matched your pending label automatically.</p>','sage')+
      card('Unverified by host','<p>The batch is waiting for an in-person stock check.</p>'),
      link('fridge/'+batch.fridge,'View public fridge profile')+button('replay','Replay from QR scan',true)+link('home','Return to donor workspace'));
    on('replay',scanner);
    tone(true);
  }catch(err){status.textContent=err.message;app.querySelectorAll('button').forEach(b=>b.disabled=false)}finally{busy=false}
}
async function route(){
  const [page,id]=location.hash.slice(1).split('/');
  if(!['fridge','batch'].includes(page))return home();
  screen('Visitor view','Loading…','');const version=screenVersion;
  try{
    if(page==='fridge'&&fridges.includes(id)){
      const rows=await api('/api/fridge/'+id);if(version!==screenVersion)return;
      screen('Visitor fridge profile',id+' Community Fridge','<p>'+(id==='SS15'?'Jalan SS15/4':'SS18, Subang Jaya')+' · Open 24 hours</p>'+card('Fridge Details','<p>Donor drop-offs appear here after confirmation. Each batch shows its source and quantity.</p>')+'<section><h2>Food at this fridge</h2>'+(rows.length?rows.map(b=>'<section><h2>'+escape(b.label)+'</h2>'+b.portions+' portions · Donor confirmed<p><code>'+b.code+'</code></p>'+link('batch/'+b.code,'Open batch')+'</section>').join(''):'<p>No confirmed donations yet.</p>')+'</section>'+link('home','Donor workspace')+footer());
    }else{
      const b=await api('/api/batch/'+encodeURIComponent(id));if(version!==screenVersion)return;
      screen('Public batch record',escape(b.label),'<section>'+(b.photo?'<img alt="Donor food photo" src="'+b.photo+'">':'')+'<h2>'+b.fridge+' Community Fridge</h2>'+b.portions+' portions<p>Batch <code>'+b.code+'</code></p><small>Donor confirmed · Unverified by host</small></section>'+link('fridge/'+b.fridge,'View fridge profile')+link('home','Donor workspace'));
    }
  }catch(err){if(version===screenVersion)screen('Visitor view','Record unavailable','<p>'+escape(err.message)+'</p>'+link('home','Return to workspace'))}
}
window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{if(e.target.closest('a')?.getAttribute('href')==='#home'&&location.hash==='#home')home()});
route();

