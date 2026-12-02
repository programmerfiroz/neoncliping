const $=id=>document.getElementById(id),v=$('video'),c=$('source'),ctx=c.getContext('2d'),pc=$('preview').getContext('2d');
ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
pc.imageSmoothingEnabled=true;pc.imageSmoothingQuality='high';
let id=null,still=null,sourceW=0,sourceH=0,sourceDuration=0,mode='cam',layout='stack',style='gta',drag=null,highlights=[],words=null,wordRange='',pendingImport=null,importToken=0,selectedTime=0;
let rectEdited=false,layoutClicked=false;
let rect={cam:{x:0,y:0,w:.25,h:.3},game:{x:.25,y:0,w:.75,h:1}};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const status=t=>$('status').textContent=t;
async function request(path,body){const response=await fetch(path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.detail||'Request failed');return data;}
function signature(){return [id,Number($('start').value),Number($('end').value),$('language').value].join(':');}
function clearWords(){words=null;wordRange='';$('words').replaceChildren();}
function setRange(start,end){$('start').value=start;$('end').value=end;clearWords();}
function setSource(j,seek=0){id=j.id;sourceW=j.w;sourceH=j.h;sourceDuration=j.duration;if(!j.fast_path){still=null;v.onloadeddata=()=>{if(seek>0&&seek<v.duration)v.currentTime=seek;$('source-mode').textContent='SOURCE READY (1080p HD)';$('empty-source').hidden=true;};v.src='/media/'+id;}c.width=j.w;c.height=j.h;if(j.preview_frames?.length&&(!still||v.readyState<2)){addFrames(j.preview_frames,j.preview_meta||{duration:j.duration,w:j.w,h:j.h});}if(still||v.readyState>=2){$('empty-source').hidden=true;}else{$('empty-source').hidden=false;$('empty-source').innerHTML='Loading preview frames…<small>Your video frame will appear here shortly</small>';}$('source-mode').textContent=j.fast_path?'FAST DIRECT CLIPPING READY':'SOURCE READY (1080p HD)';}
async function requireSource(){if(pendingImport&&!id){status('Source ready. Your layout is saved; continuing...');await pendingImport;}if(!id)throw Error('Add a video link or upload a file first.');}
function showFrame(frame,meta,button){const image=new Image();image.onload=()=>{still=image;sourceW=image.naturalWidth;sourceH=image.naturalHeight;c.width=sourceW;c.height=sourceH;sourceDuration=meta?.duration||sourceDuration;selectedTime=frame.time;$('empty-source').hidden=true;$('source-mode').textContent=frame.kind?.includes('storyboard')?'EARLY PREVIEW':(frame.kind?.toUpperCase()||'1080p HD FRAME');v.pause();document.querySelectorAll('.frame-btn').forEach(b=>b.classList.remove('active'));button?.classList?.add('active');if(typeof draw==='function')draw();};image.src=frame.url;}
function addFrames(frames,meta){if(!frames||!frames.length)return;const sig=frames.map(f=>f.url+(f.kind||'')).join(';');if(window._lastFramesSig===sig)return;window._lastFramesSig=sig;const fmtTime=t=>t>=3600?Math.floor(t/3600)+'h '+Math.floor((t%3600)/60)+'m':t>=60?Math.floor(t/60)+'m '+Math.round(t%60)+'s':Math.round(t)+'s';$('frames').replaceChildren();frames.forEach((frame,index)=>{const button=document.createElement('button');button.className='frame-btn';const image=document.createElement('img');image.src=frame.url;image.alt='Source frame at '+frame.time+' seconds';const label=document.createElement('small');label.textContent=fmtTime(frame.time);button.append(image,label);button.onclick=()=>showFrame(frame,meta,button);$('frames').append(button);if(index===0){showFrame(frame,meta,button);if(meta?.duration&&Number($('end').value)>meta.duration)$('end').value=meta.duration;setTimeout(()=>{$('source').scrollIntoView({behavior:'smooth',block:'center'});},150);status('Preview ready! Adjust your Facecam & Gameplay boxes in Step 03 below, then click ⚡ Make clips.');}});}
$('link').onclick=async()=>{
 const url=$('url').value.trim();if(!url){status('Paste a video link first.');return;}
 const token=++importToken;id=null;still=null;clearWords();$('frames').replaceChildren();$('recent').innerHTML='<option>Finding highlights for this video…</option>';$('link').disabled=true;$('progress-wrap').hidden=false;$('progress').style.width='2%';$('link-status').textContent='Getting early source frames…';
 const operation=(async()=>{const {job}=await request('/link',{url});let completed=false;
  for(;;){const s=await request('/status/'+job);if(token!==importToken)return;if(s.preview_frames)addFrames(s.preview_frames,s.preview_meta);
   $('link-status').textContent=s.status==='done'?'Source ready. Your selected areas are preserved.':(s.message||s.stage||'Importing source');$('progress').style.width=(s.status==='done'?100:Math.min(95,(s.progress||.05)*300))+'%';
   if(s.status==='error')throw Error(s.error);
   if(s.status==='done'&&!completed){completed=true;setSource(s,selectedTime);if(!Number($('end').value)||Number($('end').value)>s.duration)$('end').value=Math.min(30,s.duration);$('link-status').textContent='Source ready. Your selected areas are preserved.';status('Source ready. Set your Facecam & Gameplay areas in Step 03, then click ⚡ Make clips.');}
   if(completed&&(s.preview_status!=='loading'||s.preview_frames?.length>=4))break;
   await sleep(700);
  }
 })();pendingImport=operation;
 try{await operation;}catch(e){$('link-status').textContent=e.message;status(e.message);}finally{if(token===importToken){pendingImport=null;$('link').disabled=false;}}
 if(token===importToken&&id&&$('auto-analyze').checked&&$('analyze')&&!$('analyze').disabled)await $('analyze').onclick();
};
let autoPreviewTimer=null;
function triggerAutoPreview(){const val=$('url').value.trim();if((val.startsWith('http://')||val.startsWith('https://'))&&val.length>12){if(!$('link').disabled&&!pendingImport){$('link').click();}}}
$('url').addEventListener('paste',()=>setTimeout(triggerAutoPreview,50));
$('url').addEventListener('input',()=>{const val=$('url').value.trim();const match=val.match(/[?&]t=(\d+)s?/);if(match){const sec=parseFloat(match[1]);if(!isNaN(sec)&&sec>0){$('start').value=sec;$('end').value=sec+30;status(`Timestamp detected: ${sec}s. Range set to ${sec}s – ${sec+30}s.`);}}clearTimeout(autoPreviewTimer);if(val.startsWith('http://')||val.startsWith('https://')){autoPreviewTimer=setTimeout(triggerAutoPreview,500);}});
$('file').onchange=async()=>{try{if(!$('file').files[0])return;++importToken;pendingImport=null;id=null;still=null;$('link').disabled=false;$('frames').replaceChildren();status('Uploading source…');const form=new FormData();form.append('file',$('file').files[0]);const response=await fetch('/upload',{method:'POST',body:form});const j=await response.json();if(!response.ok)throw Error(j.detail);$('url').value='';setSource(j);setRange(0,Math.min(30,j.duration));$('link-status').textContent='File ready';status('Draw the facecam and gameplay areas.');}catch(e){status(e.message);}};
function showHighlights(jobs){highlights=jobs.flatMap(job=>(job.clips||[]).map(clip=>({...clip,job:job.job||job.id,video:job.title})));const select=$('recent');select.replaceChildren();if(!highlights.length){const option=document.createElement('option');option.textContent='No highlights yet — click "✦ Find highlights"';select.append(option);return;}highlights.forEach((h,index)=>{const option=document.createElement('option');option.value=index;option.textContent=`${h.start.toFixed(1)}–${h.end.toFixed(1)}s · ${h.title||'Moment '+(index+1)}${h.score!==undefined?' (score: '+h.score+')':''}`;select.append(option);});}
async function openHighlight(){const h=highlights[Number($('recent').value)];if(!h)return;try{const j=await request('/highlight-source',{job:h.job});setSource(j,h.start);setRange(h.start,h.end);status('Highlight loaded ('+h.start.toFixed(1)+'–'+h.end.toFixed(1)+'s). Draw your facecam/gameplay areas.');}catch(e){status('To view highlights for this video, click "✦ Find highlights" or "⚡ Make clips".');}}
if($('import'))$('import').onclick=()=>openHighlight().catch(e=>status(e.message));
function getClipCount(){const mode=$('count-mode')?.value||'auto';if(mode==='auto')return 'auto';if(mode==='custom')return Math.max(1,Math.min(30,Number($('count')?.value)||4));return Number(mode)||'auto';}
$('count-mode')?.addEventListener('change',()=>{const isCustom=$('count-mode').value==='custom';if($('custom-count-wrap'))$('custom-count-wrap').hidden=!isCustom;});
if($('analyze'))$('analyze').onclick=async()=>{const button=$('analyze');button.disabled=true;try{if(!id&&!pendingImport&&$('url').value.trim()){await $('link').onclick();}await requireSource();status('Finding activity highlights locally…');const {job}=await request('/analyze',{id,count:getClipCount(),length:Number($('length').value),min_len:Number($('minlen').value)});for(;;){const s=await request('/analysis/'+job);status((s.stage||s.status)+' · '+Math.round((s.progress||0)*100)+'%');if(s.status==='error')throw Error(s.error);if(s.status==='done'){showHighlights([s]);await openHighlight();status('Highlights ready. Choose a moment, review it and export.');break;}await sleep(900);}}catch(e){status(e.message);}finally{button.disabled=false;}};
['cam','game'].forEach(k=>$(k).onclick=()=>{mode=k;['cam','game'].forEach(x=>$(x).classList.toggle('active',x===k));});
function point(e){const b=c.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};}
c.onpointerdown=e=>{drag=point(e);c.setPointerCapture(e.pointerId);};c.onpointermove=e=>{if(!drag)return;rectEdited=true;const p=point(e);rect[mode]={x:Math.min(p.x,drag.x),y:Math.min(p.y,drag.y),w:Math.max(.01,Math.abs(p.x-drag.x)),h:Math.max(.01,Math.abs(p.y-drag.y))};};c.onpointerup=()=>drag=null;c.onpointercancel=()=>drag=null;
if($('save'))$('save').onclick=()=>{localStorage.setItem('ajay-crop',JSON.stringify({rect,top:$('top').value,layout}));status('Layout saved in this browser.');};if($('load'))$('load').onclick=()=>{try{const j=JSON.parse(localStorage.getItem('ajay-crop')||'null');if(j){rect=j.rect;rectEdited=true;$('top').value=j.top;setLayout(j.layout||'stack');status('Saved layout loaded.');}else status('No saved layout yet.');}catch(e){status('Saved layout could not be read.');}};
function setLayout(value){layout=value;document.querySelectorAll('[data-layout]').forEach(b=>b.classList.toggle('active',b.dataset.layout===layout));$('height-control').hidden=layout!=='stack';}
document.querySelectorAll('[data-layout]').forEach(b=>b.onclick=()=>{layoutClicked=true;setLayout(b.dataset.layout);});document.querySelectorAll('[data-style]').forEach(b=>b.onclick=()=>{style=b.dataset.style;document.querySelectorAll('[data-style]').forEach(x=>x.classList.toggle('active',x===b));});
v.onplay=()=>still=null;v.ontimeupdate=()=>{const end=Number($('end').value);if(end>Number($('start').value)&&v.currentTime>end&&end<v.duration)v.pause();};
['start','end','language'].forEach(key=>$(key).addEventListener('change',()=>{clearWords();if(key==='start'&&id)v.currentTime=Math.max(0,Math.min(v.duration||Infinity,Number($('start').value)));}));
function cover(source,r,x,y,w,h){const sw=r.w*sourceW,sh=r.h*sourceH,ratio=Math.max(w/sw,h/sh),cw=w/ratio,ch=h/ratio;pc.drawImage(source,r.x*sourceW+(sw-cw)/2,r.y*sourceH+(sh-ch)/2,cw,ch,x,y,w,h);}
function captionPreview(){if(!$('captions').checked)return;let line='YOUR NEXT BIG MOMENT';if(words&&wordRange===signature()&&words.length){const time=Math.max(0,v.currentTime-Number($('start').value));let index=words.findIndex(w=>time>=w.start&&time<=w.end);if(index<0)index=0;line=words.slice(Math.floor(index/3)*3,Math.floor(index/3)*3+3).map(w=>w.text).join(' ');}pc.save();pc.textAlign='center';pc.textBaseline='middle';pc.font=(style==='clean'?'500 28px':'900 36px')+' Arial';const max=480;while(pc.measureText(line).width>max){const size=parseFloat(pc.font.match(/(\d+)px/)[1]);pc.font='900 '+Math.max(12,size-1)+'px Arial';if(size<=12)break;}const y=Number($('caption-y').value)/2;pc.lineWidth=5;pc.strokeStyle='#160b22';pc.shadowBlur=style==='gta'?10:0;pc.shadowColor='#ff4ba5';pc.strokeText(line,270,y);pc.fillStyle=style==='gta'?'#58e8f7':style==='bold'?'#d4fb58':'white';pc.fillText(line,270,y);pc.restore();}
function paint(){const source=still||(v.readyState>=2?v:null);if(source){if(!still){sourceW=v.videoWidth;sourceH=v.videoHeight;}if(sourceW&&sourceH){ctx.drawImage(source,0,0,c.width,c.height);['cam','game'].forEach(k=>{const r=rect[k];ctx.strokeStyle=k==='cam'?'#ff4ba5':'#58e8f7';ctx.lineWidth=Math.max(2,c.width/350);ctx.strokeRect(r.x*c.width,r.y*c.height,r.w*c.width,r.h*c.height);});pc.clearRect(0,0,540,960);if(layout==='stack'){const h=Math.floor(Number($('top').value)/100*960);cover(source,rect.cam,0,0,540,h);cover(source,rect.game,0,h,540,960-h);}else if(layout==='game')cover(source,rect.game,0,0,540,960);else if(layout==='fill')cover(source,{x:0,y:0,w:1,h:1},0,0,540,960);else{pc.save();pc.filter='blur(16px)';cover(source,{x:0,y:0,w:1,h:1},-15,-15,570,990);pc.restore();const ratio=Math.min(540/sourceW,960/sourceH),w=sourceW*ratio,h=sourceH*ratio;pc.drawImage(source,0,0,sourceW,sourceH,(540-w)/2,(960-h)/2,w,h);}captionPreview();}}else{ctx.clearRect(0,0,c.width,c.height);ctx.fillStyle='#060911';ctx.fillRect(0,0,c.width,c.height);['game','cam'].forEach(k=>{if(layout!=='stack'&&k==='cam')return;const r=rect[k];ctx.fillStyle=k==='cam'?'rgba(236,72,153,0.18)':'rgba(34,211,238,0.12)';ctx.fillRect(r.x*c.width,r.y*c.height,r.w*c.width,r.h*c.height);ctx.strokeStyle=k==='cam'?'#ec4899':'#22d3ee';ctx.lineWidth=2;ctx.strokeRect(r.x*c.width,r.y*c.height,r.w*c.width,r.h*c.height);});pc.clearRect(0,0,540,960);pc.fillStyle='#090d16';pc.fillRect(0,0,540,960);pc.textAlign='center';pc.textBaseline='middle';pc.font='700 22px Arial';if(layout==='stack'){const h=Math.floor(Number($('top').value)/100*960);pc.fillStyle='rgba(99,102,241,0.22)';pc.fillRect(8,8,524,h-12);pc.strokeStyle='#818cf8';pc.lineWidth=3;pc.strokeRect(8,8,524,h-12);pc.fillStyle='#c7d2fe';pc.fillText('FACECAM ('+(typeof preset!=='undefined'&&preset?preset.toUpperCase():'CUSTOM')+')',270,h/2);pc.fillStyle='rgba(16,185,129,0.16)';pc.fillRect(8,h+4,524,960-h-12);pc.strokeStyle='#34d399';pc.strokeRect(8,h+4,524,960-h-12);pc.fillStyle='#6ee7b7';pc.fillText('GAMEPLAY',270,h+(960-h)/2);}else if(layout==='blur'){pc.fillStyle='rgba(16,185,129,0.2)';pc.fillRect(16,280,508,400);pc.strokeStyle='#34d399';pc.lineWidth=3;pc.strokeRect(16,280,508,400);pc.fillStyle='#6ee7b7';pc.fillText('BLURRED FILL (NO FACECAM)',270,480);}else if(layout==='fill'){pc.fillStyle='rgba(99,102,241,0.2)';pc.fillRect(8,8,524,944);pc.strokeStyle='#818cf8';pc.lineWidth=3;pc.strokeRect(8,8,524,944);pc.fillStyle='#c7d2fe';pc.fillText('FILL SCREEN',270,480);}else{pc.fillStyle='rgba(34,211,238,0.18)';pc.fillRect(8,8,524,944);pc.strokeStyle='#22d3ee';pc.lineWidth=3;pc.strokeRect(8,8,524,944);pc.fillStyle='#67e8f9';pc.fillText('GAMEPLAY ONLY',270,480);}captionPreview();}$('height-value').textContent=$('top').value+'%';requestAnimationFrame(paint);}paint();
function collectWords(){if(words&&wordRange===signature())return words;return null;}
function renderWords(){const editor=$('words');editor.replaceChildren();for(const word of words||[]){const input=document.createElement('input');input.value=word.text;input.title=word.start.toFixed(2)+'–'+word.end.toFixed(2)+'s';input.oninput=()=>word.text=input.value;editor.append(input);}}
async function generateSubtitles(){await requireSource();status('Starting local subtitles…');const range=signature();const {job}=await request('/transcribe',{id,start:Number($('start').value),end:Number($('end').value),language:$('language').value});for(;;){const s=await request('/status/'+job);status(s.message||s.status);if(s.status==='error')throw Error(s.error);if(s.status==='done'){if(signature()!==range)throw Error('Selected range changed. Generate subtitles for the current range.');words=s.words;wordRange=range;renderWords();const text=words.map(w=>w.text).join(' ');if($('clip-title')&&!$('clip-title').value)$('clip-title').value=text.split(/\s+/).slice(0,9).join(' ');if($('post-caption')&&!$('post-caption').value)$('post-caption').value=text.slice(0,220)+(text.length>220?'…':'')+'\n\n#Gaming #Clips';status(words.length?'Subtitles ready. Edit any word before exporting.':'No speech detected in this range.');return;}await sleep(1100);}}
$('transcribe').onclick=async()=>{$('transcribe').disabled=true;try{await generateSubtitles();}catch(e){status(e.message);}finally{$('transcribe').disabled=false;}};
function exportSettings(source,start,end){const b={id:source,url:$('url').value.trim(),...rect,layout,top:Number($('top').value)/100,start,end,captions:$('captions').checked,caption_style:style,caption_y:Number($('caption-y').value),language:$('language').value,hook:$('hook')?.value||'',title:$('clip-title')?.value||'',post_caption:$('post-caption')?.value||''};if(source===id&&start===Number($('start').value)&&end===Number($('end').value)){const edited=collectWords();if(edited!==null)b.words=edited;}return b;}
async function runExport(body,prefix=''){const {job}=await request('/export',body);for(;;){const s=await request('/status/'+job);status(prefix+(s.message||'Rendering…'));if(s.status==='error')throw Error(s.error);if(s.status==='done')return s;await sleep(1000);}}
function showDownload(s){$('download').href='/media/'+s.file;$('download').hidden=false;$('srt').hidden=!s.srt;if(s.srt)$('srt').href=s.srt;}
$('export').onclick=async()=>{const button=$('export');button.disabled=true;$('download').hidden=true;$('srt').hidden=true;try{await requireSource();const s=await runExport(exportSettings(id,Number($('start').value),Number($('end').value)));showDownload(s);status('Ready · 1080 × 1920 · '+s.encoder+' · '+s.caption_words+' caption words');await refreshLibrary();}catch(e){status(e.message);}finally{button.disabled=false;}};
$('batch').onclick=async()=>{const button=$('batch');button.disabled=true;$('export').disabled=true;try{await requireSource();const selected=highlights[Number($('recent').value)];if(!selected)throw Error('Find highlights first.');const candidates=highlights.filter(h=>h.job===selected.job);const source=await request('/highlight-source',{job:selected.job});for(let i=0;i<candidates.length;i++){const h=candidates[i],body=exportSettings(source.id,h.start,h.end);body.title=(($('clip-title')?.value)||'Highlight')+' '+(i+1);const s=await runExport(body,'Clip '+(i+1)+' / '+candidates.length+' · ');showDownload(s);await refreshLibrary();}status(candidates.length+' clips exported. Open My clips to preview and download.');}catch(e){status(e.message);}finally{button.disabled=false;$('export').disabled=false;}};
async function refreshLibrary(){const clips=await request('/library');$('library-count').textContent=clips.length;const host=$('library');host.replaceChildren();if(!clips.length){const empty=document.createElement('div');empty.className='empty-library';empty.textContent='Your first clip belongs here. Export a moment to start your library.';host.append(empty);}for(const clip of clips){const card=document.createElement('article');card.className='clip-card';const video=document.createElement('video');video.src='/media/'+clip.id;video.controls=true;video.preload='metadata';const title=document.createElement('h3');title.textContent=clip.title;const meta=document.createElement('p');meta.textContent=(clip.meta.duration||0).toFixed(1)+' seconds · '+(clip.settings.layout||'stack')+' · '+new Date(clip.created*1000).toLocaleDateString();const links=document.createElement('div');links.className='card-links';const download=document.createElement('a');download.href='/media/'+clip.id;download.download='neonclipping-'+clip.id+'.mp4';download.textContent='↓ MP4';links.append(download);if(clip.srt){const sub=document.createElement('a');sub.href='/text/'+clip.id+'/srt';sub.textContent='↓ SRT';links.append(sub);}const del=document.createElement('button');del.className='del-btn';del.textContent='🗑 Delete';del.title='Delete this clip';del.onclick=async()=>{if(!confirm('Are you sure you want to delete this clip?'))return;try{await fetch('/clip/'+clip.id,{method:'DELETE'});card.remove();const count=Number($('library-count').textContent)-1;$('library-count').textContent=Math.max(0,count);if(count<=0)await refreshLibrary();}catch(e){alert('Failed to delete clip: '+e.message);}};links.append(del);card.append(video,title,meta,links);host.append(card);}}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-view]').forEach(x=>x.classList.toggle('active',x===b));$('editor-view').hidden=b.dataset.view!=='editor';$('library-view').hidden=b.dataset.view!=='library';if($('config-view'))$('config-view').hidden=b.dataset.view!=='config';if(b.dataset.view==='library')refreshLibrary().catch(e=>status(e.message));if(b.dataset.view==='config')loadConfigUI().catch(()=>{});});$('refresh-library').onclick=()=>refreshLibrary().catch(e=>status(e.message));

