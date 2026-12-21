import {PDFDocument,PDFName,degrees,StandardFonts} from '../../vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js'
import {renderPage} from '../pdf/reader.js'

export async function sheet(doc,number,signal) {
  const page=await doc.getPage(number)
  const view=page.getViewport({scale:1})
  const widgets=(await page.getAnnotations()).filter(a=>a.subtype==='Widget' && !a.hidden && !a.noView)
  const canvas=await renderPage(doc,{number,turns:0},signal,1800,false,3,2)
  signal.throwIfAborted()
  return {view,widgets,canvas}
}

export function position(el,{x,y,w,h}) {
  Object.assign(el.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
}

export function showFields(surface,{widgets,view},values,update) {
  const form=document.createDocumentFragment()
  for(const a of widgets) {
    if(!a.fieldName || a.pushButton || a.password || !['Tx','Btn','Ch'].includes(a.fieldType)) continue
    const name=a.fieldName,choice=a.fieldType==='Ch',box=a.checkBox||a.radioButton
    const el=document.createElement(choice?'select':a.multiLine?'textarea':'input')
    el.setAttribute('aria-label',name+(a.radioButton?' · '+a.buttonValue:''))
    el.title=a.alternativeText||name
    el.autocomplete='off'
    el.disabled=a.readOnly
    const matrix=new DOMMatrix(view.transform)
    const {x,y}=matrix.transformPoint({x:a.rect[0],y:a.rect[1]})
    const {x:r,y:b}=matrix.transformPoint({x:a.rect[2],y:a.rect[3]})
    const w=Math.abs(r-x),h=Math.abs(y-b)
    position(el,{x:Math.min(x,r)/view.width,y:Math.min(y,b)/view.height,w:w/view.width,h:h/view.height})
    el.style.fontSize=Math.min(h*.67,Math.max(10,a.defaultAppearanceData?.fontSize||14))/view.width*100+'cqw'
    const value=values.get(name)?.value ?? a.fieldValue
    if(box) {
      el.type=a.checkBox?'checkbox':'radio'
      if(a.radioButton) el.name='fill-'+name
      el.checked=a.checkBox?!!value && value!=='Off':value===a.buttonValue
    } else if(choice) {
      const selected=[value].flat()
      el.multiple=!!a.multiSelect
      if(!el.multiple) el.add(new Option('',''))
      for(const option of a.options||[]) {
        const {displayValue,exportValue}=option
        el.add(new Option(displayValue,exportValue,false,selected.includes(exportValue)))
      }
    } else {
      if(a.maxLen>0) el.maxLength=a.maxLen
      el.value=value||''
    }
    el.oninput=()=>{
      const next=a.checkBox?el.checked:a.radioButton?a.buttonValue:
        choice?[...el.selectedOptions].map(o=>o.value).filter(Boolean):el.value
      update(name,{kind:a.checkBox?'check':a.radioButton?'radio':choice?'choice':'text',value:next},el)
    }
    form.append(el)
  }
  surface.replaceChildren(form)
}

function rasterText(mark) {
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  const font='100px Arial'
  ctx.font=font
  canvas.width=Math.min(8000,Math.ceil(ctx.measureText(mark.text).width+50))
  canvas.height=140
  ctx.font=font
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(mark.text,canvas.width/2,70,canvas.width-10)
  return canvas.toDataURL()
}

async function addMarks(pdf,form,marks,doc,signal) {
  const images=new Map()
  const font=await pdf.embedFont(StandardFonts.Helvetica)
  let id=0
  for(const mark of marks) {
    const view=(await doc.getPage(mark.page)).getViewport({scale:1})
    signal.throwIfAborted()
    const page=pdf.getPage(mark.page-1)
    // The editor works in display coordinates. PDF content starts at the lower left.
    const {x,y}=new DOMMatrix(view.transform).inverse().transformPoint({x:mark.x*view.width,y:(mark.y+mark.h)*view.height})
    const width=mark.w*view.width/view.scale,height=mark.h*view.height/view.scale
    const box={x,y,width,height,rotate:degrees(view.rotation)}
    if(mark.image || mark.symbol || /[^\x20-\x7e]/.test(mark.text)) {
      const data=mark.image||rasterText(mark)
      if(!images.has(data)) images.set(data,await pdf.embedPng(data))
      page.drawImage(images.get(data),box)
    } else if(mark.text) {
      let name
      do {name='Added text '+(++id)} while(form.getFieldMaybe(name))
      const field=form.createTextField(name)
      field.setText(mark.text)
      field.addToPage(page,{...box,font,backgroundColor:undefined,borderColor:undefined,borderWidth:0})
      field.setFontSize(Math.max(.5,Math.min(height*.7,(width-2)/font.widthOfTextAtSize(mark.text,1))))
      field.updateAppearances(font)
    }
  }
}

export async function writeForm(file,values,marks,doc,flat,signal) {
  const pdf=await PDFDocument.load(await file.arrayBuffer())
  const form=pdf.getForm()
  for(const [name,{kind,value}] of values) {
    const field=form.getField(name)
    if(field.isReadOnly()) continue
    if(kind==='text') field.setText(value)
    if(kind==='check') value?field.check():field.uncheck()
    if(kind==='radio') field.select(value)
    if(kind==='choice') value.length?field.select(value):field.clear()
  }
  if(marks.length) await addMarks(pdf,form,marks,doc,signal)
  try {form.updateFieldAppearances()} catch(e) {
    if(e.message.includes('WinAnsi')) throw Error('A form field contains unsupported characters. Place that text using Add text instead.')
    throw e
  }
  if(flat) {
    form.flatten({updateFieldAppearances:false})
    // pdf-lib can leave references to removed widgets. Retain links and annotations.
    for(const page of pdf.getPages()) {
      const list=page.node.Annots()
      for(let i=(list?.size()||0)-1;i>=0;i--) {
        const item=pdf.context.lookup(list.get(i))
        if(!item) list.remove(i)
        else if(item.get(PDFName.of('Subtype'))===PDFName.of('Widget'))
          throw Error('Some fields could not be flattened. Choose editable fields instead.')
      }
    }
    pdf.catalog.delete(PDFName.of('AcroForm'))
  }
  return new Blob([await pdf.save()],{type:'application/pdf'})
}
