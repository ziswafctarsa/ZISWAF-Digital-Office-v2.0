import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import { Extension, type Editor, type JSONContent } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle, FontFamily, FontSize } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Italic, Underline, Strikethrough, Undo2, Redo2, IndentIncrease, IndentDecrease } from 'lucide-react'
import { alignColonRows, defaultParagraphFormat, letterFonts, plainBodyFromRich, resolveFormatting, richBodyFromPlain, type LetterFont, type ParagraphFormat, type RichParagraph, type RichTextRun } from './letterFormatting'
import { getLetterTemplate, type LetterDraft } from './letterTemplates'
import { letterHeader, letterTable, letterClosing, signatureColumns, signatureParagraphs, signatureParagraphText, signatureValue, SIGNATURE_NAME_PLACEHOLDER, SIGNATURE_POSITION_PLACEHOLDER, letterAfterSignature } from './letterLayout'

const attrStyles:Record<string,string>={lineSpacing:'line-height',paragraphSpacing:'margin-bottom',indentLeftCm:'margin-left',indentRightCm:'margin-right',firstLineCm:'text-indent',tabStopCm:'tab-size'}
const ParagraphFormatting=Extension.create({
 name:'letterParagraphFormatting',
 addGlobalAttributes(){return [{types:['paragraph'],attributes:Object.fromEntries(Object.entries(attrStyles).map(([key,property])=>[key,{
  default:null,
  parseHTML:(element:HTMLElement)=>{const value=element.getAttribute('data-'+key.toLowerCase());return value===null?null:Number(value)},
  renderHTML:(attributes:Record<string,unknown>)=>{
   if(attributes[key]===null||attributes[key]===undefined)return {}
   const unit=key==='lineSpacing'?'':key==='paragraphSpacing'?'pt':'cm'
   return {['data-'+key.toLowerCase()]:attributes[key],style:property+':'+attributes[key]+unit}
  }
 }]))}]}
})
const TabKey=Extension.create({name:'letterTabKey',addKeyboardShortcuts(){return {Tab:()=>{const {state,view}=this.editor;if(!this.editor.isEditable)return false;view.dispatch(state.tr.insertText('\t'));return true}}}})

function toJson(paragraphs:RichParagraph[]):JSONContent {
 return {type:'doc',content:paragraphs.map(p=>({type:'paragraph',attrs:{...p.format,textAlign:p.format.alignment},content:p.runs.filter(run=>run.text).map(run=>{
  const marks:NonNullable<JSONContent['marks']>=[]
  if(run.bold)marks.push({type:'bold'})
  if(run.italic)marks.push({type:'italic'})
  if(run.underline)marks.push({type:'underline'})
  if(run.strike)marks.push({type:'strike'})
  if(run.font||run.fontSize)marks.push({type:'textStyle',attrs:{fontFamily:run.font,fontSize:run.fontSize?run.fontSize+'pt':null}})
  return {type:'text',text:run.text,marks}
 })}))}
}

function readEditor(editor:Editor,draft:LetterDraft):RichParagraph[]{
 const base=resolveFormatting(draft.formatting)
 const defaults=defaultParagraphFormat(base,draft.alignment)
 return ((editor.getJSON() as JSONContent).content||[]).map(node=>{
  const attrs=node.attrs||{}
  const format={...defaults,alignment:attrs.textAlign||defaults.alignment}
  for(const key of Object.keys(attrStyles) as (keyof typeof attrStyles)[]){if(attrs[key]!==null&&attrs[key]!==undefined)(format as Record<string,unknown>)[key]=Number(attrs[key])}
  const runs:RichTextRun[]=[]
  for(const child of node.content||[]){
   if(child.type!=='text')continue
   const marks=child.marks||[]
   const style=marks.find(mark=>mark.type==='textStyle')?.attrs
   const font=letterFonts.includes(style?.fontFamily)?style?.fontFamily as LetterFont:base.font
   const fontSize=style?.fontSize?Number.parseFloat(style.fontSize):base.fontSize
   runs.push({text:child.text||'',font,fontSize,bold:marks.some(mark=>mark.type==='bold'),italic:marks.some(mark=>mark.type==='italic'),underline:marks.some(mark=>mark.type==='underline'),strike:marks.some(mark=>mark.type==='strike')})
  }
  return {runs,format}
 })
}

