// A minimal, synthetic evidence format. No raw request bodies or credentials.
export const cases = {
  limits: {
    name:'API errors', title:'“Our requests keep failing.”', doc:'guides/error-codes',
    hint:'A 429 is a symptom. Change the error code to decide whether retrying can help.',
    examples:{'Traffic spike':{status:429,error:{code:'rate_limit_exceeded'}},'Quota exhausted':{status:429,error:{code:'insufficient_quota'}},'Missing code':{status:429},'Missing auth':{error:{message:'Missing bearer authentication in header',type:'invalid_request_error',param:null,code:null}}}
  },
  stream: {
    name:'Response stream', title:'“The answer stopped halfway.”', doc:'guides/streaming-responses',
    hint:'Replay one Responses API stream. A finished text segment can precede the final response.',
    examples:{'No final event':['response.created','response.output_text.delta','response.output_text.done'],'Output cap':['response.created','response.output_text.delta','response.incomplete'],'Failure event':['response.created','response.failed'],'Complete':['response.created','response.output_text.done','response.completed']}
  },
  hooks: {
    name:'Webhook deliveries', title:'“One job sent two emails.”', doc:'guides/webhooks',
    hint:'Replay verified webhook deliveries in order. Compare the IDs before counting separate jobs.',
    examples:{'Repeat delivery':['wh_01','wh_01'],'Two distinct IDs':['wh_01','wh_02'],'Retry burst':['wh_01','wh_02','wh_01','wh_01','wh_02']}
  }
}
cases.stream.examples=Object.fromEntries(Object.entries(cases.stream.examples).map(([name,events])=>[name,events.map((type,sequence_number)=>type==='response.incomplete'?{type,sequence_number,response:{incomplete_details:{reason:'max_output_tokens'}}}:{type,sequence_number})]))
const report=(trace,title,customer,next,test)=>({trace,title,customer,next,test})
const guidanceByMessage={
  'Use 1 to 60 webhook samples.':'Provide a JSON array of 1 to 60 webhook IDs, or paste one webhook-id header per line.',
  'Use 1 to 1000 stream events.':'Provide a JSON array of 1 to 1000 stream events, or paste stream events in SSE format.',
  'Use an error JSON object.':'Provide a JSON object containing an HTTP error status or a structured error code.',
  'Invalid error JSON.':'Check the JSON syntax, then provide an error object with a status or structured error code.',
  'Provide an HTTP status or structured error code.':'Add the HTTP error status or structured error code from the same response.',
  'Provide a structured error with this HTTP status.':'Add the structured error code or type from the same response.',
  'Conflicting or invalid HTTP status evidence.':'Use one valid HTTP status from the same response. Remove conflicting status fields and try again.',
  'Conflicting or invalid error code evidence.':'Use one string error code from the same response. Remove conflicting code fields and try again.',
  'Conflicting error type evidence.':'Quota and rate-limit types point to different issues. Check the structured error from one response and use its matching type.',
  'Conflicting authentication and limit evidence.':'Authentication and limit evidence point to different issues. Check that all fields came from the same response.',
  'Conflicting HTTP status and authentication evidence.':'Authentication evidence normally corresponds to HTTP 401. Check the status and error fields from the same response.',
  'Conflicting HTTP status and error code evidence.':'The limit evidence normally corresponds to HTTP 429. Check the status and error fields from the same response.',
  'Conflicting stream response IDs.':'These events do not identify one response consistently. Use events from one response and check its response IDs.',
  'Conflicting terminal response status.':'The terminal event and response status disagree. Check both fields in the original event.',
  'Conflicting SSE event types.':'The SSE event name and JSON type disagree. Check both fields in the original event.',
  'Provide one consistent webhook ID per sample.':'Use one matching webhook-id per delivery sample. Check the header fields for disagreements.',
  'Do not mix webhook delivery IDs and event IDs.':'Analyze delivery IDs and event IDs separately; they represent different things.',
  'Provide valid webhook IDs.':'Provide delivery IDs beginning with wh_ or event IDs beginning with evt_ in the appropriate sample format.',
  'Invalid webhook JSON.':'Check the JSON syntax, or provide one webhook delivery ID per line.',
  'Use only webhook-id header rows.':'Use only webhook-id header rows, or provide one delivery ID per line.',
  'Invalid SSE event JSON.':'Check that each SSE data block contains a JSON object with a stream event.',
  'Found events after a terminal response or stream error.':'Use events from one stream through its terminal event; check for concatenated recordings.',
  'Found stream data after the end marker.':'Remove data after the end marker or separate concatenated stream recordings.',
  'Stream sequence numbers must increase.':'Check the event order and use increasing sequence numbers from one stream.'
}
const invalid=message=>{const error=new Error(message);error.guidance=guidanceByMessage[message]||'Check the input format and provide the requested evidence from one sample.';throw error}
const conflict=(message,guidance)=>{const error=new Error(message);error.conflict=true;error.guidance=guidance||guidanceByMessage[message]||'Check that the evidence comes from the same response and that its fields agree.';throw error}
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const quotaCodes=new Set(['insufficient_quota','credit_balance_exhausted','organization_spend_limit_exceeded','project_spend_limit_exceeded','api_key_spend_limit_exceeded','organization_usage_limit_exceeded'])
const rateCodes=new Set(['rate_limit_exceeded','slow_down'])
const terminal=new Set(['response.incomplete','response.failed','response.completed'])
const safeEvents=new Set(['response.created','response.in_progress','response.output_text.delta','response.output_text.done','response.output_item.added','response.output_item.done','response.content_part.added','response.content_part.done','response.completed','response.failed','response.incomplete','error'])
function limits(x){
  if(!isObject(x))invalid('Use an error JSON object.')
  const layers=[]; let node=x
  for(let i=0;i<4&&isObject(node);i++){layers.push(node);node=node.error}
  const statuses=layers.flatMap(o=>[o.status,o.statusCode,o.status_code].filter(v=>v!==undefined&&v!==null))
  if(statuses.some(v=>!Number.isInteger(v)||v<100||v>599)||new Set(statuses).size>1)conflict('Conflicting or invalid HTTP status evidence.')
  const status=statuses[0]
  if(status!==undefined&&status<400)invalid('An error needs a valid HTTP error status.')
  const codes=layers.map(o=>o.code).filter(v=>v!==undefined&&v!==null)
  if(codes.some(v=>typeof v!=='string')||new Set(codes).size>1)conflict('Conflicting or invalid error code evidence.')
  const code=codes[0]
  const types=layers.map(o=>o.type).filter(v=>typeof v==='string')
  const quota=quotaCodes.has(code)||(!code&&types.includes('insufficient_quota'))
  const rate=rateCodes.has(code)||(!code&&types.includes('rate_limit_error'))
  if(quota&&rate)conflict('Conflicting error type evidence.')
  const auth=code==='invalid_api_key'||layers.some(o=>o.message==='Missing bearer authentication in header')
  if(auth&&(quota||rate))conflict('Conflicting authentication and limit evidence.')
  if(auth&&status!==undefined&&status!==401)conflict('Conflicting HTTP status and authentication evidence.')
  if((quota||rate)&&status!==undefined&&status!==429){
    const guidance=status===401&&code==='insufficient_quota'
      ?'HTTP 401 means authentication failed. The error.code insufficient_quota normally goes with HTTP 429, a billing or usage limit. Check the original response and paste the matching status and code together. Then check billing and limits.'
      :status===401&&!code&&types.includes('insufficient_quota')
      ?'HTTP 401 means authentication failed. The error.type insufficient_quota normally goes with HTTP 429, a billing or usage limit. Check the original response and paste the matching status and type together. Then check billing and limits.'
      :undefined
    conflict('Conflicting HTTP status and error code evidence.',guidance)
  }
  if(status===undefined&&!code&&!layers.some(o=>typeof o.type==='string'))invalid('Provide an HTTP status or structured error code.')
  if(status!==undefined&&status!==429&&!code&&layers.length===1)invalid('Provide a structured error with this HTTP status.')
  const trace=[status===undefined?'HTTP status missing':`HTTP ${status}`]
  trace.push(quota?'Quota code or type':rate?'Rate limit code or type':auth?'Authentication evidence':'Unclassified code')
  if(quota)return report(trace,'Pause automatic retries','The API reported a quota or spending issue. Retrying the same request will not restore access. Ask the account administrator to check the affected balance or limit.','Verify which project and organization sent the request. Check billing and the applicable spending or usage limit before trying one small request.','A quota error must schedule zero automatic retries.')
  if(rate)return report(trace,'Slow down the caller','The API reported a rate limit. Reduce simultaneous requests and allow the limit to reset before trying again.','Inspect request and token limits, reset headers and client concurrency. Follow Retry-After when present; use capped exponential backoff with jitter for safe retries.','Simulate consecutive rate errors. Verify a bounded retry count and no immediate loop.')
  if(status===401||auth)return report(trace,'Check authentication','The API rejected authentication. The status alone does not identify the exact credential or configuration issue.','Check the credential, organization and any IP restrictions without exposing secrets.','Verify authentication failures do not trigger an automatic retry loop.')
  if([500,502,503,504].includes(status))return report(trace,'Investigate service failure','The API returned a server error. This can be temporary, but the status alone does not establish the cause.','Check service status and request timing. For safe operations, consider bounded retries with backoff and jitter.','Verify retries are bounded and side effects are protected against duplication.')
  if(code)return report(trace,'Unrecognized error code','An error code is present, but this tool does not recognize it. The available evidence does not establish the cause.','Check the code against current API documentation and relevant logs before changing retry policy. Share it securely with support if needed, without keys or prompt content.','Unknown codes must stay unclassified.')
  return report(trace,'Collect the missing code','The available evidence does not identify the cause. Please share the error code, HTTP status and UTC time without any keys or prompt content.','Check the structured error code and status before changing retry policy.','Unknown codes must stay unclassified.')
}
function hooks(x,allowAny=false){
  if(!Array.isArray(x)||!x.length||x.length>60)invalid('Use 1 to 60 webhook samples.')
  const seen=new Set(); let kind; const trace=x.map((entry,i)=>{
    let id=entry, currentKind='delivery'
    if(isObject(entry)){
      const candidates=[]
      for(const [k,v] of Object.entries(entry))if(k.toLowerCase()==='webhook-id'||k==='webhook_id')candidates.push(v)
      if(isObject(entry.headers))for(const [k,v] of Object.entries(entry.headers))if(k.toLowerCase()==='webhook-id')candidates.push(v)
      if(!candidates.length&&entry.object==='event'){id=entry.id;currentKind='event'}
      else {if(!candidates.length||new Set(candidates).size!==1)invalid('Provide one consistent webhook ID per sample.');id=candidates[0]}
    }
    if(kind&&kind!==currentKind)invalid('Do not mix webhook delivery IDs and event IDs.');kind=currentKind
    if(typeof id!=='string'||id.length>512||!(currentKind==='event'?/^evt_[A-Za-z0-9_-]+$/:/^wh_[A-Za-z0-9_-]+$/).test(id))invalid('Provide valid webhook IDs.')
    const repeat=seen.has(id);seen.add(id)
    return (currentKind==='event'?'Event ':'Delivery ')+(i+1)+(repeat?'  ·  repeat ID':'  ·  first seen')
  });const repeats=x.length-seen.size
  const label=kind==='event'?'event ID':'delivery ID'
  return report(trace,seen.size+' unique '+label+(seen.size===1?'':'s'),repeats?'We saw the same ID more than once. Compare the job and email logs before concluding what caused an extra message.':'All sampled IDs differ. Check the job and email logs to trace what triggered an extra message.','Verify signatures before processing. Persist a unique webhook-id and enqueue work atomically. Check job-level idempotency separately.',kind==='event'?'The event IDs repeat or differ as shown; compare webhook-id headers before estimating delivery deduplication.': 'Replay '+x.length+' deliveries. Expect '+seen.size+' queued and '+repeats+' skipped in this sample. Also test concurrent delivery and worker restarts.')
}
function stream(x,fixture=true){
  if(!Array.isArray(x)||!x.length||x.length>1000)invalid('Use 1 to 1000 stream events.')
  let prev=-1, responseId
  const trace=x.map((event,i)=>{
    if(!isObject(event)||typeof event.type!=='string'||!event.type)invalid('Each stream event needs a type.')
    const ids=[event.response_id,event.response?.id].filter(v=>v!==undefined&&v!==null)
    if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size>1||(ids.length&&responseId!==undefined&&ids[0]!==responseId))conflict('Conflicting stream response IDs.')
    if(ids.length)responseId=ids[0]
    if(fixture&&event.sequence_number!==i)invalid('Use response events numbered consecutively from 0 in this fixture.')
    if(event.sequence_number!==undefined){if(!Number.isSafeInteger(event.sequence_number)||event.sequence_number<0||event.sequence_number<=prev)invalid('Stream sequence numbers must increase.');prev=event.sequence_number}
    if((terminal.has(event.type)||event.type==='error')&&i<x.length-1)invalid('Found events after a terminal response or stream error.')
    if(terminal.has(event.type)&&event.response?.status!=null&&event.response.status!==event.type.slice(9))conflict('Conflicting terminal response status.')
    return safeEvents.has(event.type)?event.type:'Other stream event'
  })
  const last=x.at(-1),test='Only mark the answer complete on response.completed. Keep partial output visibly separate.'
  if(last.type==='response.completed')return report(trace,'Completion observed','The API marked this response complete. If the screen showed only part of it, compare the final response with what appeared in the app.','Compare final content with assembled deltas and the rendered view.',test)
  if(last.type==='response.failed')return report(trace,'Failure confirmed','The response ended in a failure. We need the request ID and UTC time to trace the error. Please omit keys and message text.','Inspect response.error and check the incident window before assigning a cause.',test)
  if(last.type==='error')return report(trace,'Stream error observed','The stream reported an error. This does not establish the final response status.','Check the error code and stored response status if available. Avoid replaying side effects.',test)
  if(last.type==='response.incomplete'){
    const cap=last.response?.incomplete_details?.reason==='max_output_tokens'
    return report(trace,cap?'Output budget reached':'Incomplete response',cap?'The response ran out of output tokens. A shorter answer or a larger output allowance may help.':'The API reported an incomplete answer. We need the reason field to explain what happened.','Inspect incomplete_details.reason. Check cost and context constraints before changing limits.',test)
  }
  return report(trace,'Final status unknown','The recording ends before a final response status. We cannot tell yet whether generation stopped or the connection ended.','Compare client disconnect time, proxy timeouts and the stored response status if available. Avoid replaying side effects.',test)
}
export function analyze(mode,x){
  if(mode==='limits')return limits(x)
  if(mode==='hooks')return hooks(x)
  if(mode==='stream')return stream(x)
  invalid('Unknown tool.')
}
function parseSSE(raw){
  const blocks=raw.replace(/\r\n?/g,'\n').split(/\n\n+/);const events=[];let done=false
  for(const block of blocks){
    let name;const data=[]
    for(const line of block.split('\n')){
      if(!line||line.startsWith(':'))continue
      const index=line.indexOf(':'),field=index<0?line:line.slice(0,index);let value=index<0?'':line.slice(index+1);if(value.startsWith(' '))value=value.slice(1)
      if(field==='event')name=value
      if(field==='data')data.push(value)
    }
    if(!data.length)continue
    const payload=data.join('\n');if(done)invalid('Found stream data after the end marker.');if(payload==='[DONE]'){done=true;continue}
    let event;try{event=JSON.parse(payload)}catch{invalid('Invalid SSE event JSON.')}
    if(!isObject(event))invalid('Invalid SSE event JSON.')
    if(name&&name!=='message'&&event.type&&name!==event.type)conflict('Conflicting SSE event types.')
    if(!event.type&&name&&name!=='message')event={...event,type:name}
    events.push(event)
  }
  return events
}
export function analyzeText(mode,raw){
  if(typeof raw!=='string'||raw.length>2000000)invalid('Provide text up to 2 MB.')
  if(!Object.hasOwn(cases,mode))invalid('Unknown tool.')
  const text=raw.trim();if(!text)invalid('Provide input to analyze.')
  let parsed,validJSON=true;try{parsed=JSON.parse(text)}catch{validJSON=false}
  if(mode==='limits'){if(!validJSON)invalid('Invalid error JSON.');return limits(parsed)}
  if(mode==='stream'){
    if(validJSON)return stream(Array.isArray(parsed)?parsed:[parsed],false)
    return stream(parseSSE(raw),false)
  }
  if(validJSON){
    const samples=Array.isArray(parsed)?parsed:[parsed]
    return hooks(samples,true)
  }
  const lines=raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
  if(lines.some(line=>line.startsWith('{')||line.startsWith('[')||line.startsWith('\"')))invalid('Invalid webhook JSON.')
  const headerMode=lines.some(line=>/^webhook-id\s*:/i.test(line))
  if(headerMode&&!lines.every(line=>/^webhook-id\s*:/i.test(line)))invalid('Use only webhook-id header rows.')
  const ids=headerMode?lines.map(line=>line.slice(line.indexOf(':')+1).trim()):lines
  return hooks(ids,true)
}
