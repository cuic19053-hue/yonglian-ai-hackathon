(function(){
'use strict'
const {clock,grades,weathers,themes,taskFor}=TourCore
const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const range=(from,to)=>clock(from)+'–'+clock(to)
function rotation(data,r) {
  const site=id=>data.sites.find(s=>s.id===id)
  const span=r.groups.length
  const shared=(start,end,body)=>'<tr class="shared"><th>'+range(start,end)+'</th><td colspan="'+span+'">'+body+'</td></tr>'
  return '<div class="table-wrap"><table><thead><tr><th>时段</th>'+r.groups.map(g=>'<th>'+g.name+' 组 · '+g.size+' 人</th>').join('')+'</tr></thead><tbody>'+
    shared(r.start,r.start+10,'出入口集合点名，分发材料，说明边界与集合信号')+
    r.rounds.map((slot,i)=>
      shared(slot.depart,slot.begin,'转场 '+slot.travel+' 分钟'+(slot.wait?'，等候开放 '+slot.wait+' 分钟':''))+
      '<tr><th>'+range(slot.begin,slot.finish)+'</th>'+r.groups.map(g=>{
        const v=g.visits[i],s=site(v.id)
        return '<td><strong>'+esc(s.name)+'</strong><small>'+esc(s.room)+' · '+g.size+'/'+s.capacity+' 人</small><small>来程 '+v.meters+' m，步行 '+v.walk+' 分钟</small></td>'
      }).join('')+'</tr>'+(slot.rest?shared(slot.finish,slot.finish+slot.rest,'原地附近休整、补水和清点人数，休息点待核验'):'')
    ).join('')+
    '<tr class="shared"><th>'+range(r.rounds.at(-1).finish,r.returnAt)+'</th>'+r.groups.map(g=>'<td>回出入口 '+g.back+' 分钟</td>').join('')+'</tr>'+
    shared(r.returnAt,r.finish,'各组展示成果、互评，清点人数与物资后离园')+
    '</tbody></table></div>'
}
function card(data,r,id,i,rainOnly=false) {
  const s=data.sites.find(s=>s.id===id),t=taskFor(s,data,r)
  return '<section class="task"><h3>任务卡 '+(rainOnly?'雨备 ':'')+(i+1)+'　'+esc(s.name)+' · '+esc(t.title)+'</h3><p>'+esc(s.room)+'　基础活动 '+s.duration+' 分钟　每生 '+s.cost+' 元　容量 '+s.capacity+' 人　'+s.open+'–'+s.close+'</p>'+
    '<p><b>准备材料</b>　'+esc(t.materials)+'</p><p><b>探究步骤</b>　'+esc(t.activity)+'</p><p><b>学段要求</b>　'+esc(t.level)+'</p><p><b>创意练习</b>　'+esc(t.extension)+'</p><p><b>评价与提醒</b>　'+esc(t.check)+'</p>'+
    '<p class="write">组别 ______　记录员 ______　我们的发现 __________________________________</p></section>'
}
function content(data,r,confirmed,rain,illustration='') {
  const f=data.input,siteName=id=>esc(data.sites.find(s=>s.id===id).name)
  return '<article class="lesson"><h2>永联研学 · '+esc(r.history.title)+'</h2>'+
    '<p class="stamp">'+(confirmed?'已人工审阅':'待人工审阅')+' ｜ 合成示例 · 须现场核验，不代表已预约。分区名称参考园区模型。</p>'+
    '<p>'+grades[f.grade]+'　'+f.count+' 人　'+weathers[f.weather]+'　'+range(r.start,r.finish)+'　共 '+(r.finish-r.start)+' 分钟（上限 '+f.duration+' 分钟）</p>'+
    '<p><b>学习目标</b>　围绕'+r.covered.map(i=>themes[i]).join('、').concat(r.covered.length?'':'可用场地的探究活动')+'，完成各站观察记录，回到集合点展示一项有证据的发现。</p>'+
    '<p><b>参考案例</b>　'+esc(r.history.title)+'（合成）　'+esc(r.history.note)+'</p>'+
    '<p><b>贯穿活动</b>　'+esc(r.idea.title)+'　'+esc(r.idea.source)+'　另备'+esc(r.idea.materials)+'。</p>'+
    '<p><b>活动费用</b>　'+r.fee+' 元/人 × '+f.count+' 人 = '+(r.fee*f.count)+' 元。人均上限 '+f.budget+' 元，不含交通、餐饮、师资与保险。</p>'+
    illustration+'<h3>分组与执行顺序</h3><p>每组落实带队老师与记录员，场地老师按卡指导。提前到达的组在指定点等候，短课余时用于记录。每轮结束清点人数，再按表转场。</p>'+
    r.groups.map(g=>'<p><b>'+g.name+' 组 · '+g.size+' 人</b>　出入口 → '+g.visits.map(v=>siteName(v.id)).join(' → ')+' → 出入口　约 '+g.meters+' m</p>').join('')+
    rotation(data,r)+'<p>步行按 '+r.speed+' 米/分钟模拟，按本轮最慢组预留转场。请在出发前核实各场地接待能力、人员配比、步行通道及无障碍条件。</p>'+
    '<h3>天气与安全预案</h3><p>核验预约、天气、监护安排、过敏信息与应急联系人。遇异常停止活动，带队老师清点人数，遵从园方疏散和暂停通知。</p>'+
    (rain?(rain.result.ok?'<p>雨天可改用以下备选，采用前须重新审阅并确认遮蔽通道。'+(rain.released?'须解除 '+rain.removed.map(x=>'第 '+x.round+' 轮「'+siteName(x.id)+'」').join('、')+' 的锁定。':'')+'人均 '+rain.result.fee+' 元。</p>'+rotation(rain.data,rain.result):'<p>暂无可行雨案，暂停或改期。'+esc(rain.result.errors.join(' '))+'</p>'):'<p>按雨天方案执行。须核实全部遮蔽场地及通行条件，不具备条件则改期。</p>')+
    '<h3>分站任务卡</h3><p>按 A 组顺序编号，各组按照表中站名取卡。建议每组打印一套。</p>'+
    r.order.map((id,i)=>card(data,r,id,i)).join('')+
    (rain?.result.ok?rain.result.order.map((id,i)=>r.order.includes(id)?'':card(rain.data,rain.result,id,i,true)).join(''):'')+'</article>'
}
const css=`
*{box-sizing:border-box}figure{margin:24px 0 0;break-inside:avoid}figcaption{font-size:13px;color:#396454}.park{width:100%;display:block;border-radius:10px;margin-bottom:7px}body{font:15px/1.7 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;background:#f2f6f5;color:#213b34;margin:0}article{background:white;max-width:1120px;padding:36px;margin:24px auto}h2,h3,b{color:#09664f}h2{font-size:26px;margin-top:0}h3{margin:1.5em 0 .4em}p{margin:.45em 0}.stamp{color:#905300}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #a9c2b8;padding:7px;min-width:105px}th{white-space:nowrap;text-align:left}thead,.shared{background:#edf6f3}.table-wrap{overflow:auto}small{display:block;font-size:12px}.task{margin:22px 0;border:1px dashed #729d8e;border-radius:10px;padding:18px;break-inside:avoid}.task h3{margin:0}.write{padding:14px 0;overflow-wrap:anywhere}tr{break-inside:avoid}h3{break-after:avoid}@media(max-width:600px){article{padding:18px;margin:0}}@page{margin:12mm;size:A4 landscape}@media print{.park{max-height:76mm;width:100%}figure{margin:14px 0}figure+h3{break-before:page;margin-top:0}body,article{background:white;padding:0;margin:0;font-size:12px}table,small{font-size:10px}td,th{min-width:0}.table-wrap{overflow:visible}.task{margin:12px 0}}`
function html(data,r,rain) {
  const figure='<figure>'+window.TourMap.scene(data,r,0,true)+'<figcaption>A 组路线示意图 · 双向箭头表示往返，其他组按下方轮换表执行。步道须现场确认。</figcaption></figure>'
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>永联研学执行教案</title><style>'+css+'</style></head><body>'+content(data,r,true,rain,figure)+'</body></html>'
}
window.Lesson={rotation,card,content,html,esc,range}
})()