function reconcileColon(editor:Editor){
 const {state,view}=editor
 const {from,to,$from}=state.selection
 const positions:{pos:number;text:string}[]=[]
 if(from===to&&$from.parent.type.name==='paragraph')positions.push({pos:$from.before(),text:$from.parent.textContent})
 else state.doc.nodesBetween(from,to,(node,pos)=>{if(node.type.name==='paragraph')positions.push({pos,text:node.textContent})})
 const tr=state.tr
 for(const {pos,text} of positions.reverse()){
  const changed=alignColonRows(text)
  if(changed===text)continue
  const colon=text.indexOf(':'),nextColon=changed.indexOf(':')
  if(colon<0||nextColon<0)continue
  const oldBefore=text.slice(0,colon),newBefore=changed.slice(0,nextColon)
  const oldAfter=text.slice(colon+1),newAfter=changed.slice(nextColon+1)
  const beforeStart=oldBefore.trimEnd().length
  const afterGap=oldAfter.length-oldAfter.trimStart().length
  if(oldAfter!==newAfter)tr.insertText(' ',pos+colon+2,pos+colon+2+afterGap)
  if(oldBefore!==newBefore)tr.insertText('\t',pos+1+beforeStart,pos+1+colon)
 }
 if(tr.docChanged)view.dispatch(tr)
 editor.commands.focus()
}

