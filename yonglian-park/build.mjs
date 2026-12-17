import {build} from 'esbuild'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const compiled=await build({entryPoints:['src/app.js'],bundle:true,minify:true,write:false,format:'iife',target:'es2022',legalComments:'inline'})
const file=async name=>readFile(name,'utf8')
const css=await file('src/style.css')
const html=(await file('src/index.html')).replace('<!--CSS-->',()=>'<style>'+css+'</style>').replace('<!--JS-->',()=>'<script>'+compiled.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
await mkdir('dist',{recursive:true})
const licenses=(await Promise.all(['three','lucide'].map(async name=>name+'\n'+await file('node_modules/'+name+'/LICENSE')))).join('\n\n')
await writeFile('dist/index.html',html.replace('</body>',()=>'<template id="licenses">'+licenses.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></body>'))