let cfgRect={cam:{x:0,y:0,w:.24,h:.32},game:{x:.24,y:0,w:.76,h:1}},cfgPreset='tl';
async function loadConfigUI(){
  const cfg=await request('/config');
  $('cfg-channel-url').value=cfg.channel_url||'';
  if($('cfg-sample-url'))$('cfg-sample-url').value=cfg.sample_video_url||'';
  if($('cfg-yt-key'))$('cfg-yt-key').value=cfg.youtube_api_key||'';
  $('cfg-channel-info').textContent=cfg.channel_name?`Connected: ${cfg.channel_name} (${(cfg.processed_ids||[]).length} videos tracked)`:'No channel connected yet.';
  $('cfg-status-pill').textContent=(cfg.last_status||'IDLE').toUpperCase();
  $('cfg-auto-toggle').checked=!!cfg.auto_enabled;
  $('cfg-auto-label').textContent=cfg.auto_enabled?'Auto-Clipper ON':'Auto-Clipper OFF';
  if($('cfg-seo'))$('cfg-seo').checked=cfg.seo_enabled!==false;
  if($('cfg-accurate'))$('cfg-accurate').value=cfg.accurate||'accurate';
  if($('cfg-mode'))$('cfg-mode').value=cfg.mode||'fast';
  if($('cfg-count-mode'))$('cfg-count-mode').value=cfg.count_mode||'auto';
  if($('cfg-minlen'))$('cfg-minlen').value=cfg.min_len??30;
  if($('cfg-length'))$('cfg-length').value=cfg.max_len??60;
  if($('cfg-language'))$('cfg-language').value=cfg.language||'';
  if($('cfg-top')){$('cfg-top').value=cfg.top??32;if($('cfg-height-value'))$('cfg-height-value').textContent=$('cfg-top').value+'%';}
  if($('cfg-captions'))$('cfg-captions').checked=cfg.captions!==false;
  if($('cfg-caption-y'))$('cfg-caption-y').value=cfg.caption_y??1450;
  $('cfg-layout').value=cfg.layout||'stack';
  $('cfg-caption-style').value=cfg.caption_style||'gta';
  cfgPreset=cfg.facecam_preset||'tl';
  if(cfg.cam&&cfg.game)cfgRect={cam:{...cfg.cam},game:{...cfg.game}};
  document.querySelectorAll('[data-cfg-layout]').forEach(b=>b.classList.toggle('active',b.dataset.cfgLayout===$('cfg-layout').value));
  document.querySelectorAll('[data-cfg-style]').forEach(b=>b.classList.toggle('active',b.dataset.cfgStyle===$('cfg-caption-style').value));
  document.querySelectorAll('#config-view [data-preset]').forEach(b=>b.classList.toggle('on',b.dataset.preset===cfgPreset));
  const types=new Set(cfg.content_types||['live']);
  document.querySelectorAll('#cfg-types input[type="checkbox"]').forEach(cb=>{cb.checked=types.has(cb.value);});
  if(typeof window._paintCfg==='function')window._paintCfg();
  if(cfg.sample_video_url&&$('cfg-load-sample')&&!window._cfgAutoLoaded){window._cfgAutoLoaded=true;$('cfg-load-sample').click();}
}