function Toolbar({editor,draft,zoom,onZoomChange}:{editor:Editor;draft:LetterDraft;zoom:string;onZoomChange:(value:string)=>void}){
 const base=resolveFormatting(draft.formatting)
 const state=useEditorState({editor,selector:({editor:instance})=>({
  style:instance.getAttributes('textStyle'),para:instance.getAttributes('paragraph'),
  bold:instance.isActive('bold'),italic:instance.isActive('italic'),underline:instance.isActive('underline'),strike:instance.isActive('strike'),
  align:instance.getAttributes('paragraph').textAlign||'left',canUndo:instance.can().undo(),canRedo:instance.can().redo()
 })})
 const para=(key:keyof ParagraphFormat,value:number)=>editor.chain().focus().updateAttributes('paragraph',{[key]:value}).run()
 const selectionButton=(label:string,active:boolean,action:()=>unknown,icon:React.ReactNode)=><button type="button" className="icon-btn" aria-label={label} title={label} aria-pressed={active} onMouseDown={e=>e.preventDefault()} onClick={action}>{icon}</button>
 return <div className="word-ribbon" aria-label="Toolbar format surat">
  <div className="word-ribbon-row">
   <div className="word-ribbon-group">
    <button type="button" className="icon-btn" aria-label="Urungkan" title="Urungkan" disabled={!state.canUndo} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().undo().run()}><Undo2 size={17}/></button>
    <button type="button" className="icon-btn" aria-label="Ulangi" title="Ulangi" disabled={!state.canRedo} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().redo().run()}><Redo2 size={17}/></button>
   </div>
   <div className="word-ribbon-group">
    <label>Font<select aria-label="Font" value={state.style.fontFamily||base.font} onChange={e=>editor.chain().focus().setFontFamily(e.target.value).run()}>{letterFonts.map(font=><option key={font}>{font}</option>)}</select></label>
    <label>Ukuran<select aria-label="Ukuran huruf (pt)" value={Number.parseFloat(state.style.fontSize)||base.fontSize} onChange={e=>editor.chain().focus().setFontSize(e.target.value+'pt').run()}>{[8,9,10,11,12,13,14,16,18,20,22,24,28,32,36].map(size=><option key={size}>{size}</option>)}</select></label>
    {selectionButton('Tebal',state.bold,()=>editor.chain().focus().toggleBold().run(),<Bold size={16}/>)}
    {selectionButton('Miring',state.italic,()=>editor.chain().focus().toggleItalic().run(),<Italic size={16}/>)}
    {selectionButton('Garis bawah',state.underline,()=>editor.chain().focus().toggleUnderline().run(),<Underline size={16}/>)}
    {selectionButton('Coret',state.strike,()=>editor.chain().focus().toggleStrike().run(),<Strikethrough size={16}/>)}
   </div>
   <div className="word-ribbon-group">
    {selectionButton('Rata kiri',state.align==='left',()=>editor.chain().focus().setTextAlign('left').run(),<AlignLeft size={16}/>)}
    {selectionButton('Rata tengah',state.align==='center',()=>editor.chain().focus().setTextAlign('center').run(),<AlignCenter size={16}/>)}
    {selectionButton('Rata kanan',state.align==='right',()=>editor.chain().focus().setTextAlign('right').run(),<AlignRight size={16}/>)}
    {selectionButton('Rata kanan kiri',state.align==='justify',()=>editor.chain().focus().setTextAlign('justify').run(),<AlignJustify size={16}/>)}
    <label>Spasi baris<select aria-label="Spasi baris" value={state.para.lineSpacing??base.lineSpacing} onChange={e=>para('lineSpacing',Number(e.target.value))}>{[1,1.15,1.25,1.5,1.75,2].map(size=><option key={size} value={size}>{String(size).replace('.',',')}</option>)}</select></label>
    <label>Sesudah (pt)<select aria-label="Spasi paragraf (pt)" value={state.para.paragraphSpacing??0} onChange={e=>para('paragraphSpacing',Number(e.target.value))}>{[0,3,6,9,12,18,24].map(size=><option key={size}>{size}</option>)}</select></label>
   </div>
   <div className="word-ribbon-group word-ribbon-zoom">
    <label>Zoom<select aria-label="Zoom kertas" value={zoom} onChange={e=>onZoomChange(e.target.value)}><option value="fit">Sesuaikan</option>{[50,75,100,125,150].map(value=><option key={value} value={value}>{value}%</option>)}</select></label>
   </div>
  </div>
  <div className="word-ribbon-row">
   <div className="word-ribbon-group">
    {selectionButton('Kurangi indentasi',false,()=>para('indentLeftCm',Math.max(0,(state.para.indentLeftCm||0)-.5)),<IndentDecrease size={16}/>)}
    {selectionButton('Tambah indentasi',false,()=>para('indentLeftCm',Math.min(8,(state.para.indentLeftCm||0)+.5)),<IndentIncrease size={16}/>)}
    <label>Indent kiri (cm)<select aria-label="Indentasi kiri" value={state.para.indentLeftCm??0} onChange={e=>para('indentLeftCm',Number(e.target.value))}>{[0,.5,1,1.5,2,2.5,3,4,5,6,7,8].map(size=><option key={size}>{size}</option>)}</select></label>
    <label>Baris pertama (cm)<select aria-label="Indentasi baris pertama" value={state.para.firstLineCm??0} onChange={e=>para('firstLineCm',Number(e.target.value))}>{[-1,-.5,0,.5,1,1.5,2,2.5].map(size=><option key={size}>{size}</option>)}</select></label>
    <label>Indent kanan (cm)<select aria-label="Indentasi kanan" value={state.para.indentRightCm??0} onChange={e=>para('indentRightCm',Number(e.target.value))}>{[0,.5,1,1.5,2,2.5,3,4].map(size=><option key={size}>{size}</option>)}</select></label>
    <label>Tab stop (cm)<select aria-label="Posisi tab (cm)" value={state.para.tabStopCm??base.tabStopCm} onChange={e=>para('tabStopCm',Number(e.target.value))}>{[2,2.5,3,3.5,4,4.5,5,5.5,6,7,8].map(size=><option key={size}>{size}</option>)}</select></label>
   </div>
   <div className="word-ribbon-group">
    <button type="button" className="secondary tab-tool" onMouseDown={e=>e.preventDefault()} onClick={()=>{editor.commands.focus();editor.view.dispatch(editor.state.tr.insertText('\t'))}}>Tab ↹</button>
    <button type="button" className="secondary tab-tool" onMouseDown={e=>e.preventDefault()} onClick={()=>reconcileColon(editor)}>Ratakan :</button>
   </div>
  </div>
 </div>
}

