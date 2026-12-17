/* Offline, single-line scoreboard reader. No model, camera or network API. */
(() => {
  'use strict'
  function canvas(w,h) {
    const el=document.createElement('canvas')
    el.width=w;el.height=h
    return el.getContext('2d',{willReadFrequently:true})
  }
  function sample() {
    const ctx=canvas(1180,116)
    ctx.fillStyle='#142131';ctx.fillRect(0,0,1180,116)
    ctx.fillStyle='#fff';ctx.font='bold 42px "Courier New",monospace'
    ctx.textAlign='center'
    ctx.fillText('2026-12-15  16:58  A  T-031  50m  7.92s',590,73)
    return new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
  }
  // Use the two ends of the luminance distribution to suppress JPEG noise.
  function bitmap(ctx) {
    const {width:w,height:h}=ctx.canvas
    const pixels=ctx.getImageData(0,0,w,h).data
    const data=new Uint8Array(w*h)
    const hist=new Uint32Array(256)
    for(let i=0;i<data.length;i++){
      const j=i*4
      const lum=(pixels[j]*.299+pixels[j+1]*.587+pixels[j+2]*.114)
      data[i]=Math.round(255+(lum-255)*(pixels[j+3]/255))
      hist[data[i]]++
    }
    const cut=Math.max(1,Math.floor(data.length*.004))
    let lo=0,hi=255
    for(let n=0;lo<255&&(n+=hist[lo])<cut;lo++){}
    for(let n=0;hi>0&&(n+=hist[hi])<cut;hi--){}
    if(hi-lo<52) return null
    const threshold=(hi+lo)/2
    let dark=0
    for(const v of data) if(v<threshold)dark++
    const blackText=dark<data.length/2
    for(let i=0;i<data.length;i++)data[i]=(data[i]<threshold)===blackText?1:0
    return {data,w,h}
  }
  function runs(length,isInk) {
    const out=[]
    let start=-1
    for(let i=0;i<=length;i++){
      if(i<length&&isInk(i)){if(start<0)start=i}
      else if(start>=0) {out.push([start,i]);start=-1}
    }
    return out
  }
  function segment({data,w,h},top=0,bottom=h) {
    const cols=runs(w,x=>{
      for(let y=top;y<bottom;y++) if(data[y*w+x])return true
      return false
    })
    return cols.map(([left,right])=>{
      const rows=runs(bottom-top,index=>{
        for(let x=left;x<right;x++) if(data[(index+top)*w+x])return true
        return false
      })
      const y=rows[0][0]+top
      return {left,y,width:right-left,height:rows.at(-1)[1]+top-y,parts:rows.length}
    })
  }
  function normalize({data,w},box){
    const a=new Uint8Array(18*24)
    for(let y=0;y<24;y++) for(let x=0;x<18;x++) {
      const i=box.left+Math.floor((x+.5)*box.width/18)
      const j=box.y+Math.floor((y+.5)*box.height/24)
      a[y*18+x]=data[j*w+i]
    }
    return {a,aspect:box.width/box.height}
  }
  let templates
  function buildTemplates() {
    const ctx=canvas(80,80),out=[]
    for(const family of ['Arial','"Courier New"','"Helvetica Neue"','monospace','system-ui'])
      for(const weight of ['normal','bold'])
        for(const char of [...'0123456789ABCTms','T-']){
          ctx.fillStyle='#fff'
          ctx.fillRect(0,0,80,80)
          ctx.font=weight+' 42px '+family
          ctx.fillStyle='#000'
          ctx.fillText(char,12,54)
          const map=bitmap(ctx)
          if(!map)continue
          const parts=segment(map)
          if(parts.length===1)out.push({char,...normalize(map,parts[0])})
        }
    return out
  }
  function classify(map,box,baseHeight,baseline){
    if(box.height<baseHeight*.34) return (box.y+box.height>baseline-baseHeight*.18)?'.':'-'
    if(box.parts===2&&box.width<baseHeight*.32)return ':'
    const {a,aspect}=normalize(map,box)
    let best=.235,char='?'
    for(const t of templates){
      let diff=0
      for(let i=0;i<a.length;i++)diff+=Math.abs(a[i]-t.a[i])
      const cost=diff/a.length+.16*Math.abs(aspect-t.aspect)
      if(cost<best){best=cost;char=t.char}
    }
    return char
  }
  function read(image){
    // Work from source pixels even when CSS fits the preview to a small display.
    const width=image.naturalWidth||image.width, height=image.naturalHeight||image.height
    const scale=Math.min(1,2000/width,1100/height)
    const ctx=canvas(Math.round(width*scale),Math.round(height*scale))
    if(!ctx.canvas.width||!ctx.canvas.height)return ''
    ctx.drawImage(image,0,0,ctx.canvas.width,ctx.canvas.height)
    const map=bitmap(ctx)
    if(!map)return ''
    const parts=segment(map)
    if (parts.length<26||parts.length>40)return ''
    const baseHeight=parts.map(p=>p.height).sort((a,b)=>a-b)[Math.floor(parts.length/2)]
    const baseline=Math.max(...parts.map(p=>p.height+p.y))
    if (baseHeight<12 || baseline-Math.min(...parts.map(p=>p.y))>baseHeight*1.45) return ''
    templates??=buildTemplates()
    const raw=parts.map(box=>classify(map,box,baseHeight,baseline)).join('')
    const m=raw.match(/^(\d{4}-\d\d-\d\d)(\d\d:\d\d)([ABC])(T-\d{3})(\d{2,3}m)(\d{1,3}(?:\.\d{1,2})?s)$/)
    return m?m.slice(1).join(' '):''
  }
  window.Optical={sample,read}
})()