if($('cfg-connect')){
  document.querySelectorAll('[data-cfg-layout]').forEach(b=>b.onclick=()=>{$('cfg-layout').value=b.dataset.cfgLayout;document.querySelectorAll('[data-cfg-layout]').forEach(x=>x.classList.toggle('active',x===b));});
  document.querySelectorAll('[data-cfg-style]').forEach(b=>b.onclick=()=>{$('cfg-caption-style').value=b.dataset.cfgStyle;document.querySelectorAll('[data-cfg-style]').forEach(x=>x.classList.toggle('active',x===b));});
  $('cfg-connect').onclick=async()=>{
    const b=$('cfg-connect');b.disabled=true;b.textContent='Connecting…';
    try{
      const res=await request('/config/connect',{channel_url:$('cfg-channel-url').value.trim(),youtube_api_key:$('cfg-yt-key')?$('cfg-yt-key').value.trim():''});
      $('cfg-channel-info').textContent=`Connected: ${res.channel_name} (${(res.processed_ids||[]).length} existing videos marked seen)`;
      $('cfg-status-pill').textContent='CONNECTED';
    }catch(e){$('cfg-channel-info').textContent='Error: '+e.message;}
    finally{b.disabled=false;b.textContent='Connect Channel';}
  };
  $('cfg-auto-toggle').onchange=async()=>{
    const on=$('cfg-auto-toggle').checked;
    $('cfg-auto-label').textContent=on?'Auto-Clipper ON':'Auto-Clipper OFF';
    const res=await request('/config/toggle',{auto_enabled:on});
    $('cfg-status-pill').textContent=(res.last_status||'').toUpperCase();
  };
  async function saveAllConfig(btn,origText){
    const types=[];
    document.querySelectorAll('#cfg-types input[type="checkbox"]:checked').forEach(cb=>types.push(cb.value));
    if(btn){btn.disabled=true;btn.textContent='Saving…';}
    try{
      await request('/config',{
        content_types:types.length?types:['live'],
        seo_enabled:$('cfg-seo')?$('cfg-seo').checked:true,
        accurate:$('cfg-accurate')?$('cfg-accurate').value:'accurate',
        mode:$('cfg-mode')?$('cfg-mode').value:'fast',
        count_mode:$('cfg-count-mode')?$('cfg-count-mode').value:'auto',
        min_len:$('cfg-minlen')?Number($('cfg-minlen').value):30,
        max_len:$('cfg-length')?Number($('cfg-length').value):60,
        layout:$('cfg-layout').value,
        facecam_preset:cfgPreset,
        cam:cfgRect.cam,
        game:cfgRect.game,
        top:$('cfg-top')?Number($('cfg-top').value):32,
        captions:$('cfg-captions')?$('cfg-captions').checked:true,
        caption_style:$('cfg-caption-style').value,
        caption_y:$('cfg-caption-y')?Number($('cfg-caption-y').value):1450,
        language:$('cfg-language')?$('cfg-language').value:'',
        sample_video_url:$('cfg-sample-url')?$('cfg-sample-url').value.trim():''
      });
      if(btn)btn.textContent='✓ Saved!';
      $('cfg-save-status').textContent='Config saved to data/config.json!';
      setTimeout(()=>{if(btn)btn.textContent=origText;$('cfg-save-status').textContent='';},2500);
    }catch(e){
      if(btn)btn.textContent=origText;
      alert('Save failed: '+e.message);
    }finally{if(btn)btn.disabled=false;}
  }
  if($('cfg-save-auto'))$('cfg-save-auto').onclick=()=>saveAllConfig($('cfg-save-auto'),'Save Auto-Clipper');
  $('cfg-save').onclick=()=>saveAllConfig($('cfg-save'),'Save Config');
  $('cfg-check-now').onclick=async()=>{
    const b=$('cfg-check-now');b.disabled=true;b.textContent='Checking…';
    try{
      const res=await request('/config/check-now',{});
      $('cfg-status-pill').textContent=(res.status||'CHECKED').toUpperCase();
    }catch(e){$('cfg-status-pill').textContent='ERROR';}
    finally{b.disabled=false;b.textContent='↻ Check Now';}
  };
}
request('/highlights').then(showHighlights).catch(e=>status(e.message));refreshLibrary().catch(e=>status(e.message));

