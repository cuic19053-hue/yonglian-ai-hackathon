/* Small offline tabular XLSX reader/writer for the prototype. No remote assets. */
(() => {
  'use strict'
  const F=globalThis.YLFinance
  const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const encode=s=>new TextEncoder().encode(s), decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b)
  const letter=n=>(n>=26?letter(Math.floor(n/26)-1):'')+String.fromCharCode(65+n%26)
  const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
  const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const pkg='http://schemas.openxmlformats.org/package/2006/relationships'
  const crcTable=Array.from({length:256},(_,c)=>{
    for(let k=0;k<8;k++) c=(c>>>1)^((c&1)?0xedb88320:0)
    return c
  })
  function crc32(bytes) {
    let c=0xffffffff
    for(const byte of bytes) c=crcTable[(c^byte)&255]^(c>>>8)
    return (c^0xffffffff)>>>0
  }
  function zip(files) {
    let offset=0,len=0
    const local=[],central=[]
    const word=(n,size=2)=>Array.from({length:size},(_,i)=>n>>>(8*i)&255)
    const long=n=>word(n,4)
    for(const [path,content] of Object.entries(files)) {
      const name=encode(path), bytes=encode(content)
      const head=[20,0,0,0,0,0,0,0,33,0,...long(crc32(bytes)),...long(bytes.length),...long(bytes.length),...word(name.length),0,0]
      const a=new Uint8Array([80,75,3,4,...head,...name])
      const b=new Uint8Array([80,75,1,2,20,0,...head,0,0,0,0,0,0,0,0,0,0,...long(offset),...name])
      local.push(a,bytes);central.push(b);offset+=a.length+bytes.length;len+=b.length
    }
    const n=word(central.length)
    return new Blob([...local,...central,new Uint8Array([80,75,5,6,0,0,0,0,...n,...n,...long(len),...long(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
  }
  async function unzip(buf) {
    const view=new DataView(buf),bytes=new Uint8Array(buf)
    const u16=i=>view.getUint16(i,true), u32=i=>view.getUint32(i,true)
    let p=bytes.length-22
    while(p>0 && u32(p)!==0x06054b50) p--
    if(p<=0 || u16(p+10)>1024) throw Error('请提供未加密的标准 XLSX 文件')
    const count=u16(p+10), out=new Map()
    p=u32(p+16)
    let size=0
    for(let i=0;i<count;i++) {
      if(u32(p)!==0x02014b50) throw Error('工作簿目录损坏')
      const n=u16(p+28),path=decode(bytes.subarray(p+46,p+46+n))
      const pos=u32(p+42),start=pos+30+u16(pos+26)+u16(pos+28)
      let data=bytes.subarray(start,start+u32(p+20))
      if(/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(path)) {
        if(u32(p+24)>16000000-size) throw Error('表格内容过大，请分批导入')
        if(u16(p+10)===8) {
          const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
          const chunks=[]
          while(true){
            const {value,done}=await reader.read()
            if(done) break
            if((size+=value.length)>16000000){await reader.cancel();throw Error('表格解压后过大')}
            chunks.push(value)
          }
          data=new Uint8Array(await new Blob(chunks).arrayBuffer())
        } else if(u16(p+10)===0) size+=data.length
        else throw Error('不支持的工作簿压缩方式')
        if(size>16000000||crc32(data)!==u32(p+16)) throw Error('工作簿校验失败或超出大小限制')
        out.set(path,decode(data))
      }
      p+=46+n+u16(p+30)+u16(p+32)
    }
    return out
  }
  async function readBook(buf) {
    const files=await unzip(buf)
    const parse=key=>{
      const s=files.get(key)
      if(!s || /<!DOCTYPE/i.test(s)) throw Error('缺少有效的工作表')
      const doc=new DOMParser().parseFromString(s,'application/xml')
      if(doc.querySelector('parsererror')) throw Error('工作表 XML 无法读取')
      return doc
    }
    const all=(doc,key)=>[...doc.getElementsByTagNameNS('*',key)]
    const text=el=>all(el,'t').map(t=>t.textContent).join('')
    const strings=files.has('xl/sharedStrings.xml')?all(parse('xl/sharedStrings.xml'),'si').map(text):[]
    const sheet=all(parse('xl/workbook.xml'),'sheet')[0]
    const id=sheet?.getAttributeNS(rel,'id')||sheet?.getAttribute('r:id')
    const target=all(parse('xl/_rels/workbook.xml.rels'),'Relationship').find(x=>x.getAttribute('Id')===id)?.getAttribute('Target')
    if(!target) throw Error('工作簿中找不到第一张表')
    const path=target.startsWith('/')?target.slice(1):'xl/'+target
    const rows=[]
    for(const row of all(parse(path),'row')) {
      const cells=[]
      for (const c of all(row,'c')) {
        const address=c.getAttribute('r')
        const i=address?[...address.replace(/\d/g,'')].reduce((n,k)=>n*26+k.charCodeAt(0)-64,0)-1:cells.length
        if(i<0||i>99) throw Error('导入表格最多 100 列')
        const t=c.getAttribute('t'), v=all(c,'v')[0]?.textContent??''
        if(all(c,'f').length) throw Error('请将公式粘贴为值后导入（'+address+'）')
        cells[i]=t==='s'?(strings[+v]??''):t==='inlineStr'?text(c):v
      }
      if(cells.some(v=>v.trim())) rows.push({line:+row.getAttribute('r')||rows.length+1,cells:Array.from(cells,v=>v??'')})
    }
    return rows
  }

  const styles=`<styleSheet xmlns="${ns}">
    <fonts count="2"><font><sz val="11"/><name val="Microsoft YaHei"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts>
    <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF11685F"/><bgColor indexed="64"/></patternFill></fill></fills>
    <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  function worksheet(rows) {
    const cols=rows[0].map((_,i)=>{
      const width=Math.min(64,Math.max(15,...rows.slice(0,40).map(r=>String(r[i]??'').replace(/[^\x00-\xff]/g,'aa').length+4)))
      return `<col min="${i+1}" max="${i+1}" width="${width}" customWidth="1"/>`
    }).join('')
    const data=rows.map((row,i)=>'<row r="'+(i+1)+'" ht="'+(i?20:27)+'" customHeight="1">'+row.map((v,j)=>{
      const ref=letter(j)+(i+1)
      if(typeof v==='number') return `<c r="${ref}"><v>${v}</v></c>`
      if(typeof v==='object'&&v?.fen!=null) return `<c r="${ref}" s="2"><v>${F.decimal(v.fen)}</v></c>`
      return `<c r="${ref}" t="inlineStr" s="${i?0:1}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`
    }).join('')+'</row>').join('')
    return `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${letter(rows[0].length-1)}${rows.length}"/></worksheet>`
  }
  function xlsx(tables) {
    const files={}, names=Object.keys(tables)
    const each=fn=>names.map((name,i)=>fn(name,i+1)).join('')
    files['[Content_Types].xml']=`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${each((_,i)=>`<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)}</Types>`
    files['_rels/.rels']=`<Relationships xmlns="${pkg}"><Relationship Id="workbook" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
    files['xl/workbook.xml']=`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${each((name,i)=>`<sheet name="${xml(name)}" sheetId="${i}" r:id="rId${i}"/>`)}</sheets></workbook>`
    files['xl/_rels/workbook.xml.rels']=`<Relationships xmlns="${pkg}"><Relationship Id="style" Type="${rel}/styles" Target="styles.xml"/>${each((_,i)=>`<Relationship Id="rId${i}" Type="${rel}/worksheet" Target="worksheets/sheet${i}.xml"/>`)}</Relationships>`
    files['xl/styles.xml']=styles
    names.forEach((name,i)=>files['xl/worksheets/sheet'+(i+1)+'.xml']=worksheet(tables[name]))
    return zip(files)
  }
  function report(b,m) {
    const c=F.calculate(b,m), t=c.total
    const money=fen=>({fen})
    const status=b.confirmed?'已确认':'试算草稿'
    const names=F.keys.map(k=>F.fields[k][0])
    const table={
      '月报说明':[['多店经营月报',m+' · '+status],
        ['数据来源',F.hasSample(b)?'含合成示例数据或示例政策':'本机导入日表，费用与权重由操作人维护'],
        ['口径','金额单位为元，库存单位为件。仅作演示，不构成财务建议。'],
        ['月结确认时间',b.confirmed||'尚未确认'],['有效行',c.ok.length],['待核对（未计入）',c.pending.length],['已忽略',c.ignored],
        ['未分摊金额（未计入）',money(c.unallocated)],['缺少日表的店日数',c.gaps],['未覆盖月末的商品数',c.early],
        ['库存','各店各商品本月最后一个有效日期的期末数量之和'],
        ['管报利润','净销售额 − 销售成本 − 已分摊账面费用 + 剔除加回'],
        ['分摊','整数分按权重分配，剩余分按余数从大到小分配，同余按店名字序。']],
      '门店经营':[['门店','有效天数','销量','期末库存','净销售额','销售成本','毛利','账面费用','账面利润','剔除加回','管报费用','管报利润','管报利润率','营业面积','自定权重'],
        ...[...c.stores,t].map(s=>[s.shop||'合计',s.days?.size??'',s.units,s.stock,...['sales','cogs','gross','bookFee','bookProfit','add','fee','profit'].map(k=>money(s[k])),F.ratio(s.profit,s.sales),s.area??'',s.custom??''])],
      '账管桥接':[['项目','金额（元）','说明'],['账面利润',money(t.bookProfit),'毛利减已分摊账面费用'],
        ...c.fees.filter(f=>f.reason&&f.parts).map(f=>[f.id+' '+f.name,money(f.amount),f.reason]),
        ['管报利润',money(t.profit),'账面利润加剔除额'],['勾稽差额',money(t.bookProfit+t.add-t.profit),'应为 0.00']],
      '费用分摊':[['费用编号','名称','原始金额','分摊依据','门店','权重（销售额用元）','补余分（分）','分摊金额','剔除加回','管报费用','剔除理由'],
        ...c.fees.flatMap(f=>(f.parts||[null]).map(p=>[f.id,f.name,money(f.amount),F.policies[f.basis],p?.shop??'待分摊',p&&f.basis==='sales'?money(p.weight):p?.weight??'',p?.extra?1:0,money(p?.value||0),money(f.reason&&p?p.value:0),money(!f.reason&&p?p.value:0),f.reason]))],
      '日表追溯':[['行编号','来源','文件名','原行号','状态','原因',...names,...names.map(n=>'原始'+n)],
        ...c.records.map(r=>[r.row.id,r.row.sample?'合成示例':'导入',r.row.file,r.row.line,r.row.ignored?'已忽略':r.issues.length?'待核对':'计入',r.row.ignored||r.issues.map(x=>x.msg).join(' / '),...F.keys.map(k=>r.row.data[k]),...F.keys.map(k=>r.row.raw[k])])],
      '操作记录':[['时间（UTC）','操作'],...b.history.map(l=>[l.time,l.text])]
    }
    return table
  }
  globalThis.YLSheets={unzip,readBook,xlsx,report}
})()
