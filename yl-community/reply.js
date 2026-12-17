// 签收以 crossReviews 中的位置区分轮次。同一分钟撤销再签收也不继承旧回告。
(function (root) {
  'use strict';
  const node=typeof module!=='undefined' && module.exports;
  const C=node?require('./core.js'):root.Community;
  const retryMinutes=[15,30,60];
  const review=x=>x?.log.find(e=>e.action==='复查归档');
  const same=(x,r)=>x.type===r.order.type && C.position(x.area+x.spot)===C.position(r.order.point);
  const multi=r=>r.active.kind==='同一事件多报';
  function check(ok,reason) { if (!ok) throw Error(reason); }
  function obstacle(r,x,owners) {
    if (!x || !same(x,r)) return '点位或类别不符';
    if (multi(r)) return x===r.old?'':'同一事件请核对原单，若有误先撤销关联';
    if (x===r.old) return r.active.kind==='整改后复发'?'原单已在本次发现前归档':'原单处理的是另一部位';
    if (x.at<r.active.found) return '巡查发现早于本次凭条，请另查本轮记录';
    if (owners.has(x.id)) return '已由 '+owners.get(x.id)+' 选用，请先核对是否同一事件';
    return '';
  }
  // 跨台账事件和回告日志各自只追加。crossCount 保存当时可见的交接进度。
  function ledger(db) {
    const cross=db.crossReviews||[], records=db.replyLog===undefined?[]:db.replyLog;
    check(Array.isArray(records),'追办记录格式异常');
    const orders=new Map(db.orders.map(x=>[x.id,x])), patrols=new Map(db.cases.map(x=>[x.id,x]));
    const open=new Map(), active=new Map(), owners=new Map();
    let cursor=0, time=-Infinity;
    function advance(to) {
      check(Number.isSafeInteger(to) && to>=cursor && to<=cross.length,'交接轮次异常');
      while (cursor<to) {
        const e=cross[cursor++];
        check(e.at>=time,'交接与回告时间倒置');
        if (e.action==='交接') active.set(e.id,e);
        if (e.action==='签收') {
          open.set(e.id,{id:e.id,sign:cursor,signed:e,active:active.get(e.id),order:orders.get(e.id),
            old:patrols.get(e.patrol),log:[],attempts:[],ticket:null});
        }
        if (e.action==='撤销') {
          const r=open.get(e.id);
          if (r?.ticket && !multi(r)) owners.delete(r.ticket.id);
          open.delete(e.id);
          active.delete(e.id);
        }
      }
    }
    function apply(e) {
      advance(e.crossCount);
      const r=open.get(e.id);
      check(r && e.sign===r.sign && e.step===r.log.length,'签收轮次已变或重复提交，请重开追办单');
      check(Number.isSafeInteger(e.at) && e.at>=time && e.at>=cross[cursor-1].at && e.at<=db.now,'追办时间异常');
      check(typeof e.note==='string' && e.note && e.note.trim()===e.note && e.note.length<=200,'请填写本次依据，最多 200 字');
      const x=patrols.get(e.patrol), last=r.attempts.at(-1);
      check(x && x.log[0].at<=e.at,'巡查编号或登记时间不符');
      const binding=['选定巡查','转建巡查'].includes(e.action);
      check(e.role===(binding || e.action==='解除选单'?r.signed.role:'回告岗'),'经办岗不符');
      if (e.action!=='未接通') check(e.due===undefined,'非重试记录不能写入预约');
      if (binding) {
        check(!r.ticket,'请先解除原选单');
        const reason=obstacle(r,x,owners);
        check(!reason,reason);
        if (e.action==='转建巡查') check(!multi(r) && x.reporter==='主管转录' && x.at===r.active.found &&
          x.log[0].at===e.at && x.text===e.note,'转建依据与巡查记录不符');
        r.ticket=x;
        if (!multi(r)) owners.set(x.id,r.id);
      } else {
        check(r.ticket===x,'请先选定本轮巡查单');
        if (e.action==='解除选单') {
          check(!last,'请先撤回本轮回执再改选');
          if (!multi(r)) owners.delete(x.id);
          r.ticket=null;
        } else {
          const proof=review(x);
          check(proof && proof.at>=r.active.found && proof.at<=e.at,'须先完成本轮复查归档，整改反馈不能用于回告');
          if (e.action==='撤回回执') {
            check(last,'没有可撤回的回执');
            r.attempts.pop();
          } else {
            check(last?.action!=='确认收到','已登记收到，请勿重复提交');
            check(['未接通','确认收到'].includes(e.action),'请核实回告结果');
            if (e.action==='未接通') {
              check(!last || last.due<=e.at,'尚未到重试时间，不能重复预约');
              check(Number.isSafeInteger(e.due) && retryMinutes.includes(e.due-e.at) &&
                e.due<=C.parse('2099-12-29 23:59'),'重试间隔或时间超出范围');
            }
            r.attempts.push(e);
          }
        }
      }
      time=e.at;
      r.log.push(e);
    }
    for (const e of records) apply(e);
    advance(cross.length);
    return {open,owners,patrols,apply};
  }
  function rows(db,detailId) {
    const {open,owners}=ledger(db);
    return [...open.values()].map(r=>{
      const x=r.ticket, last=r.attempts.at(-1), due=last?.due, done=last?.action==='确认收到';
      const proof=review(x);
      const state=!x?'待选单':!proof?(x.state==='关联上报'?'需改选':x.state):
        done?'已收到':!due?'待回告':due<=db.now?'到时重试':'待重试';
      const owner=done?'':!x || state==='需改选'?r.signed.role:proof?'回告岗':C.receiver(x);
      const peers=detailId===r.id && !x && !multi(r)?[...open.values()].filter(q=>
        q!==r && !q.ticket && !multi(q) && same(r.old,q)):[];
      const options=detailId===r.id && !x?db.cases.filter(p=>same(p,r)).map(p=>{
        const reason=p.state==='关联上报'?'已随其他工单办理':obstacle(r,p,owners);
        // 同点同类同时满足多个发现时间时把冲突摆出来，不替人判定物品和楼层。
        const other=reason?null:peers.find(q=>p!==q.old && p.at>=q.active.found);
        return {x:p,reason,other:other?.order};
      }):[];
      return {...r,options,proof,state,owner,due,done,last,multi:multi(r)};
    }).sort((a,b)=>Number(a.done)-Number(b.done) ||
      (a.due??Infinity)-(b.due??Infinity) || a.signed.at-b.signed.at || a.sign-b.sign);
  }
  function record(db,id,f) {
    check(f.confirm===true,'请人工核对本次依据');
    const {open,apply,patrols}=ledger(db), r=open.get(id);
    check(r && r.sign===f.sign && r.log.length===f.step,'签收轮次已变或重复提交，请重开追办单');
    const note=String(f.note??'').trim(), action=f.action;
    let x=r.ticket;
    if (action==='选定巡查') {
      x=patrols.get(f.patrol);
      check(x && x.state!=='关联上报','请选可独立办理的巡查单');
    }
    if (action==='转建巡查') {
      // 先演算，校验通过后才一起提交新单和追办记录。
      x=C.report({now:db.now,cases:db.cases.slice()},{area:r.old.area,spot:r.old.spot,
        type:r.order.type,at:C.fmt(r.active.found),text:note,source:'现场上报',reporter:'主管转录'});
      patrols.set(x.id,x);
    }
    const role=['选定巡查','转建巡查','解除选单'].includes(action)?r.signed.role:'回告岗';
    const e={id,sign:f.sign,step:f.step,crossCount:db.crossReviews.length,at:db.now,action,role,note,patrol:x?.id};
    if (action==='未接通') e.due=db.now+Number(f.minutes);
    apply(e);
    if (action==='转建巡查') db.cases.unshift(x);
    (db.replyLog??=[]).push(e);
    return e;
  }
  const api={rows,record,retryMinutes,validate:db=>{ledger(db);}};
  if (node) module.exports=api;
  else root.CommunityReply=api;
})(globalThis);
