// Render on the visitor's device. Exporting a file never sends artwork to a third party.
import { orderedMenu, menuSections } from './menu-order.js'
const images = new Map()
function image(path) {
  if (!images.has(path)) {
    const img = new Image()
    img.src = '/static/' + path
    images.set(path, img.decode().then(()=>img).catch(e=>{ images.delete(path); throw e }))
  }
  return images.get(path)
}

const families = {
  Regular:'SourceHanSerifTW-Regular',
}
let ready
function loadFonts() {
  ready ??= Promise.all([
    document.fonts.load('700 64px Studio'),
    ...Object.entries(families).map(async ([name,file])=>{
      const face = await new FontFace(name,`url(/static/fonts/${file}.woff2)`).load()
      document.fonts.add(face)
    }),
  ]).catch(e=>{ ready = null; throw e })
  return ready
}
function canvas(w,h) {
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  return sheet.getContext('2d',{alpha:false})
}
function line(c,value,x,y,width,size,color='#262422',family='Regular',spacing=0,left=false,shadow=false) {
  if (!value) return 0
  const font = n=> `${family === 'Studio' ? '700' : '400'} ${n}px ${family}`
  c.save()
  c.font = font(size)
  if ('letterSpacing' in c) c.letterSpacing = spacing+'px'
  let m = c.measureText(value)
  if (m.width > width) {
    if ('letterSpacing' in c) c.letterSpacing = '0px'
    c.font = font(Math.min(size, size*width / c.measureText(value).width))
    m = c.measureText(value)
  }
  const xx = left ? x : x - m.width/2
  const yy = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent)/2
  if (shadow) {
    c.fillStyle = '#575451'
    c.fillText(value,xx+.5,yy+1,width)
  }
  c.fillStyle=color
  c.fillText(value,xx,yy,width)
  c.restore()
  return m.width
}

function label(item, maps, base, rotate) {
  const c = rotate ? canvas(1194,778) : canvas(778,1194)
  if (rotate) { c.translate(0,778); c.rotate(-Math.PI/2) }
  const b = item.bean
  const handwritten = !item.date
  // Keep the divider but replace the faint date caption in the template.
  c.fillStyle='#fff'
  c.fillRect(0,0,778,1194)
  c.drawImage(base,0,0,778,960,0,handwritten ? -34 : 0,778,960)
  const [englishY,processY,roastY,flavorY,mapY,mapHeight] = handwritten
    ? [327,b.english ? 395 : 360,503,574,704,182]
    : [337,b.english ? 422 : 388,550,632,816,268]
  const text = (value,y,width,size,ink='#333333',spacing=0) =>
    line(c,value,389,y,width,size,ink,'Studio',spacing)
  text(b.origin,88,675,64,'#333333',6)
  if (b.name.length>9) {
    let cut = b.name.indexOf(' ',3)
    if (cut<0 || cut>b.name.length-3) cut=Math.floor(b.name.length/2)
    text(b.name.slice(0,cut).trim(),177,690,72,'#222222')
    text(b.name.slice(cut).trim(),259,690,72,'#222222')
  } else text(b.name,220,690,114,'#222222')
  text(b.english,englishY,690,44,'#484848')
  text(b.process,processY,688,60,'#333333',4)
  text(b.roast,roastY,690,56,'#333333',4)
  text(b.flavor,flavorY,710,49)
  const map = maps[b.origin]
  const scale = Math.min(590/map.width,mapHeight/map.height)
  c.save()
  c.translate(389 - scale*map.width/2,mapY - scale*map.height/2)
  c.scale(scale,scale)
  c.fillStyle='#333333'
  c.fill(new Path2D(map.path))
  c.restore()
  // Align the visible ink to the center, leaving 325 px (10 mm) below
  // the last black pixel when the date is handwritten.
  const heading = '烘焙日期:'
  c.font = '700 58px Studio'
  const bounds = c.measureText(heading)
  const x = 389 - (bounds.actualBoundingBoxRight - bounds.actualBoundingBoxLeft)/2
  const y = (handwritten ? 868 : 1029) - bounds.actualBoundingBoxDescent
  c.fillStyle = c.strokeStyle = '#000'
  c.lineWidth = 2
  c.lineJoin = 'round'
  c.strokeText(heading,x,y)
  c.fillText(heading,x,y)
  text(item.date,1095,690,56,'#000',3)
  return c.canvas
}

function menu(data,config,base,small) {
  const c = small ? canvas(720,1280) : canvas(1920,3414)
  c.scale(c.canvas.width/960,c.canvas.height/1707)
  c.drawImage(base,0,0,960,1707)
  const [y,m] = data.month.split('-').map(Number)
  line(c,m+'月',150,142,170,50,'#383633','Studio',3)
  const month = new Date(y,m-1).toLocaleString('en-US',{month:'long'})
  const monthWidth = line(c,month,72,190,180,20,'#302b28','Studio',2,true)
  line(c,String(y),82+monthWidth,192,65,16,'#302b28','Studio',1,true)
  const groups = menuSections(orderedMenu(data,config),config)
  const row = Math.min(152,(1270-72*groups.length-24*(groups.length-1))/data.items.length)
  let top = 270
  for (const [region,items] of groups) {
    if (region) {
      c.beginPath()
      c.moveTo(55,top+24); c.lineTo(55,top+47); c.lineTo(75,top+35.5); c.closePath()
      c.strokeStyle='#eeebe6'
      c.stroke()
      line(c,region,93,top+34,550,41,'#403b38','Studio',4,true)
      top += 72
    } else top += 48
    for (const b of items) {
      const mid = top+row*.43
      if (b.new) {
        c.fillStyle='#59453a'
        c.fillRect(70,mid-42,56,35)
        line(c,'New',98,mid-25,50,16,'white','Regular',1.5)
      }
      const title=[b.origin,b.name,b.process].filter(Boolean).join('  ')
      line(c,title,b.new?382:355,mid-24,b.new?484:548,29,'#fff','Studio',2,false,true)
      line(c,[b.roast,b.flavor].filter(Boolean).join('  /  '),365,mid+24,533,22,'#211e1d','Regular',1.5)
      c.fillStyle='#e1dada'
      c.fillRect(644,mid-34.5,10,69)
      for (const [key,unit,dy] of [['price','半磅豆包',-22],['drip','十入濾掛',22]]) {
        if (b[key]!=null) line(c,`NT.${b[key]} / ${unit}`,677,mid+dy,215,22,'#1e1b1a','Regular',1,true)
      }
      top += row
    }
    top += 24
  }
  return c.canvas
}

