import test from 'node:test'
import assert from 'node:assert/strict'
import {cases,analyze} from './web/engine.js'
const titles={limits:['Slow down the caller','Pause automatic retries','Collect the missing code','Check authentication'],stream:['Final status unknown','Output budget reached','Failure confirmed','Completion observed'],hooks:['1 unique delivery ID','2 unique delivery IDs','2 unique delivery IDs']}
for(const [mode,c] of Object.entries(cases)) Object.entries(c.examples).forEach(([name,input],i)=>test(name,()=>{
 const r=analyze(mode,input)
 assert.equal(r.title,titles[mode][i])
 for(const field of ['customer','next','test'])assert.ok(r[field].length>20)
}))
test('never conflate quota with retries',()=>assert.match(analyze('limits',cases.limits.examples['Quota exhausted']).test,/zero automatic/))
test('interleaved retries',()=>assert.match(analyze('hooks',['wh_a','wh_b','wh_a']).test,/2 queued and 1 skipped/))
test('unknown incomplete reason',()=>assert.equal(analyze('stream',[{type:'response.incomplete',sequence_number:0}]).title,'Incomplete response'))
test('untrusted fields stay out of report',()=>assert.ok(!JSON.stringify(analyze('limits',{status:429,error:{code:'untrusted'}})).includes('untrusted')))
for(const [i,[mode,x]] of [['limits',{status:500}],['hooks',[]],['hooks',['wrong']],['stream',[{type:'response.created',sequence_number:2}]],['stream',[{type:'response.completed',sequence_number:0},{type:'response.failed',sequence_number:1}]]].entries())test('reject invalid sample '+i,()=>assert.throws(()=>analyze(mode,x)))

import {analyzeText} from './web/engine.js'
const secret='SECRET_PRIVATE_SENTINEL'
function safeRun(mode,input){const result=analyzeText(mode,input);assert.ok(!JSON.stringify(result).includes(secret));return result}
test('direct and nested API quota errors without status',()=>{
 for(const code of ['insufficient_quota','credit_balance_exhausted','organization_spend_limit_exceeded','project_spend_limit_exceeded','api_key_spend_limit_exceeded','organization_usage_limit_exceeded']){
  assert.equal(safeRun('limits',JSON.stringify({error:{error:{code,type:'rate_limit_error',message:secret}}})).title,'Pause automatic retries')
 }
})
test('HTTP 429 distinguishes exhausted credit and organization spend from slow down',()=>{
 for(const code of ['credit_balance_exhausted','organization_spend_limit_exceeded']){
  const r=safeRun('limits',JSON.stringify({status:429,error:{code,message:secret}}))
  assert.equal(r.title,'Pause automatic retries')
  assert.deepEqual(r.trace,['HTTP 429','Quota code or type'])
  assert.match(r.test,/zero automatic retries/)
 }
 const r=safeRun('limits',JSON.stringify({status:429,error:{code:'slow_down',message:secret}}))
 assert.equal(r.title,'Slow down the caller')
 assert.deepEqual(r.trace,['HTTP 429','Rate limit code or type'])
 assert.match(r.test,/bounded retry count/)
})
test('rate, auth and transient diagnoses use explicit evidence',()=>{
 assert.equal(safeRun('limits',JSON.stringify({status:429,error:{code:'slow_down',message:secret}})).title,'Slow down the caller')
 assert.equal(safeRun('limits',JSON.stringify({error:{message:'Missing bearer authentication in header',type:'invalid_request_error',code:null}})).title,'Check authentication')
 assert.equal(safeRun('limits',JSON.stringify({status:503,error:{message:secret}})).title,'Investigate service failure')
 assert.equal(safeRun('limits',JSON.stringify({error:{type:'rate_limit_error',message:secret}})).title,'Slow down the caller')
})
test('contradictory and invalid errors are rejected safely',()=>{
 for(const x of [{status:401,error:{code:'insufficient_quota'}},{status:429,error:{status:401}},{status:503,error:{message:'Missing bearer authentication in header'}}])assert.throws(()=>analyzeText('limits',JSON.stringify(x)),e=>!e.message.includes(secret))
 assert.throws(()=>analyzeText('limits','{"'+secret),e=>!e.message.includes(secret))
})
test('raw CRLF SSE handles completion, incomplete, failure, missing terminal and error',()=>{
 const event=(type,seq,more={})=>`event: ${type}\r\ndata: ${JSON.stringify({type,sequence_number:seq,private:secret,...more})}\r\n\r\n`
 const start=event('response.created',0)
 for(const [raw,title] of [[start+event('response.completed',1),'Completion observed'],[start+event('response.failed',1),'Failure confirmed'],[start+event('response.incomplete',1,{response:{status:'incomplete',incomplete_details:{reason:'max_output_tokens'}}}),'Output budget reached'],[start,'Final status unknown'],[start+event('error',1),'Stream error observed']])assert.equal(safeRun('stream',raw).title,title)
})
test('SSE rejects conflicts and sanitizes unknown events',()=>{
 assert.throws(()=>analyzeText('stream','event: response.completed\ndata: {"type":"response.failed"}\n\n'))
 assert.throws(()=>analyzeText('stream','data: {"type":"response.completed","response":{"status":"failed"}}\n\n'))
 assert.throws(()=>analyzeText('stream',`data: ${secret}\n\n`),e=>!e.message.includes(secret))
 assert.deepEqual(safeRun('stream',`data: {"type":"${secret}"}\n\n`).trace,['Other stream event'])
})
test('webhook headers, objects, and ID lists count without exposing IDs',()=>{
 for(const input of [`webhook-id: wh_${secret}\nwebhook-id: wh_${secret}`,JSON.stringify([{headers:{'webhook-id':'wh_'+secret}},{headers:{'Webhook-Id':'wh_'+secret}}]),`wh_${secret}\nwh_${secret}`]){
  const r=safeRun('hooks',input);assert.equal(r.title,'1 unique delivery ID');assert.match(r.test,/1 queued and 1 skipped/)
 }
})

