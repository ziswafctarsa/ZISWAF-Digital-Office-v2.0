import { readFile, writeFile } from 'node:fs/promises'
const dist = new URL('../dist/',import.meta.url)
let html=await readFile(new URL('index.html',dist),'utf8')
const js=html.match(/<script type="module"[^>]+src="([^"]+)"[^>]*><\/script>/)
const css=html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)
if(!js||!css) throw Error('Build Vite diperlukan terlebih dahulu')
const logo='data:image/png;base64,'+(await readFile(new URL('brand/ziswaf-logo.png',dist))).toString('base64')
const hero='data:image/webp;base64,'+(await readFile(new URL('brand/office-hero.webp',dist))).toString('base64')
const letterhead='data:image/png;base64,'+(await readFile(new URL('brand/letterhead.png',dist))).toString('base64')
const bundle=(await readFile(new URL(js[1].slice(1),dist),'utf8')).replaceAll('/brand/ziswaf-logo.png',logo).replaceAll('/brand/office-hero.webp',hero).replaceAll('/brand/letterhead.png',letterhead).replaceAll('</script','<\\/script')
const styles=await readFile(new URL(css[1].slice(1),dist),'utf8')
html=html.replace(js[0],()=>'<script type="module">'+bundle+'</script>').replace(css[0],()=>'<style>'+styles+'</style>').replace('— Development','— Prototype Tahap 01.5')
await writeFile(process.argv[2]||'ZISWAF-Digital-Office-Preview-Stage-01.html',html)

