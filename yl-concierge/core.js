/* 本地规则引擎。金额函数内部以分结算，日期只按公历日计算。 */
(function (root, factory) {
  const api = factory()
  if (typeof module === 'object' && module.exports) module.exports = api
  else root.YL = api
})(globalThis, function () {
  'use strict'
  const samples = [
    ['亲子研学', '你好，我是林小禾。我们想在 2027 年 4 月 17 日去永联玩 2 天 1 晚，一共 12 人（8 位成人、4 个孩子）。\n\n希望体验农耕、非遗手作，再坐坐游船，节奏轻松些。安排大巴接送，住双床房，餐食清淡，有孩子对花生过敏。总预算 1.2 万元。'],
    ['企业团建', '联系人：周云朵。公司团建共 26 人，都是成人。2027-05-10 出发，计划三天两晚。想要团队拓展、园区参访和游船，住宿标间，需要大巴。人均预算 850 元，午餐不吃辣。'],
    ['银龄一日游', '我是许青松，2027/06/09 来永联一日游，16 位大人。想自然漫步、游船，少走路。餐食少盐，预算 5000 元。'],
    ['待补充的询单', '你好，我们下个月来永联，一共 20 人，14 位成人和 4 位儿童。想体验非遗，具体日期还没定，预算待定。']
  ]
  const prefs = ['农耕体验','非遗手作','水乡游船','园区参访','亲子乐园','自然漫步','团队拓展','轻松慢游']
  const keywords = [/农耕|采摘|田园|农场/,/非遗|手作|手工|扎染/,/游船|坐船|泛舟|摇橹|乘船/,/参访|参观工厂|工业游|园区考察/,/亲子乐园|游乐场|儿童乐园/,/漫步|散步|湿地|赏花/,/拓展|团建|团队游戏/,/轻松|慢游|少走路|不要太赶|不赶|悠闲/]
  const pad = n => String(n).padStart(2,'0')
  const day = (date,n=0) => {
    const d = new Date(date+'T00:00:00Z')
    d.setUTCDate(d.getUTCDate()+n)
    return Number.isFinite(d.getTime()) ? d.toISOString().slice(0,10) : ''
  }
  const validDate = v => /^20\d{2}-\d{2}-\d{2}$/.test(v) && day(v)===v
  function cn(s){
    if (/^[零〇一二两三四五六七八九十百千万]+$/.test(s)) {
      if(s.includes('万')){
        const [high,low]=s.split('万')
        return (high?cn(high):1)*10000+(low?cn(low):0)
      }
      let sum=0, val=0
      for(const ch of s.replace(/两/g,'二').replace(/〇/g,'零')){
        const unit={十:10,百:100,千:1000,万:10000}[ch]
        if(unit){sum+=(val||1)*unit;val=0}
        else val='零一二三四五六七八九'.indexOf(ch)
      }
      return sum+val
    }
    return s
  }
  const specialText=text=>/过敏|忌口|无障碍|轮椅|不吃|素食|禁食|行动不便|不能走|清真|无麸质|低糖/.test(text||'')
  function parse(text){
    const source = text.normalize('NFKC').trim()
    const t=source.replace(/([万千kK])\s+(?=\d+(?:天|晚|人|位|大|小))/g,'$1,')
      .replace(/(\d)\s+(?=\d|[一二两三四五六七八九十])/g,'$1,').replace(/\s+/g,'').replace(/(?<=\d),(?=\d{3}(?!\d))/g,'')
      .replace(/[零〇一二两三四五六七八九十百千万]+(?=位|个|名|人|大|小|成|儿|孩|天|日|晚|月|号|元|块)/g,
        (s,i,v)=> /\d/.test(v[i-1]||'') ? (/^[万千]$/.test(s)?s:','+cn(s)) : cn(s))
      .replace(/(?<![\d.])(\d+)万(\d)千(?!\d)/g,(_,a,b)=>String(+a*10000 + +b*1000))
      .replace(/(\d+(?:\.\d+)?)(万|千|[kK])?元(?:\/|每|1)人/g,'人均$1$2元')
    let issues=[]
    const name = source.match(/(?:我是|客户(?:姓名)?|联系人|称呼|我叫)\s*[:：]?\s*([\u4e00-\u9fa5a-zA-Z·]{2,10}?)(?=[,，。！!、\s\d（(]|$)/)?.[1] || source.match(/([\u4e00-\u9fa5]{1,3}(?:先生|女士|老师))(?=[:：,，\s])/ )?.[1] || ''
    const dates=[...t.matchAll(/(?<!\d)(?:(20\d\d)[年.\/-])?(\d{1,2})[月.\/-](\d{1,2})(?:日|号)?(?![\d万千元块])/g)]
      .filter(m=>m[1]||!m[0].includes('.')||!/(预算|人均|每人|总价|费用|经费|¥)[^。，,]{0,5}$/.test(t.slice(0,m.index)))
    const m=dates[0]
    let date=''
    if (m) {
      const now = new Date()
      let y = m[1] || now.getFullYear()
      const suffix='-'+pad(m[2])+'-'+pad(m[3])
      if(!m[1]){
        if(y+suffix < now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())) y++
        issues.push('未写年份，暂按下一个对应日期，请核对')
      }
      date=y+suffix
      if(!validDate(date)){date='';issues.push('日期不存在，请修改')}
    }
    const ordinal=/第\d+天/.test(t)
    const durations=new Set([...t.replace(m?.[0]||'',' ').matchAll(/(?<![第\d])(\d+)(?:天|日游|日行程)/g)].map(x=>String(+x[1])))
    if(/当天往返|当日往返/.test(t))durations.add('1')
    let days=[...durations][0]??''
    if(!days && dates[1] && date){
      const [,yr,mo,dt]=dates[1], end=(yr||date.slice(0,4))+'-'+pad(mo)+'-'+pad(dt)
      if(validDate(end)) days=1+(Date.parse(end)-Date.parse(date))/86400000
    }
    const nights=t.match(/(?<![第:\d])(\d+)(?:晚|夜)(?!餐|饭|宵|上)/)?.[1]
    const durationConflict=durations.size>1||!!(days&&nights!=null&&+nights!==+days-1)
    if(durationConflict){
      days=''
      issues.push('行程天数或住宿晚数冲突，请核实最终天数')
    }
    if(ordinal)issues.push('原文提到具体某天，请在行程页核对当天安排和天气')
    const headcount=dates.reduce((s,x)=>s.replace(x[0],","),t)
    let careCount=false
    const alternatives=re=>[...new Set([...headcount.matchAll(re)]
      .filter(m=>{
        const suffix=headcount.slice(m.index+m[0].length)
        if(/^(?:退出|退团|不来|不去)/.test(suffix))return false
        const context=suffix.match(/^[^,。;、!?\d]{0,14}/)[0]
        if(specialText(context)||/^(?:需要?|要|另订|单独).{0,4}(?:餐|接送|接驳|单间|单住)/.test(context)){
          careCount=true
          return false
        }
        return true
      })
      .map(m=>String(+m[1])))]
    const adultsFound=alternatives(/(\d+)(?:个|位|名|人)?(?:成人|大人|成年人|大(?!巴|床))/g)
    const kidsFound=alternatives(/(\d+)(?:个|位|名|人)?(?:儿童|小孩|孩子|小朋友|小(?!时)|娃)/g)
    const totals=alternatives(/(\d+)(?:个人|人(?!均|成|大|小|儿|孩)|位(?!成|大|小|儿|孩|娃)|名游客)/g)
    const [adult]=adultsFound,[child]=kidsFound,[total]=totals
    let adults=adult ?? (total ? +total-Number(child||0):'')
    let children=child ?? (total && adult?+total-Number(adult):'0')
    if(total && adult && child && +adult + +child !== +total) issues.push('原文共 '+total+' 人，与分项合计 '+(+adult + +child)+' 人不符，请人工核实')
    if(total && !adult && !child && !/全是成人|都是成人|无儿童/.test(t)) issues.push('未区分成人与儿童，暂按全员成人')
    if(careCount&&total&&(!adult||!child)&&/儿童|孩子|小孩|小朋友/.test(headcount)&&!/全是成人|都是成人|无儿童/.test(t)){
      adults='';children=''
      issues=issues.filter(x=>!x.includes('暂按全员成人'))
      issues.push('接待人数未必代表全部团员，请填写最终人数')
    }
    for(const [k,values] of [['成人',adultsFound],['儿童',kidsFound],['总人数',totals]]){
      if(values.length>1){
        issues.push(k+'出现多个数值（'+values.join('、')+'），请填写最终人数')
        if(k!=='儿童')adults=''
        if(k==='儿童'||k==='总人数'&&child===undefined&&adult!==undefined)children=''
      }
    }
    if(/退出|退团|不来了|不去了|减员|新增|增加|减少/.test(t)&&adultsFound.length<=1&&kidsFound.length<=1){
      issues.push('沟通提到人员变化，请直接填写最终的成人及儿童人数')
      adults='';children=''
    }
    if(dates.length>1&&/(改到|改为|改成|改期|推迟|提前|延期|取消|待定|或者)/.test(t)){
      issues.push('出发日期有多个说法，请重新选择')
      date=''
    }
    // “1 万 2”之类的省略写法不猜金额。缺少明确单位时不能回退成 1 元。
    const rawBudget=source.replace(/\s+/g,'')
    const abbreviated=/(?:预算|经费|费用|总价|人均|每人)[^,。;!?\d]{0,10}?(?:\d+(?:\.\d+)?|[一二两三四五六七八九十百]+)(?:万|千)[一二两三四五六七八九\d]+(?![零一二两三四五六七八九十百千万\d天晚人位个])/.test(rawBudget)
    const range=/(?:预算|经费|费用|总价|人均|每人)[^,。;!?\d]{0,10}\d+(?:\.\d+)?(?:万|千|[kK])?元?(?:到|至|~|—|–|-|或)\d/.test(t)
    const prices=[...t.matchAll(/(人均|每人|总价|费用|预算|经费)(?:预算)?(?:上限|约为|约|改为|改到|改成|调到|调整为|调整到|为|不超过|在|控制在|是|[:：]|¥|￥){0,5}(\d+(?:\.\d+)?)(万|千|[kK])?(?![\d.人名位间天个万千kK])/g)]
      .map(m=>({head:/人均|每人/.test(m[1]),value:Math.round(+m[2]*(m[3]==='万'?10000:m[3]?1000:1))}))
    const price=prices[0],different=prices.some(x=>x.head!==price.head||x.value!==price.value)
    const unclearBudget=abbreviated||range||different
    const perHead=!unclearBudget&&price?.head?String(price.value):''
    const budget=price&&!unclearBudget?(!price.head?price.value:adults!==''&&children!==''?price.value*(+adults + +children):''):''
    if(abbreviated||range)issues.push('预算有简写或区间，请确认金额和口径')
    if(different)issues.push('预算有多个说法（'+prices.map(x=>(x.head?'人均':'整团')+x.value+' 元').join('、')+'），请核对后填写')
    if(perHead)issues.push('原文为人均 '+perHead+' 元，将按最终人数换算整团预算，请核对')
    const positive=t.replace(/不要太赶/g,'轻松').replace(/(?:游船|坐船|摇橹船)(?:取消|不坐了|不去了)/g,'').replace(/(?:不想|无需|不需要|不要|不去|取消|不坐|不参加|避免)[^,。;、!?]{0,10}/g,'')
    const selected=prefs.filter((_,i)=>keywords[i].test(positive))
    const notes=source.split(/[,，。;；\n！!]/).map(s=>s.trim()).filter(s=>specialText(s)||/餐|清淡|接送|接驳|大巴|住宿|床房|标间|辣|少盐|不去|不要|不坐|不参加|不想|避免|取消|无需/.test(s)).join('，')
    const specified={
      name:!!name,date:!!m,days:days!==''||durationConflict,ordinal,adults:!!adult,children:!!child,total:!!total,
      allAdults:/全是成人|都是成人|无儿童/.test(t),budget:!!price||unclearBudget,room:/双床|标间|单人间|单间|单住/.test(t)
    }
    return {req:{name,date,days:String(days),adults:String(adults),children:String(children),budget:String(budget),perHead,budgetBasis:perHead?'head':'group',...(unclearBudget?{budgetUnclear:true}:{}),prefs:selected,room:/单人间|单间|单住/.test(t)?'1':'2',notes},issues,specified}
  }
  const people = r=>Number(r.adults)+Number(r.children)
  function syncBudget(r){
    if(r.budgetBasis==='head'){
      r.budget=r.perHead!==''&&r.adults!==''&&r.children!==''?String(Number(r.perHead)*people(r)):''
    }
    return r
  }
  function validate(r){
    let errs=[]
    if(!r.name.trim()||r.name.trim().length>20) errs.push('填写客户称呼（1–20 字）')
    if(!validDate(r.date)) errs.push('选择有效出发日期（2000–2099 年）')
    const int=(n,min,max)=>String(n).trim()!=='' && Number.isInteger(+n) && +n>=min && +n<=max
    if(!int(r.days,1,3)) errs.push('行程支持 1–3 天')
    if(!int(r.adults,1,60)||!int(r.children,0,60)||people(r)>60) errs.push(r.adults===''||r.children===''?'请补齐成人及儿童人数':'至少 1 名成人，总人数不超过 60，人数须为整数')
    if(r.budgetBasis==='head'&&(!int(r.perHead,1,9999999)||(r.adults!==''&&r.children!==''&&+r.budget!==+r.perHead*people(r)))) errs.push('请填人均预算正整数或切换为整团预算')
    if(r.budgetUnclear&&!r.budget)errs.push('请填写已核实的预算，或选择暂不设预算')
    if(r.budget!==''&&!int(r.budget,1,9999999)) errs.push('总预算须为正整数，不确定可留空')
    if(!['1','2'].includes(r.room)) errs.push('请选择房型')
    return errs
  }
  function title(r) {
    const theme=r.prefs.includes(prefs[6])?'企业团建':+r.children?'亲子研学':r.prefs.includes(prefs[3])?'考察交流':'休闲漫游'
    return '永联水乡 · '+theme+'之旅'
  }
  // 位置单位为模拟园区公里，时间单位为分钟。周日为 0。
  const sites=[
    // 名称, 类型, X, Y, 开始, 结束, 时长, 容量, 成人票, 儿童票, 室内, 闭馆日
    ['江南农耕园',0,2,2,540,990,90,45,68,35,false,[]],
    ['水韵非遗工坊',1,5,3,570,1020,75,24,88,65,true,[1]],
    ['南街画舫码头',2,4,1,600,990,50,20,60,30,false,[]],
    ['永联村史馆',3,1,1,540,990,70,60,25,10,true,[1]],
    ['田野亲子乐园',4,2,3,540,1050,80,36,48,68,false,[]],
    ['稻香湿地栈道',5,5,1,510,1050,60,60,0,0,false,[]],
    ['湖畔拓展营地',6,6,3,540,1020,95,60,100,70,false,[]],
    ['米香食育课堂',0,2,1,540,1020,70,36,58,48,true,[]],
    ['水乡文化展厅',3,3,1,540,1020,60,60,20,10,true,[]],
    ['乡创活字馆',1,4,4,540,1020,60,60,55,32,true,[2]],
    ['协作挑战馆',6,3,4,540,1020,75,60,85,65,true,[]],
    ['自然探索馆',4,1,3,540,1020,80,60,40,35,true,[]],
    ['江畔观景台',5,3,2,510,1080,50,60,0,0,false,[]],
    ['水街茶歇',-1,4,2,540,1050,50,60,28,20,true,[]]
  ].map(([name,tag,x,y,open,close,len,cap,a,c,indoor,off],id)=>({id,name,tag,x,y,open,close,len,cap,a,c,indoor,off}))
  const gate={name:'游客中心',x:0,y:0}, food={name:'午餐与休息',x:3,y:2}, hotel={name:'抵达酒店 · 自由活动，17:30 晚餐',x:2,y:1}
  const travel=(u,v)=>Math.ceil((Math.hypot(u.x-v.x,u.y-v.y)*3+5)/5)*5
  const clock = n=>pad(Math.floor(n/60))+':'+pad(n%60)
  function block(s,r,date,rain){
    if(s.tag>=0 && (r.notes||'').split(/[,，。；;\n]/).some(t=>{
      if(!/(不要|不去|不坐|不参加|不想|避免|取消|无需)/.test(t)||!keywords[s.tag].test(t))return false
      const which=t.match(/第\s*([一二两三\d]+)\s*天/)
      return !which||day(r.date,+cn(which[1])-1)===date
    }))return '备注已排除'
    if(s.cap<people(r)) return '限 '+s.cap+' 人'
    if(s.off.includes(new Date(date+'T00:00:00Z').getUTCDay())) return '当日闭馆'
    if(rain&&!s.indoor) return '雨天停开'
    return ''
  }
  function route(r,rain=false,manual=null,rebuildDay=-1){
    if(validate(r).length) throw Error('请先核对需求')
    const used=new Set(), covered=new Set(), days=[], slow=r.prefs.includes(prefs[7])
    // 单日重排不占用其他天的场次，最后按正常手工行程规则整团复算。
    const reserved=new Set(rebuildDay<0?[]:manual.filter((_,i)=>i!==rebuildDay).flat())
    let tickets=0, totalDrive=0
    for(let i=0;i<+r.days;i++){
      const date=day(r.date,i), visits=[], events=[]
      let prev=i?hotel:gate,time=540,drive=0
      const last=i===+r.days-1, target=last?gate:hotel
      events.push({name:i?'酒店集合出发':'游客中心集合出发',at:time,end:time,trip:0})
      function add(dest,at,end,name,extra={}){
        const trip=travel(prev,dest)
        if(time+trip>at) throw Error('车程与活动时间冲突')
        events.push({name,at,end,trip,...extra})
        time=end;prev=dest;drive+=trip
      }
      function slot(index,to,deadline){
        const options=sites.map(s=>{
          const at=Math.max(time+travel(prev,s),s.open), end=at+s.len
          const why=block(s,r,date,Array.isArray(rain)?rain.includes(date):rain)|| (used.has(s.id)||i===rebuildDay&&reserved.has(s.id)?'行程中已安排':end>s.close?'超出开放时段':end+travel(s,to)>deadline?'车程及体验时间不足':'')
          const tag=prefs[s.tag], rank=r.prefs.indexOf(tag)
          const score=(rank>=0&&!covered.has(tag)?2000-100*rank:0)+(rank>=0?25:0)+(s.tag===4 && +r.children?18:0) - (at-time) - travel(s,to) - (covered.has(tag)?28:0) - s.id/100
          return {s,at,end,why,score}
        }).sort((a,b)=>b.score-a.score)
        let pick
        if(manual&&i!==rebuildDay){
          const id=manual[i]?.[index]
          if(id==null) return
          pick=options.find(o=>o.s.id===id)
          if(!pick||pick.why) throw Error((pick?.s.name||'资源')+' · '+(pick?.why||'无效资源'))
        } else pick=options.find(o=>!o.why)
        if(!pick) return
        const {s,at,end}=pick
        const cost=s.a*+r.adults+s.c*+r.children
        tickets+=cost;used.add(s.id);covered.add(prefs[s.tag])
        add(s,at,end,s.name,{site:s.id,tag:prefs[s.tag]||'自由体验',cost,index})
        visits.push(s.id)
      }
      slot(0,food,705)
      add(food,705,780,food.name)
      slot(1,target,1050)
      if(!slow) slot(2,target,1050)
      const back=time+travel(prev,target)
      add(target,back,back,last?'返回游客中心 · 散团':hotel.name)
      totalDrive+=drive
      days.push({date,events,visits,drive})
    }
    const unmet=r.prefs.filter(x=>x!==prefs[7]&&!covered.has(x))
    return {days,tickets,totalDrive,unmet,ids:days.map(d=>d.visits), count:used.size}
  }
  const cats=['交通','住宿','餐饮','景点体验']
  // 每项供应商的单位价（景点为原价百分比）和可售人数或房间数
  const vendors=[
    [['港城旅行车队',880,19],['江南旅运',1360,39],['水乡大巴',1880,60]],
    [['稻香庭院',320,10],['江畔假日酒店',380,32],['云里度假村',460,60]],
    [['田园小厨',58,24],['水乡人家',68,60],['禾宴餐厅',82,60]],
    [['园区联票中心',95,60],['景点直采',100,60],['研学合作社',90,16]]
  ]
  function pricing(r,plan,custom={}){
    const n=people(r), d=+r.days, rooms=d===1?0:Math.ceil(n/+r.room)
    const qty=[d,rooms*(d-1),n*(2*d-1),plan.tickets]
    return vendors.map((arr,k)=>arr.map(([name,price,cap],j)=>{
      const val=custom[k+'-'+j] ?? price
      const reason=(k===1?rooms:n)>cap ? '最多 '+cap+(k===1?' 间':' 人'):''
      const unit=['元 / 车天','元 / 间夜','元 / 人餐','% 票面价'][k]
      const amount=Math.round(qty[k]*Number(val)*(k===3?1:100))
      return {name,cap,unit,val,qty:qty[k],reason,amount,j,k}
    }))
  }
  function cheapest(groups){
    return groups.map(g=>g.filter(x=>!x.reason).sort((a,b)=>a.amount-b.amount)[0]?.j??-1)
  }
  function quote(r,plan,custom,selected,rate){
    const groups=pricing(r,plan,custom)
    const rows=groups.map((g,k)=>{
      const x=g[selected[k]]
      if(!x || (x.qty && x.reason)) throw Error(cats[k]+'供应量不足，请重选')
      if(!Number.isInteger(+x.val)||+x.val<=0||+x.val>(k===3?100:99999)) throw Error('单价须为正整数，折扣不超过 100%')
      return x
    })
    if(rate===''||!Number.isInteger(+rate)||+rate<0||+rate>100) throw Error('服务费率为 0–100 的整数')
    const cost=rows.reduce((s,x)=>s+x.amount,0), fee=Math.round(cost*rate/100), total=cost+fee
    return {groups,rows,cost,fee,total,each:Math.round(total/people(r)),diff:r.budget?total-r.budget*100:null}
  }
  function mockRoster(r){
    const names='林周陈顾苏沈唐何许金江罗叶萧傅赵孟刘夏白'
    return Array.from({length:people(r)},(_,i)=>({name:names[i%names.length]+['小雨','乐乐','小舟','云朵','青禾','星星','小鹿','小溪','小松'][(i+Math.floor(i/names.length))%9],kind:i<+r.adults?'成人':'儿童',contact:'YL-'+pad(i+1),room:''}))
  }
  function assign(rows,r){
    const adults=rows.filter(x=>x.kind==='成人'), kids=rows.filter(x=>x.kind==='儿童')
    const list=[]
    for(const a of adults){list.push(a);if(kids.length)list.push(kids.shift())}
    list.push(...kids)
    return rows.map(x=>({...x,room:+r.days===1?'':String(201+Math.floor(list.indexOf(x)/+r.room))}))
  }
  function readRows(raw){
    return raw.trim().split(/\r?\n/).filter(x=>x.trim()).map(s=>{
      const [name='',kind='',contact='',room='']=s.split(/[，,\t]/).map(x=>x.trim())
      return {name,kind,contact,room}
    })
  }
  function rosterIssues(rows,r){
    const errors=[]
    if(rows.length!==people(r)||rows.filter(x=>x.kind==='成人').length!==+r.adults||rows.filter(x=>x.kind==='儿童').length!==+r.children) errors.push('名单应有 '+r.adults+' 名成人、'+r.children+' 名儿童')
    const seen=new Set(), rooms=new Map()
    rows.forEach((x,i)=>{
      if(!x.name.trim()||!x.contact.trim()||!['成人','儿童'].includes(x.kind)) errors.push('第 '+(i+1)+' 行缺少姓名、人员类型或联络代号')
      const contact=x.contact.normalize('NFKC').trim().toUpperCase()
      if(seen.has(contact)) errors.push('联络代号重复 '+x.contact)
      seen.add(contact)
      if(+r.days>1){
        const id=x.room.trim()
        if(!id){errors.push('第 '+(i+1)+' 行未分房');return}
        if(!rooms.has(id)) rooms.set(id,[])
        rooms.get(id).push(x)
      }
    })
    for(const [id,members] of rooms){
      if(members.length>+r.room) errors.push(id+' 房超员')
      if(!members.some(x=>x.kind==='成人')) errors.push(id+' 房儿童须有同房成人，请调整房型或名单')
    }
    if(rooms.size>Math.ceil(people(r)/+r.room)) errors.push('房间数超过报价，请调整分房')
    return errors
  }
  function cents(str){
    const val=String(str).trim()
    if(!/^\d{1,7}(\.\d{1,2})?$/.test(val)||+val<=0) throw Error('请填写大于 0 的金额，最多 7 位整数、2 位小数')
    return Math.round(Number(val)*100)
  }
  const serial=s=>String(s).normalize('NFKC').replace(/[\s-]/g,'').toUpperCase()
  function checkEntry(entry,entries,ignore=-1){
    const errors=[]
    if(!cats[entry.cat]||!entry.vendor.trim()||!validDate(entry.date)) errors.push('请填写类别、供应方和有效日期')
    if(!Number.isSafeInteger(entry.cost)||entry.cost<=0||!Number.isSafeInteger(entry.bill)||entry.bill<0) errors.push('费用或票面金额无效')
    if(entry.no.trim()&&!/^[A-Z0-9]{3,32}$/.test(serial(entry.no))) errors.push('票号需为 3–32 位字母或数字')
    const hashes=new Set()
    for(const f of entry.files){
      if(hashes.has(f.hash)) errors.push('本次附件重复')
      hashes.add(f.hash)
    }
    entries.forEach((x,i)=>{
      if(i===ignore) return
      if(serial(entry.no)&&serial(x.no)===serial(entry.no)) errors.push('票号与第 '+(i+1)+' 笔重复')
      if(x.files.some(f=>hashes.has(f.hash))) errors.push('附件与第 '+(i+1)+' 笔内容重复')
    })
    return errors
  }
  function reconciliation(entries,q){
    const rows=q.rows.map(x=>({budget:x.amount,cost:0,bill:0}))
    const issues=entries.map((e,i)=>{
      const row=rows[e.cat]
      row.cost+=e.cost
      row.bill+=e.bill
      const problems=checkEntry(e,entries,i)
      if(!serial(e.no)) problems.push('缺票号')
      if(!e.files.length) problems.push('缺附件')
      if(e.cost!==e.bill) problems.push('票款不符')
      const normal=v=>v.normalize('NFKC').replace(/\s+/g,'').toUpperCase()
      if(!(e.checked&&e.note?.trim())&&entries.some((x,j)=>j<i&&x.date===e.date&&normal(x.vendor)===normal(e.vendor)&&x.cost===e.cost)) problems.push('同日同商同额，待核实')
      if(q.bases&&e.basis!==q.bases[e.cat])problems.push(e.basis?'报价条件已变，待复核':'原报价版本不明，待复核')
      return problems
    })
    const cost=rows.reduce((a,x)=>a+x.cost,0),bill=rows.reduce((a,x)=>a+x.bill,0)
    const missing=rows.map((x,k)=>x.budget&&!x.cost?cats[k]:'').filter(Boolean)
    const gaps=entries.map(x=>x.cost-x.bill)
    const short=gaps.reduce((s,n)=>s+Math.max(n,0),0),excess=gaps.reduce((s,n)=>s-Math.min(n,0),0)
    return {rows,cost,bill,margin:q.total-cost,issues,missing,gaps,short,excess,ok:entries.length>0&&!missing.length&&issues.every(x=>!x.length)}
  }
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  function csv(rows){
    return '\ufeff'+rows.map(row=>row.map(v=>{
      const s=String(v??'')
      return '"'+(typeof v==='string'&&/^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'
    }).join(',')).join('\r\n')
  }
  const encode=s=>new TextEncoder().encode(s)
  const table=Array.from({length:256},(_,k)=>{
    for(let i=0;i<8;i++) k=(k&1)?0xedb88320^(k>>>1):k>>>1
    return k>>>0
  })
  function crc32(bytes){
    let crc=-1
    for(const b of bytes) crc=(crc>>>8)^table[(crc^b)&255]
    return (crc^-1)>>>0
  }
  // UTF-8 ZIP Store，文件名由应用生成，无需依赖在线压缩库。
  function zip(files,confirmedAt){
    const content=[],central=[]
    // 已确认的出团包用同一版的 UTC 确认时刻，保证改文件名、跨分钟重下后仍可逐字节核对。
    const now=new Date()
    const stamp=confirmedAt?new Date(confirmedAt):new Date(now.getTime()-now.getTimezoneOffset()*60000)
    const time=(stamp.getUTCHours()<<11)|(stamp.getUTCMinutes()<<5)|(stamp.getUTCSeconds()>>1)
    const date=((stamp.getUTCFullYear()-1980)<<9)|((stamp.getUTCMonth()+1)<<5)|stamp.getUTCDate()
    let offset=0,size=0
    for(const [path,raw] of files){
      const name=encode(path), data=typeof raw==='string'?encode(raw):raw
      const l=new Uint8Array(30+name.length), d=new DataView(l.buffer)
      d.setUint32(0,0x04034b50,true); d.setUint16(4,20,true);d.setUint16(6,0x800,true)
      d.setUint16(10,time,true);d.setUint16(12,date,true)
      d.setUint32(14,crc32(data),true);d.setUint32(18,data.length,true);d.setUint32(22,data.length,true)
      d.setUint16(26,name.length,true);l.set(name,30)
      const c=new Uint8Array(46+name.length), v=new DataView(c.buffer)
      v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);c.set(l.subarray(4,30),6)
      v.setUint32(42,offset,true);c.set(name,46)
      content.push(l,data);central.push(c);offset+=l.length+data.length;size+=c.length
    }
    const end=new Uint8Array(22),d=new DataView(end.buffer)
    d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true)
    d.setUint32(12,size,true);d.setUint32(16,offset,true)
    return new Blob([...content,...central,end],{type:'application/zip'})
  }
  return {samples,prefs,day,validDate,parse,specialText,people,syncBudget,validate,title,sites,travel,clock,block,route,cats,vendors,pricing,cheapest,quote,mockRoster,assign,readRows,rosterIssues,cents,serial,checkEntry,reconciliation,escape,csv,zip,crc32,encode}
})
