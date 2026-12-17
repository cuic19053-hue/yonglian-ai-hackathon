// All calculations are pure. Only the selected rule and helpers ship with each independent project.
// Field schema: key, label, example, optional lower and upper integer bounds. Strings use rule-specific parsers.
export function toolkit(){
  function check(ok,message){if(!ok)throw Error(message)}
  function int(v,min=0,max=1000000,label='数值'){
    check((min<0?/^-?\d+$/:/^\d+$/).test(String(v))&&+v>=min&&+v<=max,label+'须是 '+min+' 至 '+max+' 的整数')
    return Number(v)
  }
  const list=(str,max=60)=>{
    const parts=str.split(/[,，]/).map(x=>x.trim())
    check(parts.length<=max&&parts.every(Boolean),'请用逗号分隔 1 至 '+max+' 个有效值，不留空项')
    return parts
  }
  const nums=(s,min=0,max=1000000,len=60)=>list(s,len).map((v,j)=>int(v,min,max,'第 '+(j+1)+' 项'))
  const sum=xs=>xs.reduce((a,b)=>a+b,0)
  const money=fen=>(fen/100).toFixed(2)+' 元'
  const date=x=>{
    const ms=Date.parse(x+'T00:00:00Z')
    check(/^20\d\d-\d\d-\d\d$/.test(x)&&Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===x,'请用有效日期，格式为 2026-12-17')
    return ms/86400000
  }
  function read(rule,values){
    const normalized={}
    for(const [key,label,example,min,max] of rule.fields){
      const a=values?.[key]
      check(['number','string'].includes(typeof a)&&String(a).trim()&&String(a).length<=600,'请检查「'+label+'」，不能为空或超过 600 字')
      normalized[key]=typeof example==='number'?int(String(a).trim(),min,max,label):String(a).trim()
    }
    return normalized
  }
  return {check,int,list,nums,sum,money,date,read}
}

