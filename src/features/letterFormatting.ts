export const letterFonts = ['Arial','Times New Roman','Courier New'] as const
export type LetterFont = typeof letterFonts[number]
export type LetterAlignment = 'left'|'center'|'right'|'justify'
export type SignatureImage = {dataUrl:string;width:number;height:number}
export type LetterFormatting = {
 font:LetterFont
 fontSize:number
 lineSpacing:number
 paragraphSpacing:number
 tabStopCm:number
 signatureAlignment:Exclude<LetterAlignment,'justify'>
 signatureHeightCm:number
 signatureImage?:SignatureImage
}

export const defaultLetterFormatting:LetterFormatting = {
 font:'Arial',fontSize:11,lineSpacing:1.15,paragraphSpacing:6,tabStopCm:3.5,
 signatureAlignment:'right',signatureHeightCm:2
}

export function resolveFormatting(formatting?:Partial<LetterFormatting>):LetterFormatting {
 return {...defaultLetterFormatting,...formatting}
}

/** Turn label/value lines into editable Word-style tab stops. */
export function alignColonRows(body:string) {
 return body.split('\n').map(line=>{
  const match=line.match(/^([^\t:\n]{1,36}?)[ \t]*:[ \t]*(.*)$/)
  if(!match||line.trim().startsWith('**')||!match[2].trim()||/[.!?;]/.test(match[1]))return line
  return match[1].trim()+'\t: '+match[2]
 }).join('\n')
}

export type TextPart = {text:string;bold?:boolean;italic?:boolean}
export function parseText(text:string,bold=false):TextPart[] {
 // Existing editor markup supports bold and italic directly.
 return text.split(/(\*\*[^*]+\*\*|_[^_]+_)/g).filter(Boolean).map(part=>{
  if(part.startsWith('**')&&part.endsWith('**'))return {text:part.slice(2,-2),bold:true}
  if(part.startsWith('_')&&part.endsWith('_'))return {text:part.slice(1,-1),bold,italic:true}
  return {text:part,bold}
 })
}

export type RichTextRun = TextPart & {font?:LetterFont;fontSize?:number;underline?:boolean;strike?:boolean}
export type ParagraphFormat = {
 alignment:LetterAlignment
 lineSpacing:number
 paragraphSpacing:number
 indentLeftCm:number
 indentRightCm:number
 firstLineCm:number
 tabStopCm:number
}
export type RichParagraph = {runs:RichTextRun[];format:ParagraphFormat}

export function defaultParagraphFormat(f:LetterFormatting,alignment:LetterAlignment='left'):ParagraphFormat {
 return {alignment,lineSpacing:f.lineSpacing,paragraphSpacing:0,indentLeftCm:0,indentRightCm:0,firstLineCm:0,tabStopCm:f.tabStopCm}
}

export function richBodyFromPlain(body:string,f:LetterFormatting,alignment:LetterAlignment='left'):RichParagraph[] {
 return body.split('\n').map(line=>({runs:parseText(line).map(run=>({...run,font:f.font,fontSize:f.fontSize})),format:defaultParagraphFormat(f,alignment)}))
}

export function plainBodyFromRich(paragraphs:RichParagraph[]) {
 return paragraphs.map(paragraph=>paragraph.runs.map(run=>run.text).join('')).join('\n')
}