$('make').onclick=async()=>{const url=$('url').value.trim();if(!url&&!id){status('Paste a video link or upload a file first.');return;}
 const b=$('make');b.disabled=true;$('make-results').hidden=false;$('make-grid').replaceChildren();$('make-progress').style.width='2%';$('make-results').scrollIntoView({behavior:'smooth',block:'start'});
 try{const {job}=await request('/make',{...(url?{url}:{id}),count:getClipCount(),mode:$('mode').value,accurate:$('accurate').value,min_len:Number($('minlen').value),max_len:Number($('length').value),layout:makeLayout(),cam:rect.cam,game:rect.game,top:Number($('top').value)/100,caption_style:style,language:$('language').value==='auto'?'':$('language').value});
  const shown=new Set();
  for(;;){const s=await request('/make/'+job);$('make-status').textContent=(s.stage||s.status)+' · '+Math.round((s.progress||0)*100)+'%';$('make-progress').style.width=Math.max(2,(s.progress||0)*100)+'%';
   (s.clips||[]).forEach(c=>{if(shown.has(c.file))return;shown.add(c.file);const d=document.createElement('div');d.className='mk';
    if(c.error){d.textContent='Failed: '+c.error.slice(0,120);}else{const vid=document.createElement('video');vid.src='/media/'+c.file;vid.controls=true;vid.preload='metadata';const t=document.createElement('b');t.textContent=c.title;const m=document.createElement('small');m.textContent=Math.round(c.start)+'–'+Math.round(c.end)+'s · score '+c.score+(c.hook?' · "'+c.hook+'"':'');const a=document.createElement('a');a.href='/media/'+c.file;a.download='neonclipping-'+c.file+'.mp4';a.textContent='Download MP4';const rs=document.createElement('small');rs.textContent=c.reason||'';const stars=document.createElement('div');stars.className='stars';stars.title='Rate this clip: it teaches NeonClipping what a good clip is';
    for(let n=1;n<=5;n++){const sb=document.createElement('button');sb.textContent='★';sb.onclick=async()=>{try{const r=await request('/feedback',{file:c.file,rating:n});[...stars.children].forEach((x,i)=>x.classList.toggle('on',i<n));fb.textContent='Thanks! Learning from '+r.ratings+' rating'+(r.ratings===1?'':'s')+(r.fitted?' · '+(r.insight[0]||''):' (needs 8 to start adapting)');}catch(e){fb.textContent=e.message;}};stars.append(sb);}
    const fb=document.createElement('small');fb.className='fb';fb.textContent='Rate this clip ↑';d.append(vid,t,m,rs,a,stars,fb);}
    $('make-grid').append(d);});
   if(s.status==='error')throw Error(s.error);if(s.status==='done'){$('make-status').textContent='Done · '+(s.clips||[]).length+' clips in '+s.elapsed_seconds+'s · also in My clips ('+(s.engine||'')+')';if(!$('make-results').querySelector('.star-ask')){const q=document.createElement('div');q.className='star-ask';q.innerHTML='Clips ready! View them below or in <b>My clips</b> · <a href="https://github.com/programmerfiroz/neoncliping" target="_blank" rel="noopener">★ View on GitHub</a>';$('make-results').append(q);}break;}
   await sleep(1000);}}catch(e){$('make-status').textContent=e.message;}finally{b.disabled=false;}};