export const rules=[
{
  no:'01',name:'改单后，货还差在哪一步',job:'计调',question:'仓库换了订单版本，旧回单还能直接冲抵吗？',
  fields:[['rev','计调版本号',3,1],['stockRev','仓库版本号',2,1],['qty','有效需求（袋）',100],['picked','本版净拣量（袋）',85],['sent','已发（袋）',65],['signed','已签（袋）',40]],
  change:{stockRev:3},move:'将仓库版本从 2 改为 3，核对三个环节的数量。',expect:'同版后，15 袋待补、20 袋待发、25 袋未签。三个环节合计 60 袋。',
  scope:'限同一订单、品规、单位和行号。净拣量含已发量，旧版留用量须另核。不同版本不合账。',
  run(v,{check},explain=()=>{}){
    if(v.rev!==v.stockRev)explain('先核对仓库与计调相差的 '+Math.abs(v.rev-v.stockRev)+' 个版本，再逐行确认留用量。')
    if(v.rev!==v.stockRev)return ['版本不一致，暂停核销',[['计调','V'+v.rev],['仓库','V'+v.stockRev]],'调取最新改单和留用凭据。旧版数量不能冲抵。',true]
    check(v.signed<=v.sent&&v.sent<=v.picked,'已签不能超过已发，已发不能超过净拣量')
    const extra=Math.max(0,v.picked-v.qty)
    const over=Math.max(0,v.sent-v.qty)
    explain(extra?'超拣中可在发货前拦下 '+(extra-over)+' 袋，已超发 '+over+' 袋。':
      v.sent===v.qty?(v.signed===v.sent?'本版数量已对平，另核签收凭据与签收人。':'本版已全部发出，优先查剩余 '+(v.sent-v.signed)+' 袋的签收回单。'):
      '还需发 '+(v.qty-v.sent)+' 袋，其中 '+(v.picked-v.sent)+' 袋已拣好。')
    return [extra?'超拣 '+extra+' 袋，暂停放行':'未签需求 '+(v.qty-v.signed)+' 袋',
      [['待补',Math.max(0,v.qty-v.picked)+' 袋'],['已拣待发',v.picked-v.sent+' 袋'],['在途未签',v.sent-v.signed+' 袋'],['已签',v.signed+' 袋']],
      extra?'先区分未发退库和超发追回，禁止用负缺口冲抵其他单。':'待补、待发、在途和已签按同一版本互斥核算。',!!extra]
  }
},
{
  no:'02',name:'批次追回后还有多少在外',job:'品控',question:'库内隔离和客户退回能否重复计入同一批次？',
  fields:[['batch','风险批次总量（筐）',100,1],['sent','各去向发出量（筐）','32,18,10'],['back','对应已追回量（筐）','30,8,10'],['hold','原库内已隔离（筐）',35]],
  change:{back:'32,18,10',hold:40},move:'补齐三个去向的追回量并隔离原库内剩余 40 筐。',expect:'待追 12 筐、待隔离 5 筐分别归零。数量相符后仍需品控确认。',
  scope:'同一风险批次，原库内量不含退回品。已追回品单独存放，试算不能放行或认定责任。',
  run(v,{nums,sum,check},explain=()=>{}){
    const a=nums(v.sent),b=nums(v.back)
    check(a.length===b.length&&a.every((n,j)=>n>=b[j]),'去向数量须对应，每处追回量不能大于发出量')
    const left=v.batch-sum(a)-v.hold,out=sum(a)-sum(b)
    check(left>=0,'发出量与原库内隔离量超过批次总量')
    const gaps=a.map((n,j)=>n-b[j]),largest=Math.max(...gaps)
    explain(largest?'先查去向 '+(gaps.indexOf(largest)+1)+' 的 '+largest+' 筐，占在外未回量的 '+(100*largest/out).toFixed(1)+'%。':
      left?'外部已追回，接下来核对原库内剩余 '+left+' 筐的隔离回执。':'隔离与追回合计 '+(v.hold+sum(b))+' 筐，核对两处存放位置。')
    return ['待追 '+out+' 筐，待隔离 '+left+' 筐',[['在外未回',out+' 筐'],['已追回',sum(b)+' 筐'],['原库内已隔离',v.hold+' 筐'],['库内待隔离',left+' 筐']],
      a.map((n,j)=>n>b[j]?'去向 '+(j+1)+' 还差 '+(n-b[j])+' 筐':'').filter(Boolean).join('，')||'各去向已对平，请品控核验批次、隔离位置和原始回执。',out+left>0]
  }
},
{
  no:'03',name:'余料能跨几批，报价才不亏',job:'采购',question:'不能整月合购，但允许连续几批共用一箱，单品毛利还能转正吗？',
  fields:[['loads','每批用量（克，单值或逗号列表）','43000'],['count','交货批数',20,1,62],['window','每组可合购批数',1,1,62],['net','每箱净重（克）',7150,1,1000000],['cost','箱价（分）',4200,1,9999999],['sales','本品总收入（分）',510840,0,999999999]],
  change:{window:20},move:'把合购批数改为 4、10、20。留意何时少买一箱、何时转盈。',expect:'原例每批独买亏 771.60 元，整月共用盈利 26.40 元。只改变单品采购成本。',
  scope:'从首批起连续分组，每组向上取整，余料不得跨组。按总收入减整箱采购款，未计保鲜、仓储和运输。',
  run(v,{nums,sum,money,check},explain=()=>{}){
    const q=nums(v.loads,1,10000000,62)
    check(q.length===1||q.length===v.count,'填写统一用量，或逐批录入与交货批数相同的克数')
    check(v.window<=v.count,'合购批数不能超过总批数')
    const a=q.length===1?Array(v.count).fill(q[0]):q
    const boxes=k=>{let n=0;for(let j=0;j<a.length;j+=k)n+=Math.ceil(sum(a.slice(j,j+k))/v.net);return n}
    const base=boxes(1),now=boxes(v.window),profit=v.sales-now*v.cost
    const first=a.findIndex((_,j)=>boxes(j+1)*v.cost<=v.sales)
    const ceiling=Math.floor(v.sales/now)
    explain('当前分组下，保本箱价最高 '+money(ceiling)+'。'+(ceiling<v.cost?'每箱还须降 '+money(v.cost-ceiling)+'。':'每箱可承受上涨 '+money(ceiling-v.cost)+'。'))
    return ['本品毛利 '+money(profit),[['逐批购买',base+' 箱'],['当前方案',now+' 箱'],['相对逐批少付',money((base-now)*v.cost)],['组内剩余合计',now*v.net-sum(a)+' 克'],['整月合购下限',boxes(a.length)+' 箱']],
      first<0?'即使整月合购仍亏损，需重新询价。':'首个不亏的分组为 '+(first+1)+' 批。分组边界不同，更多批次未必更省，先核实保鲜期。',profit<0]
  }
},
{
  no:'04',name:'两处缺岗，后备只有一个人',job:'排班主管',question:'每个点位都有可用人选，为什么仍补不齐？',
  fields:[['slots','岗位用逗号分隔，人选用空格，无人填 -','YR022 YR023,YR022,YR023'],['out','临时不可用代号（无则填 -）','-']],
  change:{slots:'YR022 YR023,YR022,YR023 YR024'},move:'给第三岗补入 YR024，再将 YR022 标为不可用。',expect:'最多补齐数依次为 2、3、2。每人最多承担一个同期岗位。',
  scope:'只算同一重叠时段，每岗一人。候选人须已通过培训、工时和通勤审核。推荐不锁人，不代表到岗。',
  run(v,{check,list},explain=()=>{}){
    const codes=t=>{const a=t.toUpperCase().split(/\s+/);check(a.every(x=>/^[A-Z0-9_][A-Z0-9_-]{0,17}$/.test(x)),'仅填匿名字母数字代号，同岗用空格分开');return [...new Set(a)]}
    const excluded=v.out==='-'?[]:codes(v.out)
    const rows=list(v.slots,20).map(r=>r==='-'?[]:codes(r).filter(x=>!excluded.includes(x)))
    const owner=new Map()
    function fit(j,seen){
      for(const id of rows[j]){
        if(seen.has(id))continue
        seen.add(id)
        if(!owner.has(id)||fit(owner.get(id),seen)){owner.set(id,j);return true}
      }
      return false
    }
    rows.forEach((_,j)=>fit(j,new Set()))
    const fill=new Map([...owner].map(([person,slot])=>[slot,person]))
    const missing=rows.map((r,j)=>fill.has(j)?0:j+1).filter(Boolean)
    const blocked=rows.filter(r=>!r.length).length
    explain(missing.length?'此方案待补第 '+missing.join('、')+' 岗。其中 '+blocked+' 岗无候选，另 '+(missing.length-blocked)+' 岗与其他岗位争用人选。':
      '每岗均已匹配，另有 '+(new Set(rows.flat()).size-owner.size)+' 名未排候选。请按岗位逐一核实资格。')
    return ['可补 '+owner.size+' / '+rows.length+' 岗',rows.map((r,j)=>['岗位 '+(j+1),fill.get(j)||'需另找人']),
      '逐岗单看有 '+rows.filter(x=>x.length).length+' 岗可补。联合匹配后仍缺 '+(rows.length-owner.size)+' 人，主管须逐人确认。',owner.size<rows.length]
  }
},
{
  no:'05',name:'损耗后还能兑现多少斤',job:'门店运营',question:'预留安全量后，三个渠道的促销承诺是否要改？',
  fields:[['stock','到货扣除已占（斤）',50],['rate','预计损耗（%）',10,0,100],['reserve','预留（斤）',4],['store','门店承诺（斤）',20],['group','社群承诺（斤）',12],['online','线上承诺（斤）',10]],
  change:{rate:8},move:'把损耗率从 10% 调到 8%，再增加一斤门店承诺。',expect:'可承诺量从 41 到 42 斤。合计 42 斤时刚好够，再多 1 斤就有缺口。',
  scope:'整斤销售，预计损耗向上取整。库存未锁定，损耗率需实盘确认，未自动改稿或发货。',
  run(v,_kit,explain=()=>{}){
    const loss=Math.ceil(v.stock*v.rate/100),left=v.stock-loss-v.reserve,need=v.store+v.group+v.online
    const maxRate=v.stock?Math.floor((v.stock-v.reserve-need)*100/v.stock):0
    let available=Math.max(0,left)
    const amounts=[v.store,v.group,v.online].map(n=>{const q=Math.min(available,n);available-=q;return q})
    explain('若按门店、社群、线上优先保供，分别可兑现 '+amounts.join('、')+' 斤。请确认实际优先顺序。')
    return [left<0?'预留不足 '+(-left)+' 斤':left<need?'承诺缺口 '+(need-left)+' 斤':'承诺后余 '+(left-need)+' 斤',
      [['预计损耗',loss+' 斤'],['可承诺',Math.max(0,left)+' 斤'],['渠道合计',need+' 斤'],['缺口',Math.max(0,need-Math.max(0,left))+' 斤']],
      !v.stock?'无剩余到货，先核实已占和在途。':maxRate<0?'即使无损耗也不够，先核减宣传量。':'满足全部承诺的最高整数损耗率为 '+maxRate+'%。库存变动后须重新审稿。',left<need]
  }
},
{
  no:'06',name:'座位够，同行家庭坐得下吗',job:'团务',question:'同行组不能拆车时，两辆车的空位能合并使用吗？',
  fields:[['sizes','各同行组人数','4,4,4'],['a','甲车可用座位',6,0,200],['b','乙车可用座位',6,0,200]],
  change:{a:8,b:4},move:'总座位保持 12，把两车座位从 6 和 6 改成 8 和 4。',expect:'起初总数够却无法整组入座，调整后甲车两组、乙车一组。',
  scope:'两辆车、整组同行。填扣除领队等保留席后的可用座位，需人工确认车辆和名单。',
  run(v,{nums,sum},explain=()=>{}){
    const a=nums(v.sizes,1,200),ways=new Map([[0,[]]])
    a.forEach((n,j)=>{for(const [used,ids] of [...ways])if(used+n<=v.a&&!ways.has(used+n))ways.set(used+n,[...ids,j])})
    const total=sum(a),take=Math.max(...ways.keys()),more=Math.max(0,total-take-v.b)
    const aboard=ways.get(take),show=flag=>a.map((_,j)=>aboard.includes(j)===flag?j+1:0).filter(Boolean).join('、')||'无'
    const feasible=[...ways.keys()].filter(n=>total-n<=v.b)
    explain(feasible.length?'整组分配时甲车可坐 '+Math.min(...feasible)+' 至 '+take+' 人，共 '+feasible.length+' 种可行人数。按下方组号核对名单。':
      '甲车最多装入整组后空 '+(v.a-take)+' 席。乙车仍缺 '+more+' 席，其中 '+(more-Math.max(0,total-v.a-v.b))+' 席因同行组不能拆分。')
    return [more?'不能整组入座':'可整组入座',[['合计需求',total+' 人'],[v.a+v.b>=total?'总余座':'总缺座',Math.abs(v.a+v.b-total)+' 席'],['甲车最多可坐',take+' 人'],['乙车至少需要',total-take+' 席']],
      more?'甲车不变时乙车还要增加 '+more+' 席，或重新调车。':'甲车组号 '+show(true)+'，乙车组号 '+show(false)+'。按输入顺序从 1 编号。',more>0]
  }
},
{
  no:'07',name:'差异真的是退料在途吗',job:'酒店仓管',question:'待签退料全部补签后，盘点差异一定能消掉吗？',
  fields:[['start','期初库存（只）',50],['take','本班领出（只）',20],['back','确认退回（只）',5],['loss','已核损耗（只）',2],['pending','另有待签退料（只）',4],['count','现场盘点（只）',39]],
  change:{count:36},move:'把盘点从 39 改为 36，再改为 32。',expect:'分别存在至少 2 只盘盈、可能有 3 只待签实到、至少 1 只盘亏。',
  scope:'同一库位、同一品规，没有其他收发。待签件可能已放回仓库。盘点落在区间内仍须逐单核对。',
  run(v,{check},explain=()=>{}){
    check(v.take<=v.start&&v.back+v.pending<=v.take,'领出不能超过期初，退料不能超过当班领出')
    const low=v.start-v.take+v.back-v.loss,high=low+v.pending
    check(low>=0,'损耗超过确认库存，请核对单据')
    const d=v.count-Math.max(low,Math.min(v.count,high))
    const fit=Math.max(0,Math.min(v.pending,v.count-low))
    explain(v.pending?'最接近盘点的假设为待签实到 '+fit+' 只、未到 '+(v.pending-fit)+' 只。请分别核对交接联。':
      '没有登记待签退料。账面 '+low+' 只，实盘 '+v.count+' 只。'+(d?'先查漏登收发和盘点记录。':'核对截止时刻是否一致。'))
    return [d?'至少盘'+(d>0?'盈 ':'亏 ')+Math.abs(d)+' 只':'盘点在待签区间内',[['已签账面',low+' 只'],['全部实到上限',high+' 只'],['现场盘点',v.count+' 只'],['未解释最少',Math.abs(d)+' 只']],
      d?'退料签收无法完全解释差异，请查其他出入库和损耗凭据。':'若有 '+(v.count-low)+' 只待签实到即可解释。先查实收联，再办签收。',d!==0]
  }
},
{
  no:'08',name:'校准两台计时设备',job:'教练',question:'视频时间与秒表有固定偏移，哪些成绩仍不能唯一关联？',
  fields:[['manual','秒表读数（毫秒）','8000,8120,8400'],['video','外部读数（毫秒）','8050,8170,8450'],['delay','外部设备快了多少毫秒',50,-60000,60000],['tol','允许误差（毫秒）',120,0,10000]],
  change:{tol:40},move:'将容差从 120 毫秒降至 40 毫秒，再把外部第二条改成和第一条相同。',expect:'唯一候选从 1 条变为 3 条。同一外部记录不能同时用于两名学员。',
  scope:'限同轮、同一时基，偏移可为负。只提示双向唯一候选，不识别个人，不替代道次和人工复核。',
  run(v,{nums,check},explain=()=>{}){
    const marks=nums(v.manual,0,3600000,30),logs=nums(v.video,0,3600000,30).map(x=>x-v.delay)
    check(logs.every(t=>t>=0),'校准后时间为负，请核实单位和偏移方向')
    const hits=marks.map(t=>logs.map((x,j)=>Math.abs(t-x)<=v.tol?j:-1).filter(j=>j>=0))
    const usable=hits.map(a=>a.length===1&&hits.filter(h=>h.includes(a[0])).length===1)
    const missed=hits.filter(a=>!a.length).length
    const conflicts=hits.filter((a,j)=>a.length&&!usable[j]).length
    explain('秒表中 '+missed+' 条无候选，'+conflicts+' 条有冲突。'+(conflicts?'优先核对原按次与道次，避免重复认领。':'逐笔确认偏差方向和原始时间。'))
    return ['唯一候选 '+usable.filter(Boolean).length+' / '+marks.length+' 条',
      hits.map((a,j)=>['读数 '+(j+1),usable[j]?'外部第 '+(a[0]+1)+' 条，偏差 '+(logs[a[0]]-marks[j])+' ms':a.length?'候选冲突，留核':'无匹配，留核']),
      '外部读数减固定偏移后比较。未形成唯一匹配的外部读数有 '+(logs.length-usable.filter(Boolean).length)+' 条。',usable.includes(false)]
  }
},
{
  no:'09',name:'两次暂停，逾期少算多久',job:'工单主管',question:'两个岗位同时申请暂停，重叠的分钟能扣两次吗？',
  fields:[['elapsed','受理至今（分钟）',140],['limit','办理时限（分钟）',90,1],['pauses','已批准暂停区间（从受理起算，无则填 -）','20-50,40-60']],
  change:{pauses:'20-50,50-70'},move:'将第二段暂停从 40-60 改成 50-70。',expect:'最初两段合计写了 50 分钟，实际只扣 40 分钟，逾期 10 分钟。改后刚好到期。',
  scope:'只填已核准的暂停，按受理后累计分钟计，不含结束点。未来部分不扣除，跨班工作日历需另核。',
  run(v,{int,list,sum,check},explain=()=>{}){
    const spans=v.pauses==='-'?[]:list(v.pauses).map(str=>{
      const a=str.split('-');check(a.length===2,'区间示例 20-50，多段用逗号分隔')
      const [l,r]=a.map(t=>int(t));check(l<r,'暂停结束须晚于开始')
      return [Math.min(l,v.elapsed),Math.min(r,v.elapsed)]
    }).filter(([a,b])=>a<b).sort((a,b)=>a[0]-b[0])
    const merged=[]
    for(const [l,r] of spans){const last=merged.at(-1);if(last&&l<=last[1])last[1]=Math.max(r,last[1]);else merged.push([l,r])}
    const duration=a=>sum(a.map(([l,r])=>r-l)),hold=duration(merged),time=v.elapsed-hold,d=time-v.limit
    const duplicate=duration(spans)-hold
    explain('扣除已发生的有效暂停后，时限落在起算后第 '+(v.limit+hold)+' 分钟。'+(duplicate?'重复扣时会将截止点误推迟 '+duplicate+' 分钟。':'当前没有重复扣时。'))
    return [d>0?'逾期 '+d+' 分钟':d===0?'刚好到期':'剩余 '+(-d)+' 分钟',
      [['有效暂停',hold+' 分钟'],['去掉重叠',duration(spans)-hold+' 分钟'],['实际计时',time+' 分钟']],
      '有效区间 '+(merged.map(x=>x.join('–')).join('、')||'无')+'。逾期前请核对每次暂停的审批记录。',d>0]
  }
},
{
  no:'10',name:'最后一分钱分给哪家店',job:'业务会计',question:'逐店四舍五入后，分店之和等于总部费用吗？',
  fields:[['fee','共用费用（分）',10000,0,999999999999],['weights','各店权重（同一口径，按店名字序）','1,1,1']],
  change:{weights:'1,2,1'},move:'把第二家店的权重从 1 改成 2，再将总费用增加 1 分。',expect:'三店平分 100 元时，逐店四舍五入少分 1 分。按余数分配后总数始终相符。',
  scope:'按最大余数法分配，余数相同按录入顺序优先。请按固定门店顺序录入并复核公司分摊口径。只试算正向费用。',
  run(v,{nums,sum,money,check},explain=()=>{}){
    const a=nums(v.weights,0,Number.MAX_SAFE_INTEGER,60).map(BigInt),total=a.reduce((s,t)=>s+t,0n)
    check(total>0n,'权重合计为零，无法分摊。请检查缺报和零销售。')
    const shares=a.map(t=>BigInt(v.fee)*t)
    const base=shares.map(t=>Number(t/total)),rems=shares.map(t=>t%total)
    const order=a.map((_,j)=>j).sort((i,j)=>rems[i]===rems[j]?i-j:rems[i]>rems[j]?-1:1)
    const n=v.fee-sum(base),round=sum(base)+rems.filter(t=>2n*t>=total).length
    const extras=new Set(order.slice(0,n))
    const adjust=base.map((_,j)=>Number(extras.has(j))-Number(2n*rems[j]>=total))
    const changed=adjust.map((x,j)=>x?'店 '+(j+1)+(x>0?' 加':' 减')+' 1 分':'').filter(Boolean)
    explain(changed.length?'相对逐店四舍五入，'+changed.join('、')+'。':'各店与逐店四舍五入结果一致，合计 '+money(v.fee)+'。')
    return ['逐店四舍五入'+(round===v.fee?'无尾差':(round>v.fee?'多分 ':'少分 ')+Math.abs(round-v.fee)+' 分'),
      base.map((c,j)=>['门店 '+(j+1),money(c+Number(extras.has(j)))+(extras.has(j)?'（含尾差 1 分）':'')]),
      '先向下取整，再按余数分配 '+n+' 分。分摊合计 '+money(sum(base)+n)+'，与原费用差 0 分。',false]
  }
},
{
  no:'11',name:'首月到账，多少才是租金',job:'租务',question:'月中起租又免租几天，押金能抵租金吗？',
  fields:[['start','起租日（年-月-日）','2028-02-12'],['free','起租日起免租天数',3,0,366],['monthly','自然月租金（分）',290000,0,999999999],['paid','本期到账总额（分）',430000,0,9999999999],['deposit','其中押金（分）',290000,0,9999999999]],
  change:{free:4},move:'把闰年二月的免租期从 3 天改为 4 天。',expect:'计租天数从 15 变为 14。扣除押金后到账 1,400 元，原欠 100 元变为结清。',
  scope:'仅试算起租首个自然月，起租日计入，日租按当月天数折算，合计四舍五入至分。以合同约定为准。',
  run(v,{date,money,check},explain=()=>{}){
    date(v.start);check(v.deposit<=v.paid,'本次到账中的押金不能超过总到账')
    const [year,month,day]=v.start.split('-').map(Number),days=new Date(Date.UTC(year,month,0)).getUTCDate()
    const bill=Math.max(0,days-day+1-v.free),due=Math.round(v.monthly*bill/days),rent=v.paid-v.deposit
    const first=new Date(Date.UTC(year,month-1,day+v.free)).toISOString().slice(0,10)
    explain('首个计租日 '+first+'，首月用掉 '+Math.min(v.free,days-day+1)+' 天免租，跨月剩余 '+Math.max(0,v.free-days+day-1)+' 天。')
    return [due===rent?'本期租金结清':(rent<due?'租金待收 ':'多收待核 ')+money(Math.abs(due-rent)),
      [['当月天数',days+' 天'],['计租',bill+' 天'],['租金应收',money(due)],['扣押金后到账',money(rent)]],
      '押金 '+money(v.deposit)+' 单列，不自动冲抵租金。跨月免租须在下一账期续核。',due!==rent]
  }
},
{
  no:'12',name:'两场活动能共用这批物资吗',job:'场务',question:'借出去的音响什么时候才能交给下一场？',
  fields:[['stock','总件数',10],['repair','送修不可用',2],['out','在借未归还',0],['events','使用时段与件数（起分-止分/件数）','540-660/5,630-720/6'],['gap','归还后整备（分钟）',0,0,300]],
  change:{events:'540-660/5,660-720/6'},move:'将第二场开场改到第 660 分钟。再增加 10 分钟整备，复核是否重新冲突。',expect:'初始缺 3 件。按时交接后不缺，加整备时间后再次短缺。',
  scope:'同一日同种物资。分钟从午夜起算，归还并整备结束即可再次借用。在借数量全天扣除，不重复列入活动时段。',
  run(v,{int,list,check},explain=()=>{}){
    check(v.repair+v.out<=v.stock,'在借及送修件数不能超过总件数')
    const m=new Map(),plus=(t,n)=>m.set(t,(m.get(t)||0)+n)
    for(const row of list(v.events)){
      const p=/^(\d+)-(\d+)\/(\d+)$/.exec(row);check(p,'请按 540-660/5 填写，每场用逗号分开')
      const a=int(p[1],0,1439),b=int(p[2],1,1440),q=int(p[3],1)
      check(a<b,'同日结束须晚于开始');plus(a,q);plus(b+v.gap,-q)
    }
    let at=0,now=0,peak=0,short=0,first
    const points=[...m].sort((a,b)=>a[0]-b[0])
    for(const [i,[t,delta]] of points.entries()){
      now+=delta
      if(now>peak){peak=now;at=t}
      if(now>v.stock-v.repair-v.out){
        first??=t
        short+=points[i+1][0]-t
      }
    }
    const clock=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
    explain(short?'首次短缺在 '+clock(first)+'，含整备累计缺货 '+short+' 分钟。请核对重叠场次。':
      '最晚整备结束为 '+(points.at(-1)[0]>=1440?'次日 ':'')+clock(points.at(-1)[0]%1440)+'。')
    const left=v.stock-v.repair-v.out-peak
    return [left<0?'高峰缺 '+(-left)+' 件':'高峰余 '+left+' 件',[['可用',v.stock-v.repair-v.out+' 件'],['占用峰值',peak+' 件'],['首次峰值',clock(at)]],
      left<0?'调整借用时段或另备物资。送修件未计入可用。':'时间上可周转，仍需凭实物签收确认归还。',left<0]
  }
},
{
  no:'13',name:'今天到账为什么少了一笔',job:'景区收银',question:'昨日售出的票今天才退款，该核对哪一天的账？',
  fields:[['sales','本期实收（分）',18000,0,999999999999],['same','本期票退款（分）',2000,0,999999999999],['before','以前期间票本期退款（分）',6000,0,999999999999],['fee','本期渠道净手续费（分）',300,0,999999999999],['paid','实际净到账（分，可负）',9700,-999999999999,999999999999]],
  change:{before:0},move:'暂时去掉跨期退款 6,000 分，再将原值填回。',expect:'漏掉跨期退款时看似少收 60 元，补回后账款相符。',
  scope:'按结算日汇总已去重的流水。净手续费须与渠道对账单一致。结果不改变票务版本或库存。',
  run(v,{money,check},explain=()=>{}){
    check(v.same<=v.sales,'本期票退款超过本期实收，请核对是否有跨期退款')
    const base=v.sales-v.same-v.fee,due=base-v.before,diff=v.paid-due
    explain('退款合计 '+money(v.same+v.before)+'。'+(v.before&&diff===-v.before?'差额恰好等于再扣一次跨期退款，请查是否重复冲减。':
      '若漏记跨期退款，应到账会高估 '+money(v.before)+'。'))
    return [diff?(diff<0?'少收待查 ':'多收待查 ')+money(Math.abs(diff)):'结算金额相符',
      [['未计跨期退款',money(base)],['扣除跨期退款',money(v.before)],['应到账',money(due)],['实际到账',money(v.paid)]],
      '按原票号、退款流水与结算批次逐笔复核。金额相符不能排除重复或漏单。',diff!==0]
  }
},
{
  no:'14',name:'把排队和返程算进路线',job:'游客服务',question:'可用 90 分钟，逛完以后还能准时回到入口吗？',
  fields:[['budget','可用时间（分钟）',90,1,1440],['visit','游览时间（分钟）',70,0,1440],['walk','站间及入园步行（分钟）',16,0,1440],['queue','预计排队合计（分钟）',8,0,1440],['back','末站回入口（分钟）',6,0,1440]],
  change:{budget:105},move:'把预算从 90 改成 105 分钟。也可在游览路线里带入新选的线路。',expect:'示例计入排队与回程共 100 分钟，从超时 10 分钟变为余 5 分钟。',
  scope:'模型步行时间为示意。排队由人工估计，试算不会控制设施或改变游客路线，实地以园方信息为准。',
  run(v,_kit,explain=()=>{}){
    const net=v.visit+v.walk,total=net+v.queue+v.back,left=v.budget-total
    const fixed=v.walk+v.back+v.queue
    explain(fixed>v.budget?'即便取消所有停留，步行、排队与返程仍超时 '+(fixed-v.budget)+' 分钟。请换路线。':
      '扣除步行、排队与回程，最多可停留 '+(v.budget-fixed)+' 分钟。最晚从第 '+(v.budget-v.back)+' 分钟开始返程。')
    return [left<0?'预计超时 '+(-left)+' 分钟':'返程后余 '+left+' 分钟',
      [['原路线',net+' 分钟'],['排队及返程',v.queue+v.back+' 分钟'],['总用时',total+' 分钟'],['允许排队',net+v.back>v.budget?'无排队也超时':v.budget-net-v.back+' 分钟']],
      left<0?'建议减少一站或延长时间，再核对当前开放状态。':'请为临时停运和集合另留余量。',left<0]
  }
},
{
  no:'15',name:'场地够，老师和材料够吗',job:'研学老师',question:'雨天改进室内，最少要分几轮才能做完？',
  fields:[['people','参加人数',72,1,10000],['cap','场地每轮容量',32,1,10000],['staff','现场带队人数',2,0,500],['ratio','每位老师最多照看人数',12,1,1000],['kits','可重复使用工具套数',30,0,10000],['duration','每轮分钟数',20,1,600],['gap','两轮之间换场（分钟）',5,0,120],['limit','场地可用时间（分钟）',85,1,1440]],
  change:{staff:1},move:'把现场老师从 2 人改为 1 人，查看场地未满时的时间缺口。',expect:'72 人从 3 轮 70 分钟变为 6 轮 145 分钟，超时 60 分钟。',
  scope:'核查单一教学点顺序轮换，工具可重复用。师生比例由经办人提供，其他小组的去向需另排。',
  run(v,_kit,explain=()=>{}){
    const limits=[v.cap,v.staff*v.ratio,v.kits],cap=Math.min(...limits)
    const reason=['场地','带队人手','工具'].filter((_,j)=>limits[j]===cap).join('、')
    const rounds=Math.floor((v.limit+v.gap)/(v.duration+v.gap)),target=rounds?Math.ceil(v.people/rounds):0
    explain(!rounds?'连一轮都排不下，至少再争取 '+(v.duration-v.limit)+' 分钟才能开一轮。':
      '限时内最多 '+rounds+' 轮，每轮容量至少 '+target+' 人。场地至少容纳 '+target+' 人，需 '+Math.ceil(target/v.ratio)+' 位老师和 '+target+' 套工具。')
    if(!cap)return ['无可用轮次',[['限制条件',reason]],'先补齐人员和工具。',true]
    const n=Math.ceil(v.people/cap),mins=n*v.duration+(n-1)*v.gap
    return [n+' 轮，合计 '+mins+' 分钟',[['限制条件',reason],['单轮最多',cap+' 人'],['末轮人数',v.people-(n-1)*cap+' 人'],['时间核对',mins>v.limit?'超时 '+(mins-v.limit)+' 分钟':'余 '+(v.limit-mins)+' 分钟']],
      '只按场地需 '+Math.ceil(v.people/v.cap)+' 轮。实际轮次取决于三项容量的最小值。',mins>v.limit]
  }
},
{
  no:'16',name:'联铺到底能一起租几天',job:'商业街招商',question:'每个门牌都曾空置，是否存在足够长的共同交付期？',
  fields:[['periods','逐铺可交付起止日（用 / 连接，未知填 ?）','2027-01-01/2027-03-31,2027-03-01/2027-05-31'],['needed','所需连续天数',45,1,3650]],
  change:{periods:'2027-01-01/2027-03-31,2027-02-01/2027-05-31'},move:'把第二铺可用起日提前到 2 月 1 日，再把其中一铺替换为问号。',expect:'共同可用期从 31 天变为 59 天。信息不全时停止给出可租结论。',
  scope:'每个门牌录入一段已核实的连续空档，含首尾两天。合同到期不代表已腾退，需逐铺核验。',
  run(v,{list,check,date},explain=()=>{}){
    const rows=list(v.periods,16);check(rows.length>=2,'联铺至少包含两个门牌')
    const dates=rows.map(s=>{
      if(s==='?')return null
      const parts=s.split('/');check(parts.length===2,'每个门牌填 起日/止日 或 ?')
      const [a,b]=parts.map(date);check(a<=b,'空档结束不能早于开始');return [a,b]
    })
    if(dates.includes(null))explain('尚缺 '+dates.filter(x=>!x).length+' 个门牌的交付区间。请以腾退和验收记录为准。')
    if(dates.includes(null))return ['资料待核，暂停联租',[['待核门牌序号',dates.map((x,j)=>x?0:j+1).filter(Boolean).join('、')]],'核实交付日期后再比较。',true]
    const start=Math.max(...dates.map(x=>x[0])),end=Math.min(...dates.map(x=>x[1]))
    const iso=n=>new Date(n*86400000).toISOString().slice(0,10),days=Math.max(0,end-start+1)
    explain(days>=v.needed?'满足所需天数的最晚起租日为 '+iso(end-v.needed+1)+'，可选 '+(days-v.needed+1)+' 个起租日。':
      '如按最晚可交付日起租，最早结束的门牌至少需延长 '+(start+v.needed-1-end)+' 天，其他门牌也须覆盖全期。')
    return ['共同可用 '+days+' 天',[['最晚可交付',iso(start)],['最早结束',iso(end)],['仍差',Math.max(0,v.needed-days)+' 天']],
      days>=v.needed?'存在足够长的时间交集，请核查实际空置及合同。':'不能按单个门牌的可用期承诺整组。',days<v.needed]
  }
},
{
  no:'17',name:'第二批货晚到，加人有用吗',job:'央厨班长',question:'两名仓管共享库存，能把三单都排在各自的截止时间前吗？',
  fields:[['stock','开工现货（袋）',20],['arrivals','一到两批到货（开工后分钟/袋）','3/20,8/20'],['jobs','逐单填写需求袋数/工时分钟/截止分钟','20/6/7,20/5/9,20/4/12'],['staff','可并行仓管人数',2,1,2]],
  change:{arrivals:'3/20,10/20'},move:'先比较一人和两人，再把第二批从第 8 分钟推迟到第 10 分钟。',expect:'两人原可全部准时。推迟第二批后最快第 14 分钟补完末单，至少一单迟交。',
  scope:'同一品规，退库已完成。最多五单、两次验收，两名仓管可并行。开拣即占库存、整单不拆，时间以补拣完成为准。',
  run(v,{list,int,sum,check},explain=()=>{}){
    const parse=(s,n)=>{const a=s.split('/');check(a.length===n,'每项请用 / 分隔 '+n+' 个整数');return a.map((x,i)=>int(x,n===3?(i<2?1:-99999):0,99999))}
    const drops=list(v.arrivals,2).map(t=>parse(t,2)).sort((a,b)=>a[0]-b[0])
    const jobs=list(v.jobs,5).map(t=>parse(t,3)),need=sum(jobs.map(j=>j[0]))
    const stock=v.stock+sum(drops.map(a=>a[1]))
    if(need>stock)explain('开工后两批以内的到货合计 '+(stock-v.stock)+' 袋，增加人手无法补足库存。')
    if(need>stock)return ['总量还差 '+(need-stock)+' 袋',[['所需',need+' 袋'],['含到货',stock+' 袋']],'先补足库存，暂不安排部分订单。',true]
    // Enumerate nondecreasing starts and all assignments. For a fixed launch order and worker
    // assignment, no intentional idle can improve a deadline when supplies only increase.
    function plan(workers){
      let best
      function visit(free,used,last,path,mask,late,delay){
        if(best&&(late>best.late||late===best.late&&delay>best.delay))return
        if(path.length===jobs.length){
          const end=Math.max(...free)
          if(!best||late<best.late||delay<best.delay||end<best.end)best={late,delay,end,path}
          return
        }
        jobs.forEach(([q,t,d],j)=>{
          if(mask&(1<<j))return
          let time=last,stock=v.stock
          for(const [at,n] of drops)if(stock<used+q){stock+=n;time=Math.max(at,time)}
          free.forEach((until,w)=>{
            if(w&&until===free[0])return
            const a=Math.max(until,time),b=a+t,next=[...free];next[w]=b
            visit(next,used+q,a,[...path,[j,w,a,b,d]],mask|(1<<j),late+Number(b>d),delay+Math.max(0,b-d))
          })
        })
      }
      visit(Array(workers).fill(0),0,0,[],0,0,0)
      return best
    }
    const one=plan(1),p=v.staff===1?one:plan(2)
    const tight=p.path.reduce((a,b)=>a[4]-a[3]<=b[4]-b[3]?a:b)
    explain('最紧的是订单 '+(tight[0]+1)+'，'+(tight[4]<tight[3]?'超过截止 '+(tight[3]-tight[4]):'还剩 '+(tight[4]-tight[3]))+' 分钟。'+
      (v.staff===2?(one.late===p.late?'增至两人后迟单数不变。':'相对一人作业少迟 '+(one.late-p.late)+' 单。'):'当前按一人作业。'))
    return ['准时 '+(jobs.length-p.late)+' / '+jobs.length+' 单',[['一人作业迟单',one.late+' 单'],['当前共迟',p.delay+' 分钟'],
      ...p.path.map(([j,w,a,b,d])=>['订单 '+(j+1)+' · '+(w?'乙':'甲'),a+'–'+b+' 分钟，'+(b>d?'迟 '+(b-d)+' 分钟':'准时')])],
      '先最少迟单，再最少累计迟时，最后比较完工时间。开工后第 '+p.end+' 分钟全部补完。',p.late>0]
  }
},
{
  no:'18',name:'质保件与超价不能重复扣',job:'维修复核',question:'同一行既有质保覆盖，又超过合同单价，如何避免重复计算？',
  fields:[['qty','同规格结算件数',3,1,10000],['warranty','已核实全额质保件数',1,0,10000],['allowed','批准自费件数上限',1,0,10000],['actual','结算单价（分）',52000,0,99999999],['contract','合同单价上限（分）',48000,0,99999999]],
  change:{warranty:2},move:'将已核实的质保件从 1 改为 2，观察数量待核金额会不会重复出现。',expect:'初始 520 元质保、520 元数量待核、40 元超价。增加质保后，数量待核归零。',
  scope:'同工单、同税口径、同规格同单价。先划出质保，再看超量，最后只核余下件数的单价。金额仅供复核，不能据此扣款。',
  run(v,{check,money},explain=()=>{}){
    check(v.warranty<=v.qty,'质保件不能超过结算件数')
    const rest=v.qty-v.warranty,valid=Math.min(v.allowed,rest)
    const a=v.actual*v.warranty,b=(rest-valid)*v.actual,c=Math.max(0,v.actual-v.contract)*valid
    explain('结算 '+v.qty+' 件，扣除质保后剩 '+rest+' 件，其中超量 '+(rest-valid)+' 件，仅 '+valid+' 件参与单价复核。')
    return ['涉及复核 '+money(a+b+c),[['质保覆盖',money(a)],['数量待核',money(b)],['余件超价',money(c)],['其余金额',money(v.actual*v.qty-a-b-c)]],
      '合计结算 '+money(v.qty*v.actual)+'。质保和超量部分已按整件列示，未再次叠加价差。',a+b+c>0]
  }
},
{
  no:'19',name:'署名没出画，是否留足安全边距',job:'海报审片',question:'场边屏边缘可能被遮挡，贴边时怎样挪动才能保住整块内容？',
  fields:[['w','屏幕宽度（像素）',1440,1,50000],['h','有效高度（像素）',900,1,50000],['x','保护区左边',120,-50000,50000],['y','保护区上边',40,-50000,50000],['right','保护区右边',1350,-50000,50000],['bottom','保护区下边',900,-50000,50000],['margin','四周最少留白（像素）',16,0,50000]],
  change:{margin:24},move:'把四边留白从 16 提到 24 像素，检查保护区是否仍能完整容纳。',expect:'示例初始须上移 16 像素。两侧各留 24 像素后高度不足 8 像素，需缩放或改版。',
  scope:'保护区为所有需保留图文的联合外框。只核几何范围，移动后还要核实底图铺满、底栏和授权。',
  run(v,{check},explain=()=>{}){
    check(v.x<v.right&&v.y<v.bottom,'保护区右下角必须在左上角的右下方')
    const m=v.margin;check(2*m<Math.min(v.w,v.h),'留白已占满画面')
    const dx=v.w-2*m-(v.right-v.x),dy=v.h-2*m-(v.bottom-v.y)
    const max=Math.floor(Math.min(v.w-v.right+v.x,v.h-v.bottom+v.y)/2)
    explain(max<0?'原图文尺寸大于画面，即使零留白也要缩小或改版。':'允许平移时，四边最小留白上限为 '+max+' 像素。'+
      (max<m?'当前要求高出 '+(m-max)+' 像素。':'距上限还有 '+(max-m)+' 像素。'))
    if(dx<0||dy<0)return ['仅平移无解',[['宽度不足',Math.max(-dx,0)+' px'],['高度不足',Math.max(-dy,0)+' px']],'缩小保护范围内的整组内容，或改版后复核。',true]
    const x=Math.max(m-v.x,Math.min(0,v.w-m-v.right)),y=Math.max(m-v.y,Math.min(0,v.h-m-v.bottom))
    return [x||y?'需调整保护区':'满足留白要求',[['水平',x?(x>0?'向右 ':'向左 ')+Math.abs(x)+' px':'不动'],['垂直',y?(y>0?'向下 ':'向上 ')+Math.abs(y)+' px':'不动'],['最小净距',Math.min(v.x+x,v.y+y,v.w-v.right-x,v.h-v.bottom-y)+' px']],
      '采用能满足四边边距的最小位移。只供校样，未改动母版。',!!(x||y)]
  }
}
]
