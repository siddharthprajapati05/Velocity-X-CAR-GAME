import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { test } from 'node:test'
import cars from '../src/cars.json' with {type:'json'}

const read=name=>readFileSync('dist/'+name)
const assets=readdirSync('dist/assets').filter(name=>!name.startsWith('.'))
const html=read('index.html').toString()

test('hosted edition loads a small entry and only preloads the home Aventador',()=>{
  assert.match(html,/<title>Zero Gravity<\/title>/)
  assert.match(html,/aria-label="Zero Gravity home"/)
  const initial=[...html.matchAll(/(?:src|href)="\.\/(assets\/[^"]+)"/g)].map(match=>match[1])
  assert.equal(initial.filter(path=>path.endsWith('.bin')).length,1)
  assert.ok(initial.some(path=>path.startsWith('assets/lamborghini-aventador-')))
  assert.ok(initial.reduce((bytes,path)=>bytes+read(path).length,0)<4_000_000)
  assert.ok(!html.includes('window.models='))
  assert.ok(assets.some(name=>name.startsWith('test-drive-')))
  assert.ok(!initial.some(path=>path.includes('test-drive-')))
  assert.ok(!assets.some(name=>/^(home-driver|driver-face|driver-profile)/.test(name)))
  assert.ok(!assets.some(name=>/\.(glb|map|html)$/.test(name)))
  for(const file of ['THIRD_PARTY.txt','public/models/cars/SOURCES.md','src/trial-assets/SOURCES.md']){
    assert.ok(read('notices.txt').includes(readFileSync(file)))
  }
})

test('hosted models unpack byte for byte to the source GLBs',()=>{
  const packed=assets.filter(name=>name.endsWith('.bin'))
  assert.equal(packed.length,cars.length)
  for(const {id} of cars){
    const file=packed.find(name=>name.startsWith(id+'-'))
    assert.ok(file,id)
    const original=readFileSync('public/models/cars/'+id+'.glb')
    assert.ok(gunzipSync(read('assets/'+file)).equals(original),id)
  }
})
