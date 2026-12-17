const W=require('../core.js');
const demo=require('../demo.js');
// 两个不同费率的来源，兑付在下一周期，便于复现跨周期重算。
module.exports=function credits() {
  let db=demo();
  db.logs=[];db.shifts=[];db.people=db.people.filter(p=>p.id===22);
  for(const [date,site,role] of [['2026-12-14','生鲜门店','理货补货'],['2026-12-15','中央厨房','配餐打包']]){
    const row={date,start:'08:00',end:'12:00'};
    db=W.change(db,{type:'demand',...row,site,role,count:1});
    const id=db.serial;
    db=W.change(db,{type:'assign',id,pids:[22]});
    db=W.change(db,{type:'work',...row,pid:22,shiftId:id,rest:0,bank:60});
  }
  return W.change(db,{type:'leave',date:'2026-12-17',pid:22,start:'08:00',end:'09:00'});
};
