import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
const read=name=>readFileSync('web/'+name,'utf8')
const code=read('engine.js')+'\n{\n'+read('desk.js').replace(/^import .*\n/,'')+'\n}'
const icon='data:image/svg+xml;base64,'+Buffer.from(read('icon.svg')).toString('base64')
const blossom=name=>'data:image/svg+xml;base64,'+Buffer.from(read(name)).toString('base64')
const html=read('index.html').replaceAll('icon.svg',icon).replaceAll('openai-blossom-black.svg',blossom('openai-blossom-black.svg')).replaceAll('openai-blossom-white.svg',blossom('openai-blossom-white.svg')).replace('<link rel="stylesheet" href="desk.css">',()=>'<style>'+read('desk.css')+'</style>').replace('<script type="module" src="desk.js"></script>',()=>'<script type="module">'+code+'</script>').replace('<a href="/">by Ramen Protocol ↗</a>','<span>by Ramen Protocol</span>')
mkdirSync('dist',{recursive:true})
writeFileSync('dist/Signal-Desk.html',html)