const PRESETS={tl:{cam:{x:0,y:0,w:.24,h:.32},game:{x:.24,y:0,w:.76,h:1}},tr:{cam:{x:.76,y:0,w:.24,h:.32},game:{x:0,y:0,w:.76,h:1}},
 bl:{cam:{x:0,y:.68,w:.24,h:.32},game:{x:.24,y:0,w:.76,h:1}},br:{cam:{x:.76,y:.68,w:.24,h:.32},game:{x:0,y:0,w:.76,h:1}},bc:{cam:{x:.37,y:.68,w:.26,h:.32},game:{x:0,y:0,w:1,h:.68}}};
var preset=null;
function applyPreset(k,save=true){preset=k;document.querySelectorAll('[data-preset]').forEach(b=>b.classList.toggle('on',b.dataset.preset===k));
 if(k==='none'){$('preset-note').textContent='Blurred full frame, no separate facecam.';document.querySelector('[data-layout=blur]')?.click();}
 else{rectEdited=true;rect={cam:{...PRESETS[k].cam},game:{...PRESETS[k].game}};$('preset-note').textContent='Preset set. Fine-tune by drawing in step 03 if your cam sits a bit differently.';document.querySelector('[data-layout=stack]')?.click();try{paint();}catch(e){}}
 if(save)try{localStorage.setItem('neonclipping-preset',k);}catch(e){}}
