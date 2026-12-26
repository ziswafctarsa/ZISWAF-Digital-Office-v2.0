import {copyFile,mkdir} from 'node:fs/promises'
const output=new URL('../public/ocr-languages/',import.meta.url)
await mkdir(output,{recursive:true})
for(const code of ['ind','eng']){
  await copyFile(new URL('../node_modules/@tesseract.js-data/'+code+'/4.0.0_best_int/'+code+'.traineddata.gz',import.meta.url),
    new URL(code+'.traineddata.gz',output))
}
