// 同一批合成对照。只在直接运行此脚本时将逐例证据输出到标准输出。
import C from '../core.js';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export function sample() {
  const db=C.seed();
  const csv=readFileSync(new URL('../演练样例/06_跨台账复查.csv',import.meta.url),'utf8');
  C.ingest(db,csv,'06_跨台账复查.csv');
  return db;
}

export function secondCycle(db) {
  const p=C.report(db,{area:'永和苑',spot:'6号楼二单元',type:'楼道堆物',text:'第二轮旧家具',
    source:'现场上报',at:C.fmt(db.now)});
  db.now++;
  C.change(db,p.id,{action:'指派',team:'楼宇组',due:C.fmt(db.now+60),note:'安排清运'});
  db.now+=12;
  C.change(db,p.id,{action:'提交整改',note:'移走家具'});
  db.now+=6;
  C.change(db,p.id,{action:'复查归档',note:'已清空',confirm:true});
  db.now+=5;
  C.ingest(db,C.csv([C.columns,['Z2',C.fmt(db.now),'永和苑６号楼 二单元','楼道堆物','待派单',
    C.fmt(db.now),'第二轮整改前发现']]),'多轮模拟.csv');
  return p;
}

export function comparison() {
  const db=sample();
  const incoming=(id,at,site,type,text)=>[id,at,site,type,'待派单',at,text];
  const stair='永和苑6号楼二单元', board='邻里中心西侧宣传栏';
  C.ingest(db,C.csv([C.columns,
    incoming('CHK-1','2026-12-14 21:00',stair,'楼道堆物','复查同分钟，无先后'),
    incoming('CHK-2','2026-12-14 21:00',stair,'楼道堆物','已有回执，未复查'),
    incoming('CHK-3','2026-12-15 08:10',board,'张贴广告','跨日转录，原处广告'),
    incoming('CHK-4','2026-12-14 09:30',board,'张贴广告','同一宣传栏另一侧的新海报')
  ]),'边界对照.csv');
  db.now=C.parse('2026-12-31 23:35');
  const p=C.report(db,{area:'锦溪苑',spot:'北侧自行车棚',type:'乱停车',text:'入口被占',
    source:'现场上报',at:C.fmt(db.now)});
  C.change(db,p.id,{action:'指派',team:'秩序二组',due:C.fmt(db.now+60),note:'清理入口'});
  db.now+=20;
  C.change(db,p.id,{action:'提交整改',note:'清运完毕'});
  db.now+=10;
  C.change(db,p.id,{action:'复查归档',note:'入口通畅',confirm:true});
  db.now+=10;
  C.ingest(db,C.csv([C.columns,incoming('YEAR',C.fmt(db.now),'锦溪苑北侧自行车棚','乱停车','跨年后又有车停入')]),'跨年.csv');
  // 标签按模拟事实给定，不用核对函数反推。每行都是独立的一对。
  const labels=[
    ['FK-01','2026-12-14 19:40','同一部位','同一事件多报'],
    ['FK-02','2026-12-14 20:15','同一部位','整改后复发'],
    ['FK-03',null,'未核实','待补证'],
    ['FK-04','2026-12-15 09:05','不同部位','独立事件'],
    ['CHK-1','2026-12-14 20:07','同一部位','待补证'],
    ['CHK-2','2026-12-14 20:00','同一部位','待补证'],
    ['CHK-3','2026-12-14 08:00','同一部位','同一事件多报'],
    ['YEAR','2027-01-01 00:06','同一部位','整改后复发'],
    ['CHK-4','2026-12-14 08:12','不同部位','独立事件']
  ];
  const rows=C.crossRows(db);
  return labels.map(([id,time,subject,label])=>{
    const {order,matches}=rows.find(r=>r.order.id===id);
    const p=matches[0], e=C.crossEvidence(order,p,time?C.parse(time):null,subject,matches);
    return {id,patrol:p.id,site:order.point,registered:C.fmt(p.log[0].at),fixed:C.fmt(e.fixed.at),
      passed:C.fmt(e.closed.at),found:time,accepted:C.fmt(order.at),gap:e.gap,subject,label,
      window:e.baseline,result:e.kind,reason:e.why,role:e.role};
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(comparison(),null,2));