test('event IDs are distinguished from webhook delivery IDs',()=>{
 const r=safeRun('hooks',JSON.stringify([{object:'event',id:'evt_'+secret},{object:'event',id:'evt_'+secret}]))
 assert.equal(r.title,'1 unique event ID');assert.match(r.test,/compare webhook-id/)
 assert.throws(()=>analyzeText('hooks',JSON.stringify([{object:'event',id:'evt_a'},{headers:{'webhook-id':'wh_a'}}])))
})
test('real missing bearer API body is recognized without HTTP status',()=>{
 const raw=JSON.stringify({error:{message:'Missing bearer authentication in header',type:'invalid_request_error',param:null,code:null}})
 const result=analyzeText('limits',raw);assert.equal(result.title,'Check authentication');assert.ok(!result.trace.includes('HTTP 429'))
})

test('reject junk, malformed webhook JSON and conflicting HTTP evidence',()=>{
 for(const raw of ['junk','{broken','webhook-id: wh_a\ncontent-type: application/json','wh_a\n   x','webhook-id: '])assert.throws(()=>analyzeText('hooks',raw))
 for(const x of [{status:200,error:{code:'insufficient_quota'}},{status:429,error:{code:'insufficient_quota',message:'Missing bearer authentication in header'}}])assert.throws(()=>analyzeText('limits',JSON.stringify(x)))
})
test('recognize explicit error types and invalid API key code',()=>{
 for(const [error,title] of [[{type:'insufficient_quota'},'Pause automatic retries'],[{type:'rate_limit_error'},'Slow down the caller'],[{code:'invalid_api_key'},'Check authentication']])assert.equal(analyzeText('limits',JSON.stringify({error})).title,title)
})
test('reject mixed response streams and events after end marker',()=>{
 const e=(id,n)=>({type:'response.created',sequence_number:n,response:{id}})
 assert.throws(()=>analyzeText('stream',JSON.stringify([e('resp_a',0),e('resp_b',1)])))
 assert.throws(()=>analyzeText('stream',JSON.stringify([e('resp_a',0),e('resp_a',0)])))
 assert.throws(()=>analyzeText('stream','data: [DONE]\n\ndata: {"type":"response.completed"}\n\n'))
})

test('unknown error codes are distinguished from missing codes without disclosure',()=>{
 const r=analyzeText('limits',JSON.stringify({status:429,error:{code:'secret_unrecognized_code'}}))
 assert.equal(r.title,'Unrecognized error code');assert.doesNotMatch(JSON.stringify(r),/secret_unrecognized_code/);assert.match(r.next,/documentation/)
 assert.equal(analyzeText('limits',JSON.stringify({status:429})).title,'Collect the missing code')
})
test('conflicting evidence exposes a safe conflict flag',()=>{
 for(const input of [{status:401,error:{code:'rate_limit_exceeded'}},{status:429,error:{status:401}},{status:503,error:{code:'invalid_api_key'}}])assert.throws(()=>analyzeText('limits',JSON.stringify(input)),e=>e.conflict===true&&!e.message.includes('rate_limit_exceeded'))
})

test('contradictory quota and rate types conflict unless a known code takes precedence',()=>{
 const input={status:429,type:'insufficient_quota',error:{type:'rate_limit_error'}}
 assert.throws(()=>analyzeText('limits',JSON.stringify(input)),e=>e.conflict===true)
 input.error.code='insufficient_quota'
 assert.equal(analyzeText('limits',JSON.stringify(input)).title,'Pause automatic retries')
 input.error.code='rate_limit_exceeded'
 assert.equal(analyzeText('limits',JSON.stringify(input)).title,'Slow down the caller')
})

test('conflict guidance explains known quota and authentication mismatch safely',()=>{
 for(const field of ['code','type']){
  const input={status:401,error:{[field]:'insufficient_quota',message:secret}}
  assert.throws(()=>analyzeText('limits',JSON.stringify(input)),e=>{
   assert.equal(e.conflict,true)
   assert.match(e.guidance,/HTTP 401/)
   assert.match(e.guidance,new RegExp('error\\.'+field+' insufficient_quota'))
   assert.match(e.guidance,/HTTP 429/)
   assert.match(e.guidance,/authentication/)
   assert.match(e.guidance,/billing and limits/)
   assert.ok(!e.guidance.includes(secret))
   return true
  })
 }
})
test('conflicts and invalid formats give controlled recovery guidance',()=>{
 const inputs=[
  ['limits',JSON.stringify({status:503,error:{code:'invalid_api_key',message:secret}})],
  ['limits',JSON.stringify({status:429,error:{status:401,code:secret}})],
  ['limits','{'+secret],
  ['hooks',JSON.stringify([{headers:{'webhook-id':'wh_'+secret},webhook_id:'wh_other'}])],
  ['hooks',JSON.stringify([{object:'event',id:'evt_'+secret},{headers:{'webhook-id':'wh_other'}}])],
  ['stream',JSON.stringify([{type:'response.created',response_id:secret},{type:'response.completed',response_id:'other'}])],
  ['stream','event: response.completed\ndata: {"type":"response.failed","secret":"'+secret+'"}\n\n'],
  ['stream','data: '+secret+'\n\n']
 ]
 for(const [mode,raw] of inputs)assert.throws(()=>analyzeText(mode,raw),e=>typeof e.guidance==='string'&&e.guidance.length>0&&!e.guidance.includes(secret)&&!e.message.includes(secret))
})
