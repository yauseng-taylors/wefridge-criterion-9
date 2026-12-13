import {mapFood} from './food-groups.mjs';
const app=document.querySelector('#app');
const status=document.querySelector('#status');
const sound=document.querySelector('#sound');
const portionText=count=>count+(count===1?' portion':' portions');
const fridges=['SS15','SS18'];
let draft={},audio,enabled=true,busy=false,screenVersion=0;
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(id,label,primary=false)=>'<button id="'+id+'" class="'+(primary?'primary':'')+'">'+label+'</button>';
const link=(route,label)=>'<a class="action" href="#'+route+'">'+label+'</a>';
const on=(id,fn)=>document.getElementById(id)?.addEventListener('click',fn);
let stopScanner;
function screen(role,title,body){
  stopScanner?.();
  stopCue();
  document.body.classList.toggle('public-shell',role==='D01'||role==='D06'||/visitor|public batch/i.test(role));
  screenVersion++;
  status.textContent='';
  app.innerHTML='<div class="eyebrow">'+role+'</div><h1 tabindex="-1">'+title+'</h1>'+body;
  document.querySelector('#workspace').textContent=/visitor|public batch/i.test(role)?'Visitor view':'Donor workspace';
  app.querySelector('h1').focus({preventScroll:true});window.scrollTo(0,0);
}
// Each note is [frequency in Hz, start offset in seconds, duration in seconds].
const cues = {
  checkIn: [[523, 0, .14], [784, .11, .23]],
  outside: [[440, 0, .24], [294, .26, .32]],
  suggestion: [[988, 0, .23]],
  checkLabel: [[740, 0, .12], [587, .15, .19], [740, .36, .14]],
  verification: [[659, 0, .13], [659, .23, .13]],
  published: [[523, 0, .2], [659, .13, .2], [784, .26, .21], [1047, .4, .4]],
  error: [[330, 0, .12], [330, .16, .12], [247, .32, .22]]
};
let activeCue;
function unlockAudio(){
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!enabled || !Context) return;
  try {
    audio ??= new Context();
    if (audio.state !== 'running') audio.resume().catch(()=>{});
  } catch {
    // Visual feedback remains available if the browser blocks audio.
  }
}
document.addEventListener('click', unlockAudio, true);
function stopCue(){
  activeCue?.disconnect();
  activeCue = null;
}
sound.onclick = () => {
  enabled = !enabled;
  sound.textContent = enabled ? 'Sound on' : 'Sound off';
  sound.setAttribute('aria-pressed', String(enabled));
  if (enabled) unlockAudio();
  else stopCue();
};
function playCue(name){
  const notes = cues[name];
  const duration = Math.max(...notes.map(([, offset, length]) => offset + length));
  app.style.setProperty('--cue-time', duration + 's');
  app.querySelector('[data-feedback]')?.classList.add('playing');
  if (!enabled || !audio || audio.state === 'closed') return;
  stopCue();
  const output = audio.createGain();
  activeCue = output;
  output.connect(audio.destination);
  const now = audio.currentTime;
  for (const [frequency, offset, duration] of notes){
    const start = now + offset;
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.type = ['outside','error','verification'].includes(name) ? 'triangle' : 'sine';
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(.12, start + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(output);
    oscillator.start(start);
    oscillator.stop(start + duration);
  }
}
async function api(url,options){
  const res=await fetch(url,options),data=await res.json();
  if(!res.ok)throw Object.assign(Error(data.error||'Try again.'),{field:data.field});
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
const previewPhoto=()=>'<img class="food-shot" alt="Your donation" src="'+draft.photo+'">';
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
function fridgeFromCanvas(canvas){
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const match=window.jsQR(pixels.data,pixels.width,pixels.height);
  return fridges.find(id=>match?.data==='wefridge:'+id);
}
function scanner(){
  screen('D06','Scan the fridge QR','<p>Scan a QR sticker to identify the fridge and check whether you’re within 100 m of it.</p><section><img id="guide" class="scene" src="/assets/guide.jpg" alt="Fridge sticker scanning guide"><video id="preview" muted autoplay playsinline hidden aria-label="Live QR scanner"></video><h2>Locate the fridge QR</h2><p id="hint" role="status">Keep the entire QR code in view.</p></section>'+button('start-camera','Scan fridge QR',true)+link('home','Donor workspace'));
  const version=screenVersion;
  const video=document.getElementById('preview'),guide=document.getElementById('guide');
  const viewfinder = document.createElement('div');
  viewfinder.className = 'viewfinder';
  video.replaceWith(viewfinder);
  viewfinder.append(video);
  viewfinder.insertAdjacentHTML('beforeend','<div class="qr-frame" aria-hidden="true"><i class="scan-line"></i></div>');
  const start=document.getElementById('start-camera'),hint=document.getElementById('hint');
  const canvas=document.createElement('canvas');
  let stream,timer;
  function stop(){
    clearTimeout(timer);
    stream?.getTracks().forEach(track=>track.stop());
    stream=null;
    video.srcObject=null;
    video.hidden=true;
    guide.hidden=false;
    start.disabled=false;
  }
  stopScanner=()=>{stop();window.removeEventListener('pagehide',stop);stopScanner=null};
  window.addEventListener('pagehide',stop);

  function readFrame(){
    if(version!==screenVersion||!stream)return;
    if(video.readyState>=2&&video.videoWidth){
      const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
      canvas.width=Math.round(video.videoWidth*scale);
      canvas.height=Math.round(video.videoHeight*scale);
      canvas.getContext('2d',{willReadFrequently:true}).drawImage(video,0,0,canvas.width,canvas.height);
      const id=fridgeFromCanvas(canvas);
      if(id)return identified(id);
    }
    timer=setTimeout(readFrame,160);
  }
  start.onclick=async()=>{
    start.disabled=true;
    try{
      const opened=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
      if(version!==screenVersion){opened.getTracks().forEach(track=>track.stop());return}
      stream=opened;video.srcObject=stream;video.hidden=false;guide.hidden=true;
      await video.play();
      hint.textContent='Hold your camera steady over the QR code. It will scan automatically.';
      readFrame();
    }catch{
      if(version===screenVersion){stop();hint.textContent='Camera unavailable. Allow camera access in Safari, then tap Scan fridge QR again.'}
    }
  };
}
function outcomeIcon(kind){
  const mark = kind === 'outside'
    ? '<path d="M20 5 37 35H3Z"/><path d="M20 16v8m0 5v.2"/>'
    : '<circle cx="20" cy="20" r="17"/><path class="tick" d="m11 20 6 6 12-13"/>';
  const confetti = kind === 'published'
    ? Array.from({length:12},(_,i)=>'<i style="--angle:'+i*30+'deg"></i>').join('')
    : '';
  return '<span data-feedback aria-hidden="true" class="outcome '+kind+'"><svg viewBox="0 0 40 40">'+mark+'</svg>'+confetti+'</span>';
}
function identified(id){
  draft={fridge:id,visit:crypto.randomUUID(),photo:'',label:'',suggestion:'',portions:1};
  if(id==='SS18'){
    screen('Fridge check-in','SS18 Community Fridge','<section class="warning" role="alert">'+outcomeIcon('outside')+'<h2>Outside the 100 m drop-off area</h2><p>You’re too far from SS18 to post food. Scan the QR code at a nearby fridge to continue.</p></section>'+button('again','Scan another fridge',true)+link('home','Donor workspace'));
    playCue('outside');
  }else{
    draft.check='demo';
    screen('Fridge check-in','SS15 Community Fridge',card(outcomeIcon('inside')+'Within 100 m','<p>You can drop off food at this fridge.</p>','forest')+button('continue','Continue to food photo',true)+button('again','Scan another fridge'));
    on('continue',foodPhoto);playCue('checkIn');
  }
  on('again',scanner);
}
function foodPhoto(){
  task('Take a food photo','Within 100 m · '+draft.fridge+' Community Fridge',
    card('You’re at the right fridge','<p>Your donation will appear on the SS15 Community Fridge page once confirmed.</p>','forest','Check-in verified')
    +card('Food photo','<p>Frame the food inside its container, then take the photo.</p>','sage')
    +'<div class="photo-placeholder"><svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Your photo will appear here</span></div>',
    '<label class="capture">Take photo<input id="food" type="file" accept="image/*" capture="environment"></label>'+button('back','Back to fridge'));
  on('back',()=>identified(draft.fridge));
  const version=screenVersion;
  document.querySelector('#food').onchange=async e=>{
    if(!e.target.files.length)return;
    try{const canvas=await canvasFrom(e.target.files[0],700);if(version!==screenVersion)return;draft.photo=canvas.toDataURL('image/jpeg',.7);reviewPhoto()}catch{status.textContent='Choose a readable food image.'}
  };
}
function reviewPhoto(){
  task('Review your photo','Within 100 m · '+draft.fridge+' Community Fridge',card('You’re at the right fridge','<p>Your donation will appear on the SS15 Community Fridge page once confirmed.</p>','forest','Check-in verified')+card('Your food photo','<p>WeFridge will suggest a food name and typical food tags. Check them against your ingredients.</p>','sage')+previewPhoto(),button('use','Use this food photo',true)+button('retryPhoto','Retake photo'));
  on('use',analysePhoto);on('retryPhoto',foodPhoto);
}
async function analysePhoto(){
  draft.label='';draft.suggestion='';draft.score=null;draft.provider='';draft.type='';draft.categories='';draft.customTags=false;draft.customType=false;draft.allergens='';draft.halal='Unsure';draft.safeUntil='';
  task('Identifying the food','Checking your photo against food categories.',
    '<div class="analysing">'+previewPhoto()+'<i class="scan-line" aria-hidden="true"></i></div>',
    button('manual','Enter food name manually'));
  on('manual',editLabel);
  const version=screenVersion;
  try{
    const result=await api('/api/recognise',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({photo:draft.photo})});
    if(version!==screenVersion)return;
    draft.provider=result.provider;
    if(!result.label)throw Error('No food identified. Try another photo or enter the details manually.');
    draft.type=result.type||'';
    draft.categories=(result.categories||[]).join(', ');
    draft.allergens='';
    draft.suggestion=result.label;draft.score=result.score;draft.label=result.label;review();
    playCue(Number.isFinite(result.score) && result.score < 0.5 ? 'checkLabel' : 'suggestion');
  }catch(err){
    if(version!==screenVersion)return;
    task('Review the food label',escape(err.message),previewPhoto(),button('manual','Enter food name',true)+button('retry','Try recognition again')+button('retake','Retake photo'));
    on('manual',editLabel);on('retry',analysePhoto);on('retake',foodPhoto);playCue('error');
  }
}
function confidenceBar(){
  if (!draft.suggestion || !Number.isFinite(draft.score)) return '';
  const percent = Math.floor(Math.min(1, Math.max(0, draft.score)) * 100);
  return '<div data-feedback class="confidence"><div>Food name confidence <strong>'+percent+'%</strong></div>'+
    '<div class="track" aria-hidden="true"><div style="width:'+percent+'%"></div></div></div>';
}
// The datetime-local picker represents the fridge's local clock (Malaysia, UTC+8).
function nextMinuteMYT(){
  return new Date(Date.now()+8*3600000+60000).toISOString().slice(0,16);
}
function deadlineText(value){
  const date=new Date(value+':00+08:00');
  const formatted=date.toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',hour12:true});
  return formatted+' MYT'+(date.getTime()<=Date.now()?' (expired)':'');
}
function deadlineLine(b){
  return b.safeUntil?'<p><strong>Safe until</strong> · '+escape(deadlineText(b.safeUntil))+'</p>':'';
}
function foodDetails(b,confirmed=true){
  const lines=[['Food type',b.type],['Food tags',b.categories],['Possible allergens',b.allergens]];
  if(confirmed&&b.halal)lines.push(['Halal status (donor declaration)',b.halal]);
  if(confirmed&&b.safeUntil)lines.push(['Safe until',deadlineText(b.safeUntil)]);
  return lines.filter(([,v])=>v).map(([k,v])=>'<p><strong>'+k+'</strong> · '+escape(v)+'</p>').join('');
}
function review(){
  const uncertain = Number.isFinite(draft.score) && draft.score < 0.5;
  const guidance = uncertain ? 'Low confidence. Check the food name before continuing.' : 'Check the suggested name against your food.';
  task('Review the food label','Compare the suggested name with the food you brought.',previewPhoto()
    +card(escape(draft.suggestion||'No suggestion'),confidenceBar()+foodDetails(draft,false)+'<p>'+guidance+'</p>',uncertain?'warning':'forest',escape(draft.provider||'Manual review'))
    +card('Donor’s label','<p>'+portionText(draft.portions)+'</p>','sage'),
    (draft.suggestion?button('correct','Review suggested details',true):button('custom','Edit food details',true))+button('retake','Back to photo'));
  on('correct',editLabel);on('custom',editLabel);on('retake',reviewPhoto);
}
const foodTags=['Grains','Protein','Dairy','Fruit','Vegetables','Other'];
function tagPicker(){
  const choices=foodTags.map(tag=>'<label><input type="checkbox" name="foodTag" value="'+tag+'">'+tag+'</label>').join('');
  return '<fieldset class="food-tags"><legend>Food tags</legend><small id="mapping" aria-live="polite"></small><div>'+choices+'</div></fieldset>';
}
function editLabel(){
  const fromConfirmation=Boolean(document.querySelector('#continue'));
  task('Edit food details','Check the suggested tags against your ingredients.','<form id="detailsForm"><label>Food name<input id="label" required maxlength="80"></label><label>Portions<input id="portions" type="number" required min="1" max="100"></label><label>Food type<select id="type"><option value="">Select food type</option><option>Prepared meal</option><option>Dessert</option><option>Snack</option><option>Fresh produce</option><option>Bakery</option><option>Beverage</option><option>Other</option></select></label>'+tagPicker()+'<label>Possible allergens (donor entry)<input id="allergens" maxlength="160" placeholder="Unknown"></label><small>Check ingredients yourself. An empty list does not mean allergen-free.</small><label>Halal status (donor declaration)<select id="halal"><option>Unsure</option><option>Halal</option><option>Non-halal</option></select></label><label>Safe until<input id="safeUntil" type="datetime-local" required aria-describedby="timeHint"></label><small id="timeHint">Choose a future date and time in Malaysia (MYT).</small></form>',
    '<button class="primary" form="detailsForm">Review details</button>'+button('cancel','Back'));
  document.querySelector('#label').value=draft.label;document.querySelector('#portions').value=draft.portions;
  const deadline=document.getElementById('safeUntil');
  deadline.min=nextMinuteMYT();
  const fields=['type','allergens','halal','safeUntil'];
  for(const f of fields)document.getElementById(f).value=draft[f]||'';
  const name=document.querySelector('#label');
  const type=document.querySelector('#type');
  const boxes=[...document.querySelectorAll('input[name="foodTag"]')];
  const selectTags=tags=>boxes.forEach(box=>{box.checked=tags.includes(box.value)});
  const selectedTags=()=>boxes.filter(box=>box.checked).map(box=>box.value);
  selectTags((draft.categories||'').split(', '));
  let customTags=Boolean(draft.customTags);
  for(const box of boxes)box.onchange=()=>{customTags=true;explain()};
  const mapping=document.querySelector('#mapping');
  let customType=Boolean(draft.customType);
  type.onchange=()=>{customType=Boolean(type.value)};
  let previous=mapFood(name.value);
  function explain(){
    mapping.textContent=customTags ? 'Your selection is kept when you edit the name.'
      : previous.type ? 'Suggested from the name. Tap to select or deselect.'
      : 'Select all that apply.';
  }
  explain();
  name.addEventListener('input',()=>{
    const next=mapFood(name.value);
    // Only replace automatic values. Preserve changes the donor entered.
    if(!customType)type.value=next.type;
    if(!customTags)selectTags(next.categories);
    previous=next;
    explain();
  });
  document.querySelector('#detailsForm').onsubmit=e=>{e.preventDefault();deadline.min=nextMinuteMYT();if(!deadline.reportValidity())return;const label=document.querySelector('#label').value.trim();if(!label){status.textContent='Enter a food name.';return}for(const f of fields)draft[f]=document.getElementById(f).value.trim();draft.categories=selectedTags().join(', ');draft.customTags=customTags;draft.customType=customType;draft.label=label;draft.portions=Number(document.querySelector('#portions').value);correction()};
  on('cancel',fromConfirmation?correction:review);
}
function correction(){
  task('Check your food details','Review the name and details before placing your food.',previewPhoto()+card(escape(draft.label),'<p>Original suggestion: '+escape(draft.suggestion||'Manually labelled')+'</p>','forest','Food label')+card('Donor-confirmed details',foodDetails(draft)+'<p>'+portionText(draft.portions)+'</p>','sage'),button('continue','Confirm label and continue',true)+button('edit','Edit food details'));
  on('continue',placement);on('edit',editLabel);
}
function placement(){
  task('Place your donation','Checked in at SS15 · Neighbour A',card(escape(draft.label),'<p>'+portionText(draft.portions)+'</p>'+deadlineLine(draft),'forest','Your pending label')+
    card('Close the fridge door','<p>Place your container on the shelf and close the door. We’ll check it against your food label.</p>','sage'),
    button('placed','I placed the food and closed the door',true));
  on('placed',publish);
}
async function publish(){
  if(busy)return;busy=true;
  const version=screenVersion;
  app.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
    const placed = document.getElementById('placed');
    placed.textContent = 'Verifying your donation…';
    playCue('verification');
    await new Promise(resolve => setTimeout(resolve, 800));
    if (version !== screenVersion) return;
    const batch=await api('/api/batches',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...draft,match:'clear'})});
    if(version!==screenVersion)return;
    task(outcomeIcon('published')+'Donation recorded','One clear camera match published your pending post.',
      card(escape(batch.label)+' · '+escape(batch.code.slice(0,8).toUpperCase()),'<p>'+portionText(batch.portions)+' · '+batch.fridge+'</p>'+deadlineLine(batch)+link('batch/'+batch.code,'Open published batch'),'forest','Published batch')+
      card('Camera matched','<p>The new shelf object matched your pending label automatically.</p>','sage')+
      card('Unverified by host','<p>The batch is waiting for an in-person stock check.</p>'),
      link('fridge/'+batch.fridge,'View public fridge profile')+link('home','Return to donor workspace'));
    playCue('published');
  }catch(err){if(version!==screenVersion)return;
    if(err.field==='safeUntil'){
      editLabel();
      status.textContent=err.message;
      document.getElementById('safeUntil').focus();
      playCue('error');
      return;
    }
    document.getElementById('placed').textContent='Retry drop-off';status.textContent=err.message;playCue('error');app.querySelectorAll('button').forEach(b=>b.disabled=false)}finally{busy=false}
}
async function route(){
  const [page,id]=location.hash.slice(1).split('/');
  if(!['fridge','batch'].includes(page))return home();
  screen('Visitor view','Loading…','');const version=screenVersion;
  try{
    if(page==='fridge'&&fridges.includes(id)){
      const rows=await api('/api/fridge/'+id);if(version!==screenVersion)return;
      screen('Visitor fridge profile',id+' Community Fridge','<p>'+(id==='SS15'?'Jalan SS15/4':'SS18, Subang Jaya')+' · Open 24 hours</p>'+card('Fridge Details','<p>Donor drop-offs appear here after confirmation. Each batch shows its source and quantity.</p>')+'<section><h2>Food at this fridge</h2>'+(rows.length?rows.map(b=>'<section><h2>'+escape(b.label)+'</h2>'+portionText(b.portions)+' · Donor confirmed'+deadlineLine(b)+'<p><code>'+b.code+'</code></p>'+link('batch/'+b.code,'Open batch')+'</section>').join(''):'<p>No confirmed donations yet.</p>')+'</section>'+link('home','Donor workspace')+footer());
    }else{
      const b=await api('/api/batch/'+encodeURIComponent(id));if(version!==screenVersion)return;
      screen('Public batch record',escape(b.label),'<section>'+(b.photo?'<img alt="Donor food photo" src="'+b.photo+'">':'')+'<h2>'+b.fridge+' Community Fridge</h2>'+foodDetails(b)+portionText(b.portions)+'<p>Batch <code>'+b.code+'</code></p><small>Donor confirmed · Unverified by host</small></section>'+link('fridge/'+b.fridge,'View fridge profile')+link('home','Donor workspace'));
    }
  }catch(err){if(version===screenVersion)screen('Visitor view','Record unavailable','<p>'+escape(err.message)+'</p>'+link('home','Return to workspace'))}
}
window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{if(e.target.closest('a')?.getAttribute('href')==='#home'&&location.hash==='#home')home()});
route();

