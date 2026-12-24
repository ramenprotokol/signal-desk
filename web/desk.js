import {cases,analyzeText} from './engine.js'
const $=s=>document.querySelector(s)
let key,report=''
const themeButton=$('#theme')
let savedTheme
try{savedTheme=localStorage.getItem('signal-desk-theme')}catch{}
function setTheme(theme){
 document.documentElement.dataset.theme=theme
 themeButton.textContent=theme==='dark'?'☀ Light mode':'☾ Dark mode'
 themeButton.setAttribute('aria-label',theme==='dark'?'Switch to light mode':'Switch to dark mode')
}
setTheme(savedTheme==='dark'||savedTheme==='light'?savedTheme:(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))
themeButton.onclick=()=>{const next=document.documentElement.dataset.theme==='dark'?'light':'dark';setTheme(next);try{localStorage.setItem('signal-desk-theme',next)}catch{}}

const formats={
 limits:'Paste a sanitized API error JSON object. Include the HTTP status if available; it is not required. Remove request content and identifiers first.',
 stream:'Paste Responses API SSE events or a JSON array of events. Remove all generated text and other sensitive content first.',
 hooks:'Paste webhook-id headers or a JSON array of delivery IDs. Remove all other headers and content first.'
}
for(const [i,[k,c]] of Object.entries(cases).entries()){
 const a=document.createElement('button')
 a.type='button'
 a.dataset.tool=k
 a.textContent='0'+(i+1)+'   '+c.name
 a.addEventListener('click',()=>{
  if(key===k)return
  history.pushState(null,'','#'+k)
  load()
 })
 $('nav').append(a)
}
function resetResult(message='Evidence changed. Analyze to update the diagnosis.'){
 report=''
 $('#out').hidden=true
 $('#quick-result').textContent=message
 $('#quick-result').classList.remove('is-error')
 $('#error').hidden=true
 $('#error-message').textContent=''
 $('#copy-status').textContent=''
 $('#data').removeAttribute('aria-invalid')
}
// Match examples structurally so formatting changes cannot make a sample look like real evidence.
function matchingExample(text){
 try{
  const canonical=value=>JSON.stringify(value,(_,v)=>v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v)
  const input=canonical(JSON.parse(text))
  return Object.entries(cases[key].examples).find(([,value])=>canonical(value)===input)?.[0] || ''
 }catch{return ''}
}
function run({focus=false}={}){
 try{
  const r=analyzeText(key,$('#data').value)
  $('#error').hidden=true
 $('#error-message').textContent=''
  $('#data').removeAttribute('aria-invalid')
  $('#result').textContent=r.title
  const quick=$('#quick-result')
  quick.classList.remove('is-error')
  const match=matchingExample($('#data').value)
  const resultKind=match?'Example result':'Your analysis'
  const resultLabel=match?resultKind+' · matches “'+match+'”':resultKind
  quick.textContent=resultLabel+': '+r.title+' '
  $('#result-kind').textContent=resultLabel.toUpperCase()
  const details=document.createElement('button')
  details.type='button'
  details.textContent='View details ↓'
  details.onclick=()=>{ $('#out').focus({preventScroll:true}); $('#out').scrollIntoView({block:'start'}) }
  quick.append(details)
  $('ol').replaceChildren(...r.trace.map(t=>{const li=document.createElement('li');li.textContent=t;return li}))
  $('#reply').textContent=r.customer
  $('#next').textContent=r.next
  $('#test').textContent=r.test
  report=['Signal Desk · local analysis',resultLabel+(match?' (matches sample input)':''),cases[key].name,r.title,'What we found',r.trace.join('\n'),'Customer reply',r.customer,'Engineering handoff',r.next,'Regression check',r.test,$('#docs').href].join('\n\n')
  $('#out').hidden=false
  if(focus){$('#out').focus({preventScroll:true});$('#out').scrollIntoView({block:'start'})}
 }catch(e){
  resetResult('Evidence needs attention.')
  $('#quick-result').classList.add('is-error')
  // Never echo parser errors: they can contain fragments of pasted data.
  $('#error-title').textContent=e?.conflict===true?'These fields conflict':'Check your input'
  $('#error-message').textContent=typeof e?.guidance==='string'?e.guidance:e?.conflict===true?(key==='stream'?'Conflicting evidence. Check that events come from one recording with consistent response IDs, event types and final status.':'Conflicting evidence. Check that the type, status and error code are consistent and came from the same request.'):key==='limits'?'Check the API error JSON format. Include the HTTP status if available, or try an example.':key==='stream'?'Check the event JSON array or SSE format. Try an example for the expected format.':'Check the webhook-id headers or JSON array of delivery IDs. Try an example for the expected format.'
  $('#data').setAttribute('aria-invalid','true')
  $('#error').hidden=false
  if(focus){$('#error').focus({preventScroll:true});$('#error').scrollIntoView({block:'center'})}
 }
}
function load(){
 const hash=location.hash.slice(1)
 key=Object.hasOwn(cases,hash)?hash:'limits'
 const c=cases[key]
 resetResult('Choose an example or paste evidence to begin.')
 document.querySelectorAll('nav button').forEach(a=>a.setAttribute('aria-pressed',String(a.dataset.tool===key)))
 $('#num').textContent='TOOL   /   0'+(Object.keys(cases).indexOf(key)+1)
 $('#ticket').textContent=c.title
 $('#hint').textContent=c.hint
 $('#format').textContent=formats[key]
 $('#docs').href='https://developers.openai.com/api/docs/'+c.doc
 $('#examples').replaceChildren()
 for(const [label,value] of Object.entries(c.examples)){
  const btn=document.createElement('button')
  btn.type='button'
  btn.textContent=label
  btn.onclick=()=>{
   document.querySelectorAll('#examples button').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)))
   $('#data').value=JSON.stringify(value,null,2)
   run()
  }
  $('#examples').append(btn)
 }
 $('#examples button').click()
}
$('#data').oninput=()=>{
 resetResult()
 document.querySelectorAll('#examples button').forEach(b=>b.setAttribute('aria-pressed','false'))
}
$('#clear').onclick=()=>{
 $('#data').value=''
 resetResult('Input cleared. Choose an example or paste evidence to begin.')
 document.querySelectorAll('#examples button').forEach(b=>b.setAttribute('aria-pressed','false'))
 $('#data').focus()
}
$('.run').onclick=()=>run({focus:true})
function editEvidence(){$('#data').focus();$('#data').scrollIntoView({block:'center'})}
$('#edit-evidence').onclick=editEvidence
$('#back-to-edit').onclick=editEvidence
$('#paste-evidence').onclick=()=>{
 const data=$('#data')
 const selectSample=Boolean(matchingExample(data.value))
 data.focus()
 if(selectSample)data.select()
 data.scrollIntoView({block:'center'})
}
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(report);$('#copy-status').textContent='Safe report copied.'}catch{$('#copy-status').textContent='Could not copy here. Use Save case report instead.'}
}
$('#download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([report],{type:'text/plain'}))
 a.download=key+'-report.txt'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function syncLocation(){
 const hash=location.hash.slice(1)
 const selected=Object.hasOwn(cases,hash)?hash:'limits'
 if(selected!==key)load()
}
window.addEventListener('hashchange',syncLocation)
window.addEventListener('popstate',syncLocation)
load()
