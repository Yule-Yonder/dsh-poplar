import test from 'node:test'
import assert from 'node:assert/strict'
import { measureGutters } from '../src/gutters.js'

test('仅在正文左右都有足够留白时显示', () => {
  const frame = {left:100,right:1500,top:80,width:1400}
  const seat = {top:800}
  assert.deepEqual(measureGutters(frame,{left:350,right:1250,width:900},seat),{left:116,right:1266,leftWidth:218,rightWidth:202,top:96,height:688})
  assert.equal(measureGutters(frame,{left:220,right:1400,width:1180},seat),null)
  assert.equal(measureGutters(frame,{left:50,right:1000,width:950},seat),null)
  assert.equal(measureGutters(frame,{left:350,right:1250,width:900},{top:200}),null)
})
