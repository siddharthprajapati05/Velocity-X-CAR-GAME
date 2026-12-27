import { readFile, writeFile } from 'node:fs/promises'
import cars from './src/cars.json' with { type: 'json' }

let html = await readFile('dist/index.html','utf8')
const models = {}
for (const {id} of cars) {
  const bytes = await readFile('public/models/cars/'+id+'.glb')
  models[id] = 'data:model/gltf-binary;base64,'+bytes.toString('base64')
}
const script = /<script [^>]*src="\.\/([^"]+)"[^>]*><\/script>/
const style = /<link [^>]*href="\.\/([^"]+.css)"[^>]*>/
const js = await readFile('dist/'+html.match(script)[1],'utf8')
const css = await readFile('dist/'+html.match(style)[1],'utf8')
html = html.replace(style,()=>'<style>'+css+'</style>')
html = html.replace(script,()=>'<script type="module">window.models='+JSON.stringify(models)+';\n'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
const notices = await readFile("THIRD_PARTY.txt","utf8") + await readFile("public/models/cars/SOURCES.md","utf8")
  + '\n' + await readFile("src/trial-assets/SOURCES.md","utf8")
html = html.replace("</body>",()=>"<template id=notices>"+notices.replaceAll("<","&lt;")+"</template></body>")
await writeFile('Velocity X Garage.html',html)
