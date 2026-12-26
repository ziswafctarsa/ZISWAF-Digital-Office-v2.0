import assert from 'node:assert/strict'
import {test} from 'node:test'
import {selectOcrPages} from '../src/features/ocrPolicy.ts'

test('OCR validates PDF pages and caps the number of pages per run',()=>{
  assert.deepEqual(selectOcrPages('1',6),[1])
  assert.deepEqual(selectOcrPages(' 2 - 4 ',6),[2,3,4])
  assert.throws(()=>selectOcrPages('2,4',6),/rentang/)
  for(const range of ['0','6-2','2-7','9007199254740992']){
    assert.throws(()=>selectOcrPages(range,6),/jumlah halaman/)
  }
  assert.equal(selectOcrPages('1-20',25).length,20)
  assert.throws(()=>selectOcrPages('1-21',25),/maksimal 20/)
})