if($('cfg-source')){
  let cfgMode='cam',cfgDrag=null;
  const cs=$('cfg-source'),cx=cs.getContext('2d'),cp=$('cfg-preview'),cpx=cp.getContext('2d');
  $('cfg-cam').onclick=()=>{cfgMode='cam';$('cfg-cam').classList.add('active');$('cfg-game').classList.remove('active');};
  $('cfg-game').onclick=()=>{cfgMode='game';$('cfg-game').classList.add('active');$('cfg-cam').classList.remove('active');};
  const cfgPt=e=>{const r=cs.getBoundingClientRect();return{x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};};
  cs.onpointerdown=e=>{cfgDrag=cfgPt(e);cs.setPointerCapture(e.pointerId);};
  cs.onpointermove=e=>{if(!cfgDrag)return;cfgPreset='custom';document.querySelectorAll('#config-view [data-preset]').forEach(x=>x.classList.remove('on'));const p=cfgPt(e);cfgRect[cfgMode]={x:Math.min(p.x,cfgDrag.x),y:Math.min(p.y,cfgDrag.y),w:Math.max(.01,Math.abs(p.x-cfgDrag.x)),h:Math.max(.01,Math.abs(p.y-cfgDrag.y))};paintCfg();};
  cs.onpointerup=()=>cfgDrag=null;cs.onpointercancel=()=>cfgDrag=null;
  let cfgImg=null;
  if($('cfg-load-sample'))$('cfg-load-sample').onclick=async()=>{
    const u=$('cfg-sample-url').value.trim();if(!u)return;
    const m=u.match(/(?:v=|\/live\/|youtu\.be\/|\/shorts\/)([A-Za-z0-9_-]{11})/);
    if(m){
      const vid=m[1],b=$('cfg-load-sample');b.disabled=true;b.textContent='Loading…';
      const im=new Image();im.crossOrigin='anonymous';
      im.onload=()=>{cfgImg=im;paintCfg();b.disabled=false;b.textContent='Load Preview ↗';};
      im.onerror=()=>{
        const im2=new Image();im2.crossOrigin='anonymous';
        im2.onload=()=>{cfgImg=im2;paintCfg();b.disabled=false;b.textContent='Load Preview ↗';};
        im2.onerror=()=>{b.disabled=false;b.textContent='Load Preview ↗';alert('Could not load YouTube thumbnail.');};
        im2.src=`https://i.ytimg.com/vi/${vid}/hq2.jpg`;
      };
      im.src=`https://i.ytimg.com/vi/${vid}/sd2.jpg`;
      return;
    }
    const b=$('cfg-load-sample');b.disabled=true;b.textContent='Loading…';
    try{
      const r=await request('/link',{url:u});
      if(r.frames&&r.frames.length){
        const im=new Image();im.crossOrigin='anonymous';
        im.onload=()=>{cfgImg=im;paintCfg();};
        im.src=r.frames[0].url||r.frames[0];
        return;
      }
    }catch(e){alert('Preview error: '+e.message);}
    finally{b.disabled=false;b.textContent='Load Preview ↗';}
  };
  function paintCfg(){
    const lay=$('cfg-layout').value;
    cx.clearRect(0,0,cs.width,cs.height);
    if(cfgImg){cx.drawImage(cfgImg,0,0,cs.width,cs.height);}
    else{cx.fillStyle='#060911';cx.fillRect(0,0,cs.width,cs.height);}
    ['game','cam'].forEach(k=>{if(lay!=='stack'&&k==='cam')return;const r=cfgRect[k];cx.fillStyle=k==='cam'?'rgba(236,72,153,0.18)':'rgba(34,211,238,0.12)';cx.fillRect(r.x*cs.width,r.y*cs.height,r.w*cs.width,r.h*cs.height);cx.strokeStyle=k==='cam'?'#ec4899':'#22d3ee';cx.lineWidth=2;cx.strokeRect(r.x*cs.width,r.y*cs.height,r.w*cs.width,r.h*cs.height);});
    cpx.clearRect(0,0,540,960);
    if(cfgImg){
      const iw=cfgImg.naturalWidth||cfgImg.width,ih=cfgImg.naturalHeight||cfgImg.height;
      const cov=(r,x,y,w,h)=>{const sw=r.w*iw,sh=r.h*ih,rat=Math.max(w/sw,h/sh),cw=w/rat,ch=h/rat;cpx.drawImage(cfgImg,r.x*iw+(sw-cw)/2,r.y*ih+(sh-ch)/2,cw,ch,x,y,w,h);};
      if(lay==='stack'){const h=Math.floor(Number($('cfg-top').value)/100*960);cov(cfgRect.cam,0,0,540,h);cov(cfgRect.game,0,h,540,960-h);}
      else if(lay==='game')cov(cfgRect.game,0,0,540,960);
      else if(lay==='fill')cov({x:0,y:0,w:1,h:1},0,0,540,960);
      else{cpx.save();cpx.filter='blur(16px)';cov({x:0,y:0,w:1,h:1},-15,-15,570,990);cpx.restore();const rat=Math.min(540/iw,960/ih),w=iw*rat,h=ih*rat;cpx.drawImage(cfgImg,0,0,iw,ih,(540-w)/2,(960-h)/2,w,h);}
    }else{
      cpx.fillStyle='#090d16';cpx.fillRect(0,0,540,960);cpx.textAlign='center';cpx.textBaseline='middle';cpx.font='700 22px Arial';
      if(lay==='stack'){const h=Math.floor(Number($('cfg-top').value)/100*960);cpx.fillStyle='rgba(99,102,241,0.22)';cpx.fillRect(8,8,524,h-12);cpx.strokeStyle='#818cf8';cpx.lineWidth=3;cpx.strokeRect(8,8,524,h-12);cpx.fillStyle='#c7d2fe';cpx.fillText('FACECAM',270,h/2);cpx.fillStyle='rgba(16,185,129,0.16)';cpx.fillRect(8,h+4,524,960-h-12);cpx.strokeStyle='#34d399';cpx.strokeRect(8,h+4,524,960-h-12);cpx.fillStyle='#6ee7b7';cpx.fillText('GAMEPLAY',270,h+(960-h)/2);}
      else if(lay==='blur'){cpx.fillStyle='rgba(16,185,129,0.2)';cpx.fillRect(16,280,508,400);cpx.strokeStyle='#34d399';cpx.lineWidth=3;cpx.strokeRect(16,280,508,400);cpx.fillStyle='#6ee7b7';cpx.fillText('BLURRED FILL',270,480);}
      else if(lay==='fill'){cpx.fillStyle='rgba(99,102,241,0.2)';cpx.fillRect(8,8,524,944);cpx.strokeStyle='#818cf8';cpx.lineWidth=3;cpx.strokeRect(8,8,524,944);cpx.fillStyle='#c7d2fe';cpx.fillText('FILL SCREEN',270,480);}
      else{cpx.fillStyle='rgba(34,211,238,0.18)';cpx.fillRect(8,8,524,944);cpx.strokeStyle='#22d3ee';cpx.lineWidth=3;cpx.strokeRect(8,8,524,944);cpx.fillStyle='#67e8f9';cpx.fillText('GAMEPLAY ONLY',270,480);}
    }
    if(!$('cfg-captions')||$('cfg-captions').checked){
    const csStyle=$('cfg-caption-style')?$('cfg-caption-style').value:'gta';
    const cy=$('cfg-caption-y')?Number($('cfg-caption-y').value)/2:725;
    cpx.save();cpx.textAlign='center';cpx.textBaseline='middle';cpx.font=(csStyle==='clean'?'500 28px':'900 36px')+' Arial';
    cpx.lineWidth=5;cpx.strokeStyle='#160b22';cpx.shadowBlur=csStyle==='gta'?10:0;cpx.shadowColor='#ff4ba5';
    cpx.strokeText('YOUR NEXT BIG MOMENT',270,cy);
    cpx.fillStyle=csStyle==='gta'?'#58e8f7':csStyle==='bold'?'#d4fb58':csStyle==='mrbeast'?'#ffff00':'white';
    cpx.fillText('YOUR NEXT BIG MOMENT',270,cy);cpx.restore();
    }
  }
  document.querySelectorAll('#config-view [data-preset]').forEach(b=>b.addEventListener('click',()=>{
    const k=b.dataset.preset;cfgPreset=k;
    document.querySelectorAll('#config-view [data-preset]').forEach(x=>x.classList.toggle('on',x===b));
    if(k==='none'){$('cfg-layout').value='blur';document.querySelectorAll('[data-cfg-layout]').forEach(x=>x.classList.toggle('active',x.dataset.cfgLayout==='blur'));}
    else if(PRESETS[k]){cfgRect={cam:{...PRESETS[k].cam},game:{...PRESETS[k].game}};$('cfg-layout').value='stack';document.querySelectorAll('[data-cfg-layout]').forEach(x=>x.classList.toggle('active',x.dataset.cfgLayout==='stack'));}
    paintCfg();
  }));
  document.querySelectorAll('[data-cfg-layout],[data-cfg-style]').forEach(b=>b.addEventListener('click',paintCfg));
  $('cfg-top')?.addEventListener('input',paintCfg);
  $('cfg-caption-y')?.addEventListener('input',paintCfg);
  $('cfg-captions')?.addEventListener('change',paintCfg);
  window._paintCfg=paintCfg;
  paintCfg();
}
document.querySelectorAll('#editor-view [data-preset]').forEach(b=>b.addEventListener('click',()=>applyPreset(b.dataset.preset)));
try{const k=localStorage.getItem('neonclipping-preset');if(k)applyPreset(k,false);}catch(e){}

// Make clips uses what the user set up: preset or drawn boxes -> that layout; else the layout they clicked; else blurred full frame.
function makeLayout(){if(preset==='none')return 'blur';if(rectEdited)return layout==='blur'?'stack':layout;return layoutClicked?layout:'blur';}
$('make-toolbar')?.addEventListener('click',()=>$('make').click());
