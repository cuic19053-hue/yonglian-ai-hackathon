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
  function blank() { return {next:1,rows:[],fees:[],weights:[],history:[],confirmed:''} }
  function sample(m='2026-11') {
    const b=blank()
    const shops=['永联中心店','滨江路店','城南广场店','科创园店']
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

  function reconcile(book,m) {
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
      if(r.issues.some(x=>x.kind==='字段')) continue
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
    return parts.map(({rem,...x})=>x)
  }
  function calculate(book,m) {
    if(!validPeriod(m)) throw Error('月份格式错误')
    const records=reconcile(book,m), pending=records.filter(r=>r.issues.length)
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
      return {...f,parts}
    })
    const total=zero()
    for (const s of stores) {
      s.gross=s.sales-s.cogs;s.fee=s.bookFee-s.add
      s.bookProfit=s.gross-s.bookFee;s.profit=s.bookProfit+s.add
      for (const k of Object.keys(total)) total[k]+=s[k]
    }
    const unallocated=sum(fees,'amount')-total.bookFee
    const blocked=fees.filter(x=>!x.parts)
    const gaps=stores.reduce((n,s)=>n+days(m)-s.days.size,0)
    const early=[...last.values()].filter(r=>+r.day.slice(-2)<days(m)).length
    const bridge=total.bookProfit+total.add===total.profit&&total.profit===total.gross-total.fee
    return {records,pending,ok,stores,total,fees,unallocated,blocked,gaps,early,bridge,
      ignored:records.filter(r=>r.row.ignored).length, canConfirm:!!ok.length&&!pending.length&&!blocked.length&&bridge}
  }
  function hasSample(book) {
    return [book.rows,book.fees,book.weights].some(list=>list.some(x=>x.sample))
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
  function record(book,text,time=new Date().toISOString(),confirm=false) {
    const invalidate=book.confirmed&&!confirm
    book.history.push({text:text+(invalidate?'（撤销月结确认）':''),time})
    book.confirmed=confirm?time:''
    return book
  }
  globalThis.YLFinance={fields,keys,policies,pad,days,dateAt,validPeriod,normalizeDate,validDate,money,decimal,count,ratio,parseTable,sourceFile,convert,blank,sample,merge,reconcile,split,calculate,hasSample,impact,record,sum}
})()