let pdfReady
async function sheets(job,config,maps,base) {
  pdfReady ??= new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.onload=resolve
    script.onerror=()=>{pdfReady=null;reject(new Error('pdf'))}
    script.src='/static/js/jspdf.umd.min.js'
    document.head.append(script)
  })
  await pdfReady
  const {cols,rows,width,height} = config.dimensions
  const {left,top,gapX,gapY} = job.stock
  const doc = new window.jspdf.jsPDF({unit:'mm',format:[210,297],compress:true})
  doc.__private__.setPdfVersion('1.6')
  doc.viewerPreferences({PrintScaling:'None'})
  const capacity = rows*cols
  const position = slot => [
    left + (slot%cols)*(width+gapX),
    top + Math.floor((slot%capacity)/cols)*(height+gapY),
  ]
  if (job.calibration) {
    doc.setProperties({title:'L2437 | A4 | 100%'})
    doc.setLineWidth(0.15).setDrawColor(115)
    for (let i=0;i<capacity;i++) {
      const [x,y] = position(i)
      doc.rect(x,y,width,height)
      const cx=x+width/2, cy=y+height/2
      doc.line(cx-2,cy,cx+2,cy)
      doc.line(cx,cy-2,cx,cy+2)
    }
    doc.setFont('helvetica','bold').setFontSize(8)
    const [x,y] = position(Math.floor(cols/2))
    doc.text('TOP  /  L2437',x+width/2,y+6,{align:'center'})
    doc.text('A4   100%',x+width/2,y+height-4,{align:'center'})
    // Keep the reference line 100 mm long even for a custom grid.
    const rulerY=position(Math.floor(capacity/2))[1]+height-7
    doc.setLineWidth(0.3).setDrawColor(0)
    doc.line(55,rulerY,155,rulerY)
    for (const end of [55,155]) doc.line(end,rulerY-1.5,end,rulerY+1.5)
    doc.text('100 mm',105,rulerY+4,{align:'center'})
    return doc.output('blob')
  }
  let slot=0
  for (const [i,item] of job.items.entries()) {
    const img = label(item,maps,base,true)
    const bytes = img.toDataURL('image/png')
    img.width=img.height=0
    for (let j=0;j<item.qty;j++,slot++) {
      if (slot && slot%capacity===0) doc.addPage()
      const [x,y] = position(slot)
      doc.addImage(bytes,'PNG',x,y,width,height,'bean'+i,'FAST')
    }
  }
  return doc.output('blob')
}

// Canvas defaults to screen DPI. Set PNG pHYs so the sticker retains its physical size.
async function dimensions(blob, rotated) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunk = new Uint8Array(21)
  const view = new DataView(chunk.buffer)
  view.setUint32(0,9)
  chunk.set([112,72,89,115],4)
  const w=Math.round(778000/23.8),h=Math.round(1194000/36.8)
  view.setUint32(8,rotated?h:w)
  view.setUint32(12,rotated?w:h)
  chunk[16]=1
  let crc=0xffffffff
  for (const byte of chunk.subarray(4,17)) {
    crc ^= byte
    for (let j=0;j<8;j++) crc = (crc>>>1) ^ ((crc&1)?0xedb88320:0)
  }
  view.setUint32(17,crc^0xffffffff)
  const parts=[bytes.subarray(0,33),chunk]
  const png = new DataView(bytes.buffer)
  for (let i=33;i<bytes.length;) {
    const end=i+png.getUint32(i)+12
    if (png.getUint32(i+4)!==0x70485973) parts.push(bytes.subarray(i,end))
    i=end
  }
  return new Blob(parts,{type:'image/png'})
}

export async function render(path,data,config,maps,signal) {
  if (path==='sheet.pdf' && data.calibration) return sheets(data,config)
  const poster=path.startsWith('menu.')
  const small=path.includes('preview=1')
  const rotate=path.includes('rotate=1')
  const [base]=await Promise.all([image(poster?'images/menu.png':'template.png'),loadFonts()])
  signal?.throwIfAborted()
  if (path==='sheet.pdf') return sheets(data,config,maps,base)
  const output=poster ? menu(data,config,base,small) : label(data,maps,base,rotate)
  const png = await new Promise((resolve,reject)=>output.toBlob(b=>b ? resolve(b):reject(new Error('PNG')),'image/png'))
  output.width=output.height=0
  return poster || small ? png : dimensions(png,rotate)
}
