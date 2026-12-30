import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { defineConfig } from 'vite'
import cars from './src/cars.json' with { type: 'json' }

export default defineConfig(({command,mode})=>{
  const offline=mode==='offline'
  const hosted=command==='build' && !offline
  const files={}
  const models={}
  if(hosted){
    // Binary assets may not get HTTP compression. Pack each GLB independently
    // so the browser only fetches chosen cars, even on a basic static host.
    for(const {id} of cars){
      const bytes=gzipSync(readFileSync('public/models/cars/'+id+'.glb'))
      const hash=createHash('sha256').update(bytes).digest('hex').slice(0,16)
      const fileName='assets/'+id+'-'+hash+'.bin'
      files[fileName]=bytes
      models[id]='./'+fileName
    }
    files['notices.txt']=['THIRD_PARTY.txt','public/models/cars/SOURCES.md','src/trial-assets/SOURCES.md']
      .map(path=>readFileSync(path,'utf8')).join('\n')
  }
  return {
    base:'./',
    publicDir:command==='serve'?'public':false,
    define:{__CAR_FILES__:JSON.stringify(models)},
    plugins:hosted?[{
      name:'garage-assets',
      buildStart(){
        for(const [fileName,source] of Object.entries(files)){
          this.emitFile({type:'asset',fileName,source})
        }
      },
      transformIndexHtml(){
        return [
          {tag:'link',attrs:{rel:'license',href:'./notices.txt'}},
          {tag:'link',attrs:{rel:'preload',as:'fetch',crossorigin:'anonymous',href:models[cars[0].id]}}
        ]
      }
    }]:[],
    build:{
      assetsInlineLimit:offline?Number.MAX_SAFE_INTEGER:0,
      modulePreload:offline?false:{polyfill:false},
      chunkSizeWarningLimit:1200,
      rollupOptions:{
        output:offline?{inlineDynamicImports:true}:{
          manualChunks(id){
            if(id.includes('/node_modules/three/build/'))return 'three'
          }
        }
      }
    }
  }
})
