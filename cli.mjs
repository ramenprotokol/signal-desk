import {analyze,analyzeText,cases} from './web/engine.js'
import {readFileSync} from 'node:fs'
const [mode,example]=process.argv.slice(2)
try{
 if(!Object.hasOwn(cases,mode)) throw Error('Choose limits, stream or hooks and a sample number starting at 1, or pipe input on stdin.')
 let result
 if(example!==undefined){
  if(!/^[1-9]\d*$/.test(example)||Number(example)>Object.values(cases[mode].examples).length)throw Error('Choose a valid sample number.')
  result=analyze(mode,Object.values(cases[mode].examples)[Number(example)-1])
 }else result=analyzeText(mode,readFileSync(0,'utf8'))
 console.log(JSON.stringify(result,null,2))
}catch(e){console.error(e instanceof Error?e.message:'Unable to analyze input.');process.exitCode=1}