type SignatureDirection='left'|'right'
function isSignaturePlaceholder(text:string){return text===SIGNATURE_NAME_PLACEHOLDER||text===SIGNATURE_POSITION_PLACEHOLDER}
function signatureRowPosition(editor:Editor,row:number,offset:number){
 let target:number|undefined, placeholder:{from:number;to:number}|undefined
 editor.state.doc.forEach((node,pos,index)=>{
  if(index===row){
   target=pos+1+Math.min(offset,node.content.size)
   if(isSignaturePlaceholder(node.textContent))placeholder={from:pos+1,to:pos+1+node.content.size}
  }
 })
 if(target===undefined)return false
 editor.commands.setTextSelection(placeholder||target);editor.commands.focus();return true
}
function selectSignaturePlaceholder(editor:Pick<Editor,'state'|'view'>){
 const {state,view}=editor,selection=state.selection
 if(!selection.empty||!isSignaturePlaceholder(selection.$from.parent.textContent))return
 view.dispatch(state.tr.setSelection(TextSelection.create(state.doc,selection.$from.start(),selection.$from.end())))
}
const SignatureNavigation=Extension.create<{navigate:(direction:SignatureDirection,row:number)=>boolean}>({
 name:'signatureKeyboardNavigation',
 addOptions(){return {navigate:()=>false}},
 addKeyboardShortcuts(){
  const move=(direction:SignatureDirection)=>{
   const selection=this.editor.state.selection
   if(!selection.empty)return false
   const from=selection.$from,row=from.index(0)
   if(direction==='left'&&from.parentOffset===0)return this.options.navigate('left',row)
   if(direction==='right'&&from.parentOffset===from.parent.content.size)return this.options.navigate('right',row)
   return false
  }
  const vertical=(step:number)=>{
   const selection=this.editor.state.selection
   if(!selection.empty)return false
   const from=selection.$from
   return signatureRowPosition(this.editor,from.index(0)+step,from.parentOffset)
  }
  const lineEdge=(end:boolean,extend=false)=>{
   const {state,view}=this.editor
   const selection=state.selection
   const target=end?selection.$head.end():selection.$head.start()
   view.dispatch(state.tr.setSelection(TextSelection.create(state.doc,extend?selection.anchor:target,target)))
   return true
  }
  return {Home:()=>lineEdge(false),End:()=>lineEdge(true),'Shift-Home':()=>lineEdge(false,true),'Shift-End':()=>lineEdge(true,true),ArrowLeft:()=>move('left'),ArrowRight:()=>move('right'),ArrowUp:()=>vertical(-1),ArrowDown:()=>vertical(1),Enter:()=>{
   const row=this.editor.state.selection.$from.index(0)
   if(row===0)return signatureRowPosition(this.editor,1,0)
   return this.options.navigate('right',0)||true
  }}
 }
})
function SignatureTextEditor({draft,index,label,onRegister,onActivate,onNavigate,onChange}:{draft:LetterDraft;index:number;label:string;onRegister:(index:number,editor:Editor|null)=>void;onActivate:(index:number)=>void;onNavigate:(index:number,direction:SignatureDirection,row:number)=>boolean;onChange:(index:number,paragraphs:RichParagraph[])=>void}){
 const initial=signatureParagraphs(draft,index)
 const latest=useRef({draft,onRegister,onActivate,onNavigate,onChange})
 latest.current={draft,onRegister,onActivate,onNavigate,onChange}
 const last=useRef(JSON.stringify(initial))
 const editor=useEditor({
  extensions:[StarterKit.configure({heading:false,blockquote:false,codeBlock:false,code:false,bulletList:false,orderedList:false,listItem:false,horizontalRule:false,link:false,hardBreak:false}),TextStyle,FontFamily,FontSize,TextAlign.configure({types:['paragraph']}),ParagraphFormatting,SignatureNavigation.configure({navigate:(direction,row)=>latest.current.onNavigate(index,direction,row)})],
  content:toJson(initial),
  editorProps:{attributes:{class:'word-signature-editor',role:'textbox','aria-label':'Tanda tangan '+label,'aria-multiline':'true',spellcheck:'false'},handleDOMEvents:{mouseup:view=>{requestAnimationFrame(()=>{if(!view.isDestroyed)selectSignaturePlaceholder({state:view.state,view})});return false}}},
  onCreate:({editor:instance})=>latest.current.onRegister(index,instance),
  onDestroy:()=>latest.current.onRegister(index,null),
  onFocus:()=>latest.current.onActivate(index),
  onUpdate:({editor:instance})=>{
   const values=readEditor(instance,latest.current.draft)
   const defaults=signatureParagraphs(latest.current.draft,index)
   const first=values[0]||{...defaults[0],runs:[]}
   const second=values[1]||{...defaults[1],runs:[]}
   const extra=values.slice(2).flatMap(paragraph=>[{text:' '},...paragraph.runs])
   const result=[first,{...second,runs:[...second.runs,...extra]}]
   last.current=JSON.stringify(result)
   latest.current.onChange(index,result)
  }
 })
 useEffect(()=>{
  if(!editor)return
  const value=JSON.stringify(initial)
  if(last.current!==value){editor.commands.setContent(toJson(initial),{emitUpdate:false});last.current=value}
 },[editor,initial])
 return <EditorContent editor={editor}/>
}

