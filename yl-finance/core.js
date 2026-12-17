/* Shared pure business rules. Also imported as a side-effect by node --test. */
(() => {
  'use strict'
  const fields = {
    day: ['日期','营业日期','业务日期','销售日期','交易日期','单据日期','date'],
    shop: ['门店','店名','门店名称','店铺','分店','门店名','store','shop'],
    sku: ['商品编码','货号','商品编号','sku','款号','货品编码','商品','品名'],
    start: ['期初','期初库存','期初数量','昨日结存','期初数','opening'],
    incoming: ['入库','入库量','入库数量','入库数','进货','进货量','inbound'],
    units: ['销量','销售数量','售出数量','销售量','销售数','实销量','qty','quantity'],
    end: ['期末','期末库存','结存','期末数量','期末数','库存','closing'],
    price: ['成交单价','销售单价','单价','实售价','售价','price'],
    sales: ['净销售额','销售额','销售金额','实收金额','实收','营业额','sales','revenue'],
    cost: ['单位成本','成本单价','进价','采购单价','unitcost']
  }
  const keys = Object.keys(fields)
  const policies = {sales:'净销售额', units:'销量', area:'营业面积', equal:'平均分摊', custom:'自定权重'}
  const pad = n => String(n).padStart(2,'0')
  const cmp = (a,b) => a < b ? -1 : a > b ? 1 : 0
  const str = value => String(value ?? '').trim()
  const sum = (a, k) => a.reduce((t,x)=>t+x[k],0)
  const validPeriod = m => /^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(m)
  const days = m => new Date(Date.UTC(+m.slice(0,4), +m.slice(5), 0)).getUTCDate()
  const dateAt = (m,d) => m+'-'+pad(d)
  function normalizeDate(v) {
    const s = str(v)
    const parts = s.match(/^(\d{4})[-/.年]?(\d{1,2})[-/.月]?(\d{1,2})日?$/)
    if (parts) return parts[1]+'-'+pad(parts[2])+'-'+pad(parts[3])
    if (/^\d{5}(?:\.0+)?$/.test(s)) return new Date((Number(s)-25569)*86400000).toISOString().slice(0,10)
    return s
  }
  function validDate(d,m) {
    return /^\d{4}-\d{2}-\d{2}$/.test(d) && d.slice(0,7)===m && +d.slice(8)>=1 && +d.slice(8)<=days(m)
  }
  function money(value) {
    const s=str(value).replace(/^[¥￥]\s*/,'')
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)) return null
    const [yuan,fen='']=s.replace(/,/g,'').split('.')
    const n=Number(yuan+fen.padEnd(2,'0'))
    return Number.isSafeInteger(n) && n<=99999999999 ? n : null
  }
  function decimal(n) {
    if (!Number.isSafeInteger(n)) throw Error('金额超出安全范围')
    return (n<0?'-':'')+Math.trunc(Math.abs(n)/100)+'.'+pad(Math.abs(n)%100)
  }
  function count(value) {
    if (!/^\d+$/.test(str(value)) || +value>9999999) return null
    return +value
  }
  function ratio(part,total) {
    if (!total) return '—'
    const n=BigInt(Math.abs(part)), d=BigInt(Math.abs(total))
    const scaled=(n*10000n+d/2n)/d
    return (scaled && (part<0)!==(total<0)?'−':'')+String(scaled/100n)+'.'+pad(scaled%100n)+'%'
  }

  // UTF-8 CSV and TSV, including quoted line breaks. Keep physical source lines.
  function parseTable(text) {
    const input=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    const header=input.trimStart().split('\n')[0]
    const sep=header.includes('\t')?'\t':header.includes(',')?',':header.includes('，')?'，':';'
    let quoted=false, after=false, line=1, source=1, cell='', row=[], out=[]
    for (let i=0;i<=input.length;i++) {
      const c=input[i]??'\n'
      if (quoted) {
        if (c==='"') {
          if(input[i+1]==='"'){cell+='"';i++} else {quoted=false;after=true}
        } else {cell+=c; if(c==='\n') line++}
      } else if (c===sep || c==='\n') {
        row.push(cell);cell='';after=false
        if (c==='\n') {
          if (row.some(x=>x.trim())) out.push({cells:row,line:source})
          row=[]; source=++line
        }
      } else if (after) {
        if(c.trim()) throw Error('第 '+line+' 行的引号后有多余字符')
      } else if (c==='"' && !cell) quoted=true
      else cell+=c
    }
    if (quoted) throw Error('第 '+source+' 行的引号未闭合')
    return out
  }
  const normalizeHeader = h => str(h).toLowerCase().replace(/[(（][元件个人民币¥￥/\s]+[)）]/g,'').replace(/[\s_-]/g,'')
  function sourceFile(name,table) {
    if(table.length<2) throw Error(name+' 需要表头和至少一行数据')
    const headers=table[0].cells.map(str)
    if (headers.length>100 || headers.length<2) throw Error(name+' 请检查分隔符或列数（2 至 100 列）')
    const map={}
    for (const key of keys) {
      const matches=headers.flatMap((h,i)=>fields[key].includes(normalizeHeader(h))?[i]:[])
      map[key]=matches.length===1?matches[0]:-1
    }
    const body=table.slice(1)
    for(const row of body) {
      if(row.cells.slice(headers.length).some(x=>str(x))) throw Error(name+' 第 '+row.line+' 行有多余列，请核对分隔符')
    }
    return {name,headers,map,body}
  }
  function convert(file) {
    const idx=keys.map(k=>Number(file.map[k]))
    if(idx.some(i=>!Number.isInteger(i)||i<0||i>=file.headers.length)) throw Error(file.name+' 请补齐字段映射')
    if(new Set(idx).size!==idx.length) throw Error(file.name+' 每列只能映射一次')
    return file.body.map(({line,cells})=>{
      const raw=Object.fromEntries(keys.map(k=>[k,String(cells[file.map[k]]??'')]))
      return {file:file.name,line,raw,data:{...raw,day:normalizeDate(raw.day)}}
    })
  }
  function previousRoster(books,m){
    if(!validPeriod(m))return null
    const n=+m.slice(5)
    const month=n===1?(+m.slice(0,4)-1)+'-12':m.slice(0,5)+pad(n-1)
    const cal=books[month]?.calendar
    if(!cal||cal.month!==month||!validPeriod(month))return null
    try{
      const rows=calendarFor(month,cal.source,cal.shops).shops
      return {month,sample:!!cal.sample,names:rows.map(x=>x.shop)}
    }catch{return null}
  }

  // A column position alone is not enough to identify a field across brands.
  function sameHeader(a,b){
    return a.headers.length===b.headers.length&&a.headers.every((h,i)=>h===b.headers[i])
  }
  function templateFrom(file,name){
    if(!str(name)||str(name).length>60)throw Error('请填写品牌与版本名称，最多 60 字')
    if(file.headers.some(h=>!str(h))||new Set(file.headers.map(normalizeHeader)).size!==file.headers.length)
      throw Error(file.name+' 表头有空列或重名，只可逐份映射，请留空模板名称')
    convert({...file,body:[]})
    return {name:str(name),headers:[...file.headers],map:{...file.map}}
  }
  function templatePlan(files,existing=[]){
    const all=[...existing]
    for(const file of files){
      const name=str(file.saveAs)||str(file.template)
      if(!name)continue
      const next=templateFrom(file,name),prev=all.find(t=>t.name===name)
      if(prev&&(!sameHeader(prev,next)||keys.some(k=>prev.map[k]!==next.map[k])))
        throw Error('模板「'+name+'」已有不同表头或映射，请另取版本名，不会覆盖原模板')
      if(!prev)all.push(next)
    }
    return all
  }
  function blank() { return {next:1,rows:[],fees:[],weights:[],history:[],confirmed:'',calendar:null} }

  // The roster is independent of sales. Every declared shop has an explicit monthly schedule.
  function openDays(value,m) {
    const text=str(value)
    if(text==='全月') return Array.from({length:days(m)},(_,i)=>i+1)
    if(text==='停业') return []
    const list=new Set()
    for (const part of text.split(/[,，、]/)) {
      const pair=part.trim().match(/^(\d{1,2})(?:\s*-\s*(\d{1,2}))?$/)
      if(!pair) throw Error('请填全月、停业或日期范围，如 1-8,10-30')
      const start=+pair[1],end=+(pair[2]||pair[1])
      if(start<1||end<start||end>days(m)) throw Error(m+' 的日期范围应在 1 到 '+days(m)+' 之间')
      for(let d=start;d<=end;d++) {
        if(list.has(d)) throw Error('营业日 '+d+' 重复')
        list.add(d)
      }
    }
    return [...list].sort((a,b)=>a-b)
  }
  function dayRanges(list,m) {
    if(!list.length) return '停业'
    if(list.length===days(m)) return '全月'
    const ranges=[]
    for(let i=0;i<list.length;i++){
      const start=list[i]
      while(list[i+1]===list[i]+1)i++
      ranges.push(start===list[i]?String(start):start+'-'+list[i])
    }
    return ranges.join(',')
  }
  // A shop's fixed codes and dated codes are mutually exclusive. Keep physical
  // line numbers in the shop's text box, even when a blank line separates runs.
  function productRules({shop,skus,periods=''}) {
    const rules=new Map()
    if(skus) skus.split(',').forEach((sku,i)=>rules.set(sku,[{source:'固定第 '+(i+1)+' 项'}]))
    if(typeof periods!=='string') throw Error(shop+' · 分期清单格式错误')
    periods.split(/\r?\n/).forEach((line,i)=>{
      if(!line.trim())return
      const source='分期第 '+(i+1)+' 行'
      const reject=msg=>{throw Error(shop+' · '+source+' · '+msg)}
      const cols=line.split(/[,，\t]/).map(str)
      const [sku,from,to]=cols
      if(cols.length!==3||!sku||sku.length>120||sku.includes('、')) reject('请填商品编码,起日,止日')
      if(![from,to].every(d=>validPeriod(d.slice(0,7))&&validDate(d,d.slice(0,7)))||from>to)
        reject('日期请用 YYYY-MM-DD，起日不能晚于止日')
      const spans=rules.get(sku)||[]
      if(spans.length&&!spans[0].from)reject(sku+' 已列为每日必交，请移除固定项或分期项')
      spans.push({from,to,source})
      rules.set(sku,spans)
    })
    for(const [sku,spans] of rules){
      spans.sort((a,b)=>cmp(a.from,b.from))
      for(let i=1;i<spans.length;i++)if(spans[i].from<=spans[i-1].to)
        throw Error(shop+' · '+sku+' · '+spans[i-1].source+' 与 '+spans[i].source+' 有效期重叠')
    }
    return rules
  }
  const activeRule=(spans,day)=>spans.find(t=>!t.from||t.from<=day&&day<=t.to)
  function calendarFor(m,source,shops) {
    if(!validPeriod(m)||!str(source)||str(source).length>180) throw Error('请填写本月营业日历依据（最多 180 字）')
    if(!Array.isArray(shops)||!shops.length||shops.length>200) throw Error('请提供 1 到 200 家应核门店')
    const seen=new Set()
    let minimum=0,periodCount=0
    const clean=shops.map(({shop,open,skus,periods=''},i)=>{
      shop=str(shop)
      if(!shop||shop.length>120||/[\r\n\t]/.test(shop)) throw Error('第 '+(i+1)+' 家请填写有效门店名称')
      if(seen.has(shop)) throw Error('重复门店 '+shop)
      seen.add(shop)
      let dates
      try{dates=openDays(open,m)}catch(error){throw Error(shop+' · '+error.message)}
      const required=str(skus)?str(skus).split(/[,，、]/).map(str):[]
      if(required.some(s=>!s||s.length>120)||new Set(required).size!==required.length||required.length>5000) throw Error(shop+' · 请检查必交商品，编码不可空或重复')
      const item={shop,open:dayRanges(dates,m),skus:required.join(',')}
      if(periods!=='')item.periods=periods
      const rules=productRules(item)
      for(const spans of rules.values())if(spans[0].from)periodCount+=spans.length
      if(periodCount>5000)throw Error('分期清单每月最多 5000 条')
      for(const d of dates){
        const day=dateAt(m,d)
        let n=0
        for(const spans of rules.values())if(activeRule(spans,day))n++
        minimum+=Math.max(1,n)
      }
      return item
    })
    if(minimum>5000) throw Error('应交范围至少需要 '+minimum+' 行，超过本地版每月 5000 行上限')
    return {month:m,source:str(source),shops:clean}
  }
  function schedule(book,m) {
    const input=book.calendar
    if(!input) return {error:'未提供营业日历，门店及应交日待核'}
    if(input.month!==m) return {error:'营业日历月份不符，请重新核对'}
    try{
      const calendar=calendarFor(m,input.source,input.shops)
      const roster=new Map(calendar.shops.map(s=>[s.shop,{
        open:new Set(openDays(s.open,m).map(d=>dateAt(m,d))),rules:productRules(s)
      }]))
      return {calendar,roster}
    }catch(error){return {error:'营业日历待核 · '+error.message}}
  }
  const dayLabels={missing:'未交',ignored:'仅忽略',pending:'有待核行',partial:'缺必交商品',zero:'零销售',ready:'已齐',closed:'停业',conflict:'停业有报',outside:'名册外',unknown:'日历待核'}
  const dayActions={missing:'补交完整日表，零销售也需有效记录',ignored:'核实忽略依据，恢复有效行或补交',pending:'核对销售、库存及重传记录',partial:'补交缺少的商品行',zero:'核实零销售与结存',ready:'查看日表来源',closed:'按营业日历免交',conflict:'核对临时营业依据或更正误报',outside:'核对店名与名册范围',unknown:'先核对本月营业日历'}
  function productDay(item,rules) {
    item.requiredSkus=[]
    item.products=[]
    item.unconfigured=!!item.expected&&!rules?.size
    if(!item.expected)return
    const bySku=new Map()
    for(const r of item.rows){
      if(!r.sku)continue
      if(!bySku.has(r.sku))bySku.set(r.sku,[])
      bySku.get(r.sku).push(r)
    }
    for(const [sku,spans] of rules){
      const rule=activeRule(spans,item.day)
      if(rule)item.requiredSkus.push(sku)
      // No daily report at all: one store task, never N missing-product tasks.
      if(!item.rows.length)continue
      const rows=bySku.get(sku)||[]
      bySku.delete(sku)
      const valid=rows.find(r=>!r.issues.length&&!r.row.ignored)
      let status
      if(!rule){
        status=rows.length?'期外有报':item.day<spans[0].from?'未上架':
          item.day>spans.at(-1).to?'停售':'期间停报'
      }else if(valid)status=valid.units===0?'零售出':'已报'
      else status=!rows.length?'缺品':rows.some(r=>r.issues.length)?'待核':'已忽略'
      const basis=(rule?[rule]:spans).map(t=>t.source+(t.from?' · '+t.from+' 至 '+t.to:'')).join('、')
      item.products.push({sku,status,basis,active:!!rule,rows})
    }
    for(const [sku,rows] of bySku)item.products.push({sku,status:'未配置',basis:'未列入该店清单',active:false,rows})
  }
  function productStats(list){
    const items=list.flatMap(x=>x.products)
    const count=status=>items.filter(x=>x.status===status).length
    return {required:items.filter(x=>x.active).length,missing:count('缺品'),zero:count('零售出'),
      pending:count('待核')+count('已忽略'),outside:count('期外有报'),unlisted:count('未配置'),
      noList:list.filter(x=>x.unconfigured).length,absent:list.filter(x=>x.state==='missing').length}
  }
  function coverageFor(records,m,plan) {
    const {calendar,roster,error}=plan
    const map=new Map(),byShop=new Map()
    function ensure(shop,day) {
      const key=dailyKey({shop,day})
      if(!map.has(key)){
        const item={shop,day,expected:roster?!!roster.get(shop)?.open.has(day):null,rows:[]}
        map.set(key,item)
        if(!byShop.has(shop)) byShop.set(shop,[])
        byShop.get(shop).push(item)
      }
      return map.get(key)
    }
    if(roster) for(const shop of roster.keys()) for(let d=1;d<=days(m);d++)ensure(shop,dateAt(m,d))
    const unplaced=[]
    for(const r of records){
      if(r.shop&&validDate(r.day,m)) ensure(r.shop,r.day).rows.push(r)
      else unplaced.push(r)
    }
    const daysList=[...map.values()]
    for(const item of daysList){
      const {rows,expected,shop}=item
      const valid=rows.filter(r=>!r.issues.length&&!r.row.ignored)
      const submitted=new Set(valid.map(r=>r.sku))
      item.valid=valid.length
      item.sales=sum(valid,'sales')
      item.pending=rows.filter(r=>r.issues.length).length
      item.ignored=rows.length-item.valid-item.pending
      productDay(item,roster?.get(shop)?.rules)
      item.missingSkus=rows.length?item.requiredSkus.filter(s=>!submitted.has(s)):[]
      item.state=!roster?'unknown':!expected?(roster.has(shop)?item.pending?'conflict':'closed':'outside'):
        !rows.length?'missing':item.pending?'pending':!valid.length?'ignored':item.missingSkus.length?'partial':!item.sales?'zero':'ready'
      item.complete=['ready','zero'].includes(item.state)
      item.problem=!!(item.pending||(expected&&!item.complete))
      item.label=dayLabels[item.state]
      item.action=dayActions[item.state]
    }
    const count=(list,test)=>list.filter(test).length
    const stats=list=>({
      expected:roster?count(list,x=>x.expected):null,
      complete:roster?count(list,x=>x.complete):null,
      available:count(list,x=>x.valid),
      missing:roster?count(list,x=>x.state==='missing'):null,
      problems:count(list,x=>x.problem),
      zero:count(list,x=>x.state==='zero'),
      partial:count(list,x=>x.state==='partial'),
      pending:count(list,x=>x.pending),
      ignored:count(list,x=>x.state==='ignored')
    })
    const shops=[...byShop].map(([shop,list])=>({shop,days:list.sort((a,b)=>cmp(a.day,b.day)),...stats(list)}))
    const totals=stats(daysList)
    const absent=shops.filter(s=>s.expected>0&&s.expected===s.missing)
    const complete=!!roster&&!totals.problems&&!unplaced.some(x=>x.issues.length)
    const summary=error||('已齐 '+totals.complete+' / '+totals.expected+' 店日，未交 '+totals.missing+
      (absent.length?'（整店未交 '+absent.length+' 家）':'')+(totals.ignored?'，仅忽略 '+totals.ignored:'')+
      (totals.partial?'，缺商品 '+totals.partial:'')+(totals.pending?'，有待核行 '+totals.pending:''))
    return {...totals,shops,absent,days:daysList,unplaced,summary,error,calendar,passed:complete}
  }
  function sample(m='2026-11') {
    const b=blank()
    const shops=['永联中心店','滨江路店','城南广场店','科创园店']
    b.calendar={...calendarFor(m,'合成排班 · 四店全月营业，每日两种商品',shops.map(shop=>({shop,open:'全月',skus:'YL-101,YL-208'}))),sample:true}
    b.weights=shops.map((shop,i)=>({shop,sample:true,area:[480,350,295,225][i],custom:[4,3,2,1][i]}))
    b.fees=[
      {id:'F001',name:'商业物业租金',amount:7680000,basis:'area',reason:''},
      {id:'F002',name:'总部管理服务费',amount:4236817,basis:'sales',reason:''},
      {id:'F003',name:'仓配物流费',amount:1863051,basis:'units',reason:''},
      {id:'F004',name:'品牌联合推广',amount:2100000,basis:'equal',reason:''},
      {id:'F005',name:'一次性开业活动',amount:1260080,basis:'sales',reason:'样例政策将一次性开业支出从经常性经营考核中剔除'}
    ]
    for(const f of b.fees) f.sample=true
    for (const [i,shop] of shops.entries()) {
      let stock=[280,230]
      for(let d=1;d<=days(m);d++) {
        for (let j=0;j<2;j++) {
          const day=dateAt(m,d), price=[3980,6250][j]+i*100
          const units=([148,115,88,66][i]+(d*31+i*17+j*11)%49)-j*44
          const start=stock[j],incoming=units+((d+i+j)%7-3)*6
          const end=stock[j]=start+incoming-units
          const raw={day,shop,sku:['YL-101','YL-208'][j],start:String(start),incoming:String(incoming),units:String(units),
            end:String(end+(i===1&&d===23&&j===0?5:0)),price:decimal(price),
            sales:decimal(price*units+(i===0&&d===18&&j===1?32810:0)),cost:decimal([2580,4310][j]+i*90)}
          const file=shop+'_'+day+'.csv'
          const add=()=>b.rows.push({id:b.next++,file,line:j+2,raw:{...raw},data:{...raw},sample:true})
          add()
          if(i===2&&d===27&&j===1){add();b.rows.at(-1).file='补传_'+file}
        }
      }
    }
    return b
  }
  const dailyKey = r => JSON.stringify([str(r.shop),normalizeDate(r.day)])
  // Pure merge. An invalid replacement must leave the original book intact.
  function merge(book,incoming,mode,m) {
    if(!['append','daily','month'].includes(mode)||!incoming.length) throw Error('请选择导入数据')
    if (mode!=='append' && incoming.some(r=>!str(r.data.shop)||!validDate(normalizeDate(r.data.day),m))) throw Error('替换前请确保每行门店非空，日期属于 '+m)
    const dates=new Set(incoming.map(r=>dailyKey(r.data)))
    const keep=book.rows.filter(r=>mode==='append'||(mode==='daily'&&!dates.has(dailyKey(r.data))))
    if(keep.length+incoming.length>5000) throw Error('本地演示每月最多保留 5000 行')
    const next={...book,rows:keep.concat(incoming.map((r,i)=>({...r,id:book.next+i}))),next:book.next+incoming.length,confirmed:''}
    return {book:next,removed:book.rows.length-keep.length}
  }

  function importPlan(book,incoming,mode,m,target=null){
    if(target) {
      if(!['append','daily'].includes(mode)) throw Error('定向补交不能替换全月')
      const other=incoming.find(r=>dailyKey(r.data)!==dailyKey(target))
      if(other) throw Error(other.file+' 第 '+other.line+' 行与补交目标 '+target.shop+' '+target.day+' 不符，请更换文件')
    }
    const batch=m+'-'+String(book.next).padStart(4,'0')
    const res=merge(book,incoming.map(r=>({...r,batch})),mode,m)
    const result=calculate(res.book,m)
    if(result.stores.length>200)throw Error('演示版每月最多支持 200 家有效门店')
    const before=calculate(book,m)
    const key=r=>JSON.stringify([r.shop,r.day,r.sku])
    const retained=new Set(result.ok.map(key))
    const losses=before.ok.filter(r=>!retained.has(key(r)))
    const invalidNew=result.pending.filter(r=>r.row.id>=book.next)
    if(target){
      const day=result.coverage.days.find(x=>x.day===target.day&&x.shop===target.shop)
      if(losses.length)throw Error('补交将使 '+losses[0].shop+' '+losses[0].day+' '+losses[0].sku+' 失去有效行，请检查重复、替换范围与库存衔接')
      if(!day?.complete)throw Error('定向补交后仍未齐。'+(invalidNew.length?invalidNew[0].row.file+' 第 '+invalidNew[0].row.line+' 行 '+invalidNew[0].issues.map(x=>x.msg).join('，'):'请核实应交商品 '+(day?.missingSkus.join('、')||'及营业范围')))
    }
    return {...res,result,losses,batch,mode,invalidNew}
  }

  function reconcile(book,m,plan=schedule(book,m)) {
    const groups=new Map(), records=[]
    for (const row of book.rows) {
      const r={row,issues:[],fix:{},peers:[]}
      records.push(r)
      const d=row.data
      r.shop=str(d.shop);r.sku=str(d.sku);r.day=normalizeDate(d.day)
      if (row.ignored) continue
      const issue=(kind,msg)=>r.issues.push({kind,msg})
      if(!validDate(r.day,m)) issue('字段','日期须在 '+m+' 内')
      if(!r.shop||!r.sku) issue('字段','门店、商品编码不能为空')
      if (!r.issues.length) {
        if(plan.roster&&!plan.roster.has(r.shop)) issue('日历','门店未在本月名册中，请核实店名或日历')
        else if(plan.roster&&!plan.roster.get(r.shop).open.has(r.day)) issue('日历','停业日有上报，请核实营业依据或原行')
        const key=JSON.stringify([r.shop,r.sku,r.day])
        if(!groups.has(key)) groups.set(key,[])
        groups.get(key).push(r)
      }
      for (const k of ['start','incoming','units','end','price','sales','cost']) {
        const isMoney=['price','sales','cost'].includes(k)
        r[k]=isMoney?money(d[k]):count(d[k])
        if(r[k]===null) issue('字段',fields[k][0]+(isMoney?'应为非负金额，最多两位小数且小于 10 亿元':'应为 0 至 9999999 的整数'))
      }
      if(r.issues.length) continue
      r.cogs=r.units*r.cost
      const expected=r.units*r.price
      if(expected>99999999999 || r.cogs>99999999999) {issue('字段','单行销售额或成本须小于 10 亿元');continue}
      if(expected!==r.sales) {
        issue('销售','销量 × 成交单价应为 '+decimal(expected)+' 元，与净销售额不符')
        r.fix.sales=decimal(expected)
      }
    }
    // A quarantined day cannot silently alter the following day's opening.
    const last=new Map()
    for(const r of records.filter(x=>!x.row.ignored).sort((a,b)=>cmp(a.day,b.day))) {
      const group=groups.get(JSON.stringify([r.shop,r.sku,r.day]))
      if(group?.length>1){
        // Do not materialize a quadratic number of IDs when a batch repeats one key.
        r.duplicateCount=group.length
        Object.defineProperty(r,'peers',{get:()=>group.filter(p=>p!==r).map(p=>p.row.id)})
        r.issues.push({kind:'重复',msg:'同店、同日、同商品共 '+group.length+' 行，核实后保留一条或修改业务键'})
      }
      if(r.issues.some(x=>x.kind==='字段'||x.kind==='日历')) continue
      const key=JSON.stringify([r.shop,r.sku]), prev=last.get(key)
      let start=r.start
      if(prev && +prev.day.slice(-2)+1===+r.day.slice(-2) && prev.end!==r.start) {
        start=prev.end
        r.issues.push({kind:'衔接',msg:'上一日期末为 '+prev.end+' 件，与本日期初不符'})
        r.fix.start=String(start)
      }
      const expected=start+r.incoming-r.units
      if (expected!==r.end) {
        r.issues.push({kind:'库存',msg:'期初 + 入库 − 销量应为 '+expected+' 件，与期末不符'})
        if(expected>=0 && expected<=9999999) r.fix.end=String(expected)
      }
      if(!r.issues.length) last.set(key,r)
    }
    return records
  }

  // Hamilton method, deterministic ties by store name in UTF-16 code unit order.
  function split(amount,entries) {
    if(!Number.isSafeInteger(amount)||amount<0||entries.some(e=>!Number.isSafeInteger(e.weight)||e.weight<0)) throw Error('分摊金额和权重须为非负安全整数')
    const total=entries.reduce((a,e)=>a+BigInt(e.weight),0n)
    if (!total) return null
    const parts=entries.map(({shop,weight})=>{
      const p=BigInt(amount)*BigInt(weight)
      return {shop,weight,value:Number(p/total),rem:p%total}
    })
    const cents=amount-sum(parts,'value')
    const sorted=parts.slice().sort((a,b)=>a.rem===b.rem?cmp(a.shop,b.shop):a.rem>b.rem?-1:1)
    for (let i=0;i<cents;i++) {sorted[i].value++;sorted[i].extra=true}
    sorted.forEach((p,i)=>{p.rank=i+1})
    return parts.map(({rem,...x})=>({...x,floor:x.value-(x.extra?1:0),remainder:String(rem)}))
  }
  function calculate(book,m,{unsaved=false}={}) {
    if(!validPeriod(m)) throw Error('月份格式错误')
    const plan=schedule(book,m),records=reconcile(book,m,plan),coverage=coverageFor(records,m,plan)
    const pending=records.filter(r=>r.issues.length)
    const ok=records.filter(r=>!r.row.ignored && !r.issues.length)
    const byShop=new Map(), last=new Map()
    const zero=()=>({sales:0,cogs:0,units:0,stock:0,gross:0,bookFee:0,add:0,fee:0,bookProfit:0,profit:0})
    for (const r of ok) {
      if(!byShop.has(r.shop)) {
        const w=book.weights.find(x=>x.shop===r.shop)
        byShop.set(r.shop,{shop:r.shop,area:w?.area||0,custom:w?.custom||0,equal:1,days:new Set(),lines:0,...zero()})
      }
      const s=byShop.get(r.shop)
      s.days.add(r.day);s.lines++
      s.sales+=r.sales;s.cogs+=r.cogs;s.units+=r.units
      const k=JSON.stringify([r.shop,r.sku])
      if(!last.has(k)||last.get(k).day<r.day) last.set(k,r)
    }
    for(const r of last.values()) byShop.get(r.shop).stock+=r.end
    const stores=[...byShop.values()].sort((a,b)=>b.sales-a.sales||cmp(a.shop,b.shop))
    const fees=book.fees.map(f=>{
      const parts=split(f.amount,stores.map(s=>({shop:s.shop,weight:s[f.basis]})))
      if(parts) for(const p of parts) {
        const s=byShop.get(p.shop)
        s.bookFee+=p.value
        if(f.reason) s.add+=p.value
      }
      const allocated=parts?sum(parts,'value'):0
      return {...f,parts,allocated,weightTotal:sum(stores,f.basis),unallocated:f.amount-allocated,
        add:f.reason?allocated:0,extraCount:parts?.filter(p=>p.extra).length||0}
    })
    const total=zero()
    for (const s of stores) {
      s.gross=s.sales-s.cogs;s.fee=s.bookFee-s.add
      s.bookProfit=s.gross-s.bookFee;s.profit=s.bookProfit+s.add
      for (const k of Object.keys(total)) total[k]+=s[k]
    }
    // The source amount never depends on allocation success or an exclusion decision.
    const pool=sum(fees,'amount'),unallocated=pool-total.bookFee
    const originalBookProfit=total.gross-pool
    const profitDelta=total.profit-originalBookProfit
    const residual=profitDelta-total.add-unallocated
    const blocked=fees.filter(x=>!x.parts)
    const gaps=coverage.calendar?coverage.expected-coverage.available:null
    const early=[...last.values()].filter(r=>+r.day.slice(-2)<days(m)).length
    const bridge=!residual&&total.bookProfit+total.add===total.profit&&total.profit===total.gross-total.fee&&
      fees.every(f=>f.parts?f.allocated===f.amount:f.allocated===0)&&sum(fees,'add')===total.add
    const blockers=[]
    if(unsaved)blockers.push('本地未保存，本页仅供试算，请先保存再确认')
    if(!ok.length) blockers.push('请先导入有效日表')
    if(pending.length) blockers.push('还有 '+pending.length+' 行待核对')
    if(!coverage.passed) blockers.push(coverage.summary)
    if(blocked.length) blockers.push(blocked.length+' 笔费用未完成分摊')
    if(!bridge) blockers.push('账管勾稽存在差额')
    const canConfirm=!blockers.length
    return {records,pending,ok,stores,total,fees,pool,originalBookProfit,profitDelta,residual,unallocated,blocked,gaps,early,bridge,coverage,blockers,
      confirmed:canConfirm?book.confirmed||'':'',canConfirm,
      ignored:records.filter(r=>r.row.ignored).length}
  }
  function hasSample(book) {
    return !!book.calendar?.sample||[book.rows,book.fees,book.weights].some(list=>list.some(x=>x.sample))
  }
  // Counterfactual preview only. Never post suggestions or choose between conflicting facts.
  function impact(book,m) {
    const before=calculate(book,m), edits=new Map(), excluded=new Set(), seen=new Set()
    const records=new Map(before.pending.map(r=>[r.row.id,r]))
    for(const r of before.pending) {
      const id=r.row.id
      if(seen.has(id)) continue
      if(r.duplicateCount) {
        const peers=r.peers.map(k=>records.get(k))
        peers.forEach(other=>seen.add(other.row.id))
        if(peers.some(other=>keys.some(k=>str(other.row.data[k])!==str(r.row.data[k])))) continue
        if(r.issues.some(issue=>issue.kind!=='重复')) continue
        peers.forEach(other=>excluded.add(other.row.id))
      } else if(Object.keys(r.fix).length && !r.issues.some(issue=>issue.kind==='字段')) {
        edits.set(id,r.fix)
      }
    }
    const rows=book.rows.map(row=>excluded.has(row.id)?{...row,ignored:'重复预演'}:
      edits.has(row.id)?{...row,data:{...row.data,...edits.get(row.id)}}:row)
    const after=calculate({...book,rows},m)
    return {before,after,edits:edits.size,excluded:excluded.size}
  }
  function movement(before,after){
    const snapshot=c=>[c.originalBookProfit,c.unallocated,c.total.add,c.total.profit]
    const old=new Map(before.stores.map(s=>[s.shop,s])),now=new Map(after.stores.map(s=>[s.shop,s]))
    const amount=(map,k)=>map.get(k)?.profit??0
    const stores=[...new Set([...old.keys(),...now.keys()])].filter(k=>amount(old,k)!==amount(now,k))
      .map(k=>[k,amount(old,k),amount(now,k)])
    const from=snapshot(before),to=snapshot(after)
    return stores.length||from.some((n,i)=>n!==to[i])?{from,to,stores}:null
  }
  function record(book,text,time=new Date().toISOString(),confirm=false,change=null) {
    const invalidate=book.confirmed&&!confirm
    book.history.push({text:text+(invalidate?'（撤销月结确认）':''),time,...(change?{change}:{})})
    book.confirmed=confirm?time:''
    return book
  }
  globalThis.YLFinance={fields,keys,policies,pad,days,dateAt,validPeriod,normalizeDate,validDate,money,decimal,count,ratio,parseTable,sourceFile,convert,previousRoster,sameHeader,templateFrom,templatePlan,blank,sample,calendarFor,dayRanges,openDays,productStats,dayLabels,merge,importPlan,reconcile,split,calculate,hasSample,impact,movement,record,sum}
})()
