import test from 'node:test'
import assert from 'node:assert/strict'
import { initialLetters, matchesLetter, templates, templateBodies } from '../src/features/demo.ts'
test('synthetic data fills all registers without official numbers',()=>{
 assert.equal(new Set(initialLetters.map(l=>l.category)).size,5)
 assert.ok(initialLetters.every(l=>l.number.startsWith('DEMO-')))
 assert.equal(new Set(initialLetters.map(l=>l.id)).size,initialLetters.length)
})
test('search filters are combined deterministically',()=>{
 const row=initialLetters[0]
 assert.ok(matchesLetter(row,' koordinasi ',row.status,'2026'))
 assert.ok(!matchesLetter(row,'koordinasi','Draft','2026'))
 assert.ok(!matchesLetter(row,'koordinasi',row.status,'2027'))
})
test('nine editable example templates have bodies',()=>{
 assert.equal(templates.length,9)
 assert.equal(new Set(templates).size,9)
 assert.equal(templateBodies.length,9)
 assert.ok(templateBodies.every(t=>t.trim().length>30))
})