export function RichLetterEditor({draft,number,onChange}:{draft:LetterDraft;number:string;onChange:(draft:LetterDraft)=>void}){
 const base=resolveFormatting(draft.formatting)
 const latest=useRef({draft,onChange})
 latest.current={draft,onChange}
 const signatureEditors=useRef<Record<number,Editor>>({})
 const [activeSignature,setActiveSignature]=useState<number|null>(null)
 const body=draft.richBody||richBodyFromPlain(draft.body,base,draft.alignment)
 const last=useRef(JSON.stringify(body))
 const editor=useEditor({
  extensions:[StarterKit.configure({heading:false,blockquote:false,codeBlock:false,code:false,bulletList:false,orderedList:false,listItem:false,horizontalRule:false,link:false,hardBreak:false}),TextStyle,FontFamily,FontSize,TextAlign.configure({types:['paragraph']}),ParagraphFormatting,TabKey],
  content:toJson(body),
  editorProps:{attributes:{class:'word-body-editor',role:'textbox','aria-label':'Isi surat pada kertas A4','aria-multiline':'true',spellcheck:'false'}},
  onFocus:()=>setActiveSignature(null),
  onUpdate:({editor:instance})=>{
   const richBody=readEditor(instance,latest.current.draft)
   last.current=JSON.stringify(richBody)
   latest.current.onChange({...latest.current.draft,richBody,body:plainBodyFromRich(richBody)})
  }
 })
 useEffect(()=>{
  if(!editor)return
  const value=JSON.stringify(body)
  if(last.current!==value){editor.commands.setContent(toJson(body),{emitUpdate:false});last.current=value}
 },[editor,body])
 const scrollRef=useRef<HTMLDivElement>(null)
 const [fit,setFit]=useState(1),[zoom,setZoom]=useState('fit')
 useEffect(()=>{
  const el=scrollRef.current
  if(!el)return
  const measure=()=>setFit(Math.min(1,Math.max(.35,(el.clientWidth-24)/(210*96/25.4))))
  const observer=new ResizeObserver(measure);observer.observe(el);measure()
  return()=>observer.disconnect()
 },[])
 const scale=zoom==='fit'?fit:Number(zoom)/100
 const fields=draft.fields
 const template=getLetterTemplate(draft.templateId)
 const update=(key:'subject'|'recipient'|'signer'|'position',value:string)=>onChange({...draft,fields:{...fields,[key]:value}})
 const table=letterTable(draft)
 const columns=signatureColumns(draft)
 const registerSignature=(index:number,instance:Editor|null)=>{if(instance)signatureEditors.current[index]=instance;else delete signatureEditors.current[index]}
 const navigateSignature=(index:number,direction:SignatureDirection,row:number)=>{const target=signatureEditors.current[index+(direction==='left'?-1:1)];return target?signatureRowPosition(target,row,direction==='left'?Number.MAX_SAFE_INTEGER:0):false}
 const changeSignature=(index:number,rich:RichParagraph[])=>{
  const name=signatureValue(signatureParagraphText(rich[0]),SIGNATURE_NAME_PLACEHOLDER),position=signatureValue(signatureParagraphText(rich[1]),SIGNATURE_POSITION_PLACEHOLDER)
  const current=latest.current.draft
  const fields=index===0?{...current.fields,signer:name,position}:{...current.fields,extras:{...current.fields.extras,['signer'+(index+1)]:name,['position'+(index+1)]:position}}
  latest.current.onChange({...current,fields,signatureRich:{...current.signatureRich,[index]:rich}})
 }
 const activeEditor=(activeSignature===null?editor:signatureEditors.current[activeSignature])||editor
 const updateExtra=(key:string,value:string)=>onChange({...draft,fields:{...fields,extras:{...fields.extras,[key]:value}}})
 const updateTableCell=(rowIndex:number,colIndex:number,value:string)=>{
  if(!table)return
  const key=template.presentation==='assignment'?'taskPeople':'memoTable'
  const rows=table.rows.map(row=>row.slice(1).map(cell=>cell.startsWith('[')?'':cell))
  rows[rowIndex][colIndex-1]=value
  updateExtra(key,rows.map(row=>row.join(' | ')).join('\n'))
 }
 const addTableRow=()=>{
  if(!table)return
  const key=template.presentation==='assignment'?'taskPeople':'memoTable'
  const rows=table.rows.map(row=>row.slice(1).map(cell=>cell.startsWith('[')?'':cell))
  rows.push(Array(table.headers.length-1).fill(''))
  updateExtra(key,rows.map(row=>row.join(' | ')).join('\n'))
 }
 const renderParagraph=(p:ReturnType<typeof letterHeader>[number],i:number)=><p key={i} className="word-template-paragraph" style={{textAlign:p.alignment,fontWeight:p.bold?'bold':'normal',marginBottom:p.gapAfter+'pt',tabSize:p.format?.tabStopCm? p.format.tabStopCm+'cm':undefined,marginLeft:p.format?.indentLeftCm? p.format.indentLeftCm+'cm':undefined}}>{p.runs?p.runs.map((run,index)=><span key={index} style={{fontWeight:run.bold?'bold':undefined,fontStyle:run.italic?'italic':undefined,textDecoration:run.underline?'underline':undefined}}>{run.text.replaceAll('\t:\t','\t: ')}</span>):p.text.replaceAll('\t:\t','\t: ')}</p>
 return <div className="word-editor-wrap">
  {activeEditor&&<Toolbar editor={activeEditor} draft={draft} zoom={zoom} onZoomChange={setZoom}/>}
  <div className="word-editor-navigation"><span>Blok teks untuk mengubah font dan ukuran. Tab dan indentasi berlaku pada paragraf aktif.</span></div>
  <div className="word-paper-scroll" ref={scrollRef}>
   <article className="word-paper" aria-label="Kertas A4 yang dapat diedit" style={{zoom:scale,fontFamily:base.font,fontSize:base.fontSize+'pt',lineHeight:base.lineSpacing}}>
    <div className="word-paper-top"/><div className="word-paper-bottom"/>
    <div className="word-paper-draft">DRAF</div>
    <div className="word-paper-content">
     {template.presentation&&template.presentation!=='standard'?letterHeader(draft,number).map(renderParagraph):<>
      {letterHeader(draft,number).slice(0,1).map(renderParagraph)}
      <div className="word-meta"><span>Nomor</span><span>: {number||'[Belum diterbitkan]'}</span><span>Perihal</span><label className="word-inline-label">:<input aria-label="Perihal pada kertas" value={fields.subject} onChange={e=>update('subject',e.target.value)}/></label></div>
      <p>Kepada Yth.</p><input className="word-inline-input recipient-on-paper" aria-label="Penerima pada kertas" placeholder="[Penerima]" value={fields.recipient} onChange={e=>update('recipient',e.target.value)}/><p>di tempat</p>
     </>}
     <EditorContent editor={editor}/>
     {table&&<><table className="word-template-table" aria-label={template.presentation==='assignment'?'Daftar petugas':'Tabel perbandingan'}><colgroup>{table.widths.map((width,i)=><col key={i} style={{width:width*100+'%'}}/>)}</colgroup><thead><tr>{table.headers.map(header=><th key={header}>{header}</th>)}</tr></thead><tbody>{table.rows.map((row,rowIndex)=><tr key={rowIndex}>{row.map((cell,index)=><td key={index}>{index===0?cell:<textarea rows={1} aria-label={table.headers[index]+' baris '+(rowIndex+1)} value={cell.startsWith('[')?'':cell} placeholder={cell.startsWith('[')?cell:''} onChange={e=>updateTableCell(rowIndex,index,e.target.value)}/>}</td>)}</tr>)}</tbody></table><button className="word-table-add" onClick={addTableRow}>+ Tambah baris</button></>}
     {letterClosing(draft).map(renderParagraph)}
     <div className="word-paper-signature word-signature-columns" style={{gridTemplateColumns:'repeat('+columns.length+',minmax(0,1fr))',textAlign:columns.length>1||template.presentation==='assignment'?'center':base.signatureAlignment}}>
      {columns.map((column,index)=><div key={index}><p><strong>{column.label}</strong></p>{column.image&&base.signatureImage?<img alt="Tanda tangan" src={base.signatureImage.dataUrl} style={{height:base.signatureHeightCm+'cm',maxWidth:'100%',objectFit:'contain'}}/>:<div style={{height:base.signatureHeightCm+'cm'}}/>}
       <SignatureTextEditor draft={draft} index={index} label={column.label} onRegister={registerSignature} onActivate={setActiveSignature} onNavigate={navigateSignature} onChange={changeSignature}/>
      </div>)}
     </div>
     {letterAfterSignature(draft).map(renderParagraph)}
    </div>
   </article>
  </div>
 </div>
}



