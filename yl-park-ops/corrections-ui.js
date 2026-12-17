'use strict';
// 在复核交接原有对话框内工作，文件始终留在当前浏览器。
const CorrectionUI=(()=>{
  const C=ParkCorrections;
  const diff=n=>n<0?'−'+yuan(-n):n>0?'+'+yuan(n):yuan(0);
  const action=(id,text,kind='outline')=>`<button type="button" id="${id}" class="${kind}">${text}</button>`;
  function history(){
    const list=db.correctionHistory||[];
    if(!list.length)return '<p class="muted">本机还未确认过更正。</p>';
    return `<details class="adjustHistory"><summary>本机模拟接收 · ${list.length} 次</summary>
      ${list.map(h=>`<div><b>${esc(h.id)} · ${h.affected} 行 · ${diff(h.delta)}</b>
        <small>${esc(h.time)}　${esc(h.user)}　${yuan(h.before)} → ${yuan(h.after)}</small>
        <small>${h.lines.map(([line,basis,v,d])=>'第 '+line+' 行 v'+basis+' → v'+v+' '+diff(d)).join(' · ')}</small>
        <small>目标表摘要前 12 位　${esc(h.hash.slice(0,12))}</small></div>`).join('')}</details>`;
  }
  // 读取期间锁定当前选择，关闭、切页或换档后忽略晚到的结果。
  async function run(job,done){
    const form=$('#dlg'),submit=form.querySelector('[type=submit]'),snapshot=db;
    if(submit.disabled)return;
    const controls=[submit,...form.querySelectorAll('input,select')];
    controls.forEach(el=>el.disabled=true);
    try{
      ensureFresh();
      const result=await job();
      if(!form.isConnected||!modal.open)return;
      ensureFresh();P.requireThat(db===snapshot,'台账已变化，请重新核验');
      done(result);
    }catch(e){
      if(form.isConnected&&modal.open)fail(e);
    }finally{
      if(form.isConnected)controls.forEach(el=>el.disabled=false);
    }
  }

  function start(){
    dialog('更正清单 · 接收方核验',`
      <div class="adjustEntry"><span>手头有旧表，只接收变动行</span>${action('makeChange','经办人出具')}</div>
      <label>已使用的交接 CSV 原件或上次覆盖表
        <input required type="file" id="basisCSV" accept=".csv"></label>
      <label>经办人从同一原交接单出具的更正包
        <input required type="file" id="changeJSON" accept=".json"></label>
      ${note('先确认来源及生成时点。核验会记住已见版本，确认接收后才记本机补正。请勿用另存、删行或排序过的表。')}
      <p class="muted">只用合成或获准脱敏文件。首次以所选文件为已用基准，后续逐行取该文件和本机已确认的较新版本。所有操作均不写入账务。</p>
      ${history()}`,'核验并试算',()=>{
        const file=$('#basisCSV').files[0],packet=$('#changeJSON').files[0];
        P.requireThat(file&&file.size<=36000000&&packet&&packet.size<=8000000,'请选择有效的 CSV 与更正包，文件过大请改用整表流程');
        run(async()=>{
          const csv=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
          return C.preview(db,csv,await packet.text());
        },plan=>{
          P.requireThat(storage==='local','浏览器无法稳定保留防重记录，请回原存档核对');
          commit(d=>ParkExchange.remember(d,plan.view.ref));
          result(plan);
        });
      },'medium adjust');
    $('#makeChange').onclick=()=>source();
  }

  function source(id){
    const index=P.sheetIndex(db);
    const list=db.exports.map(r=>P.inspectSheet(db,r.id,index)).filter(v=>v.changed);
    const choices=list.map(v=>[v.record.id,v.record.id+' · '+v.record.receiver+' · '+v.changed+'/'+v.record.count+' 行变动 · '+(v.complete?'可出具':'待复核交接')]);
    dialog('更正清单 · 经办人出具',`
      ${note('按下游手头的原交接单号选择。只有最新版本全部复核并重新交接后才能出具。未完成前请通知原接收方停用旧表。','warn')}
      ${list.length?'<label>原交接单（含已换版记录）'+select('correctionRoot',choices,id||choices[0][0],'原交接单')+'</label>':'<p>还没有发生变动的交接单。先双人复核并交接，再对原订单登记退款。</p>'}
      <div id="rootHint"></div>
      <div class="between wrap">${action('backReceive','接收方核验','link')}${btn('history','交接记录','history','link')}</div>`,
      list.length?'预览差异':'',()=>{
        const root=$('#correctionRoot').value;
        run(async()=>{
          const packet=await C.issue(db,root);
          const original=db.exports.find(r=>r.id===root);
          const csv=P.csv(P.handoverRows(original));
          // 经办侧按原交接单展示累计变动，与接收端本机是否确认过无关。
          const plan=await C.preview({orders:db.orders,exports:db.exports},csv,packet);
          return {plan,packet};
        },({plan,packet})=>result(plan,packet));
      },'medium adjust');
    $('#backReceive').onclick=start;
    if(!list.length)return;
    const refresh=()=>{
      const v=list.find(x=>x.record.id===$('#correctionRoot').value);
      $('#rootHint').innerHTML=`<p class="muted">原交接于 ${esc(v.record.time)} · ${esc(v.record.user)} · ${yuan(v.record.net)}</p>
        ${btn('inspect','查看凭证与待办','check','link',v.record.id)}`;
    };
    $('#correctionRoot').onchange=refresh;refresh();
  }

  function lineCard(l,open,sender){
    const t=l.target;
    const marks=l.steps.map(s=>`<li>
      <div><b>v${s.version}　−${yuan(s.amount)} · ${s.qty} 张</b>
        ${label(sender?'计入累计':s.version>l.basis?'本次计入':'已包含',s.version>l.basis?'pending':'')}</div>
      <small>${esc(s.time)} · ${esc(s.user)} · ${esc(s.key?'退款号 '+s.key:s.evidence?'问题行 '+s.evidence:'本机登记，未填退款号')}</small>
    </li>`).join('');
    return `<details class="adjustLine" ${open?'open':''}>
      <summary><span>第 ${l.line} 行 · ${esc(t[1])} · <b>${esc(t[2])}</b></span>
        <strong class="${l.delta?'':'covered'}">${diff(l.delta)}</strong></summary>
      <div class="adjBody">
        <div class="between wrap">${label(l.action,l.delta?(l.after.qty?'pending':'rejected'):'approved')}
          <span>${sender?'原表':'文件 v'+l.fileVersion+' · 已用'} v${l.basis} → v${l.version}</span></div>
        <p>${l.before.qty} 张 / ${yuan(l.before.net)}　→　<b>${l.after.qty} 张 / ${yuan(l.after.net)}</b></p>
        <small>原票 ${esc(t[15])} 第 ${esc(t[16])} 行 · ${esc(t[14])} · ${esc(t[0])}</small>
        <small>目标凭证 ${esc(t[17])} · ${esc(t[11])} 提交 / ${esc(t[12])} 复核 · ${esc(t[20])}</small>
        <ol>${marks}</ol>
      </div></details>`;
  }

  function compareFiles(plan,packet){
    const bytes=text=>new Blob([text]).size.toLocaleString('zh-CN');
    return `<details class="adjustHistory" id="transferChoices">
      <summary>更正包 ${bytes(packet)} 字节 · 整表 ${bytes(plan.result)} 字节</summary>
      <div>
        <p>对方保留了未改动的原件，可发更正包逐笔核验。包内含退款依据，小表也可能比整表大。</p>
        <p>对方缺少原件，改发整表和离线核验单。两条路径均按目标值覆盖，请勿叠加。</p>
        ${btn('inspect','转到整表换版与核验单','check','link',plan.id)}
      </div></details>`;
  }

  function result(plan,packet='',saved=false){
    const sender=!!packet,done=saved||plan.already,confirm=!sender&&!done;
    const log=!sender&&done&&db.correctionHistory?.find(h=>h.hash===plan.view.ref.hash);
    const status=sender?'按原交接表累计':saved?'已登记本次接收':plan.already?'已覆盖 · 本次不再抵扣':!plan.affected?'无需再扣 · 待确认范围':'核验通过 · 尚未确认';
    const actionText=sender?'仅交给原接收方。包内含变动行、登记流水及目标整表摘要，不含未变订单明细。':
      done?'按目标净额覆盖使用，勿把清单再作扣款。保留原件和重建表，完成线下替换后再生成回执。':
      '请确认已用版本及差额，确认后保存本机模拟接收记录。全退行保留零值，防止日后再次使用旧额。';
    dialog('更正清单 · '+plan.id,`
      <div class="adjRecipient"><b>${esc(plan.receiver)}</b>${label(status,confirm?'pending':'approved')}</div>
      <div class="adjSummary">
        <div><span>${sender?'原交接净额':'已用整表净额'}</span><b>${yuan(plan.before)}</b></div>
        <div><span>${sender?'累计净额差':'本次净额差'}</span><b>${diff(plan.delta)}</b></div>
        <div><span>目标整表净额</span><b>${yuan(plan.after)}</b></div>
      </div>
      <div class="adjMeta"><b>原表 ${plan.count} 行 · 包内 ${plan.lines.length} 行 · 本次补正 ${plan.affected} 行</b>
        <small>原表 ${yuan(plan.original)} · 更正包 ${esc(plan.time)} · 目标摘要 ${esc(plan.view.ref.hash.slice(0,12))}…</small></div>
      ${sender?compareFiles(plan,packet):''}
      ${note(actionText,confirm?'warn':'')}
      ${plan.lines.length>1?'<input type="search" id="findChange" aria-label="定位更正行" placeholder="输入完整订单号或退款号查依据">':''}
      <div id="changeLines"></div>
      <p class="muted">清单只作核对。摘要可发现文件错配，无法证明身份或排除生成后的新退款。</p>
      ${confirm?'<label class="rowCheck"><input type="checkbox" required id="confirmChange">已核对接收方、已用版本和全部差额</label>':''}
      ${!saved&&log?`<div class="adjustEntry"><span>上次接收 ${esc(log.time)} · ${diff(log.delta)}</span>${action('pastAudit','补打上次清单')}</div>`:''}
      <div class="adjustDownloads">
        ${sender?action('saveChange','下载更正包 JSON','primary'):done?action('saveCovered','下载重建整表','primary'):''}
        ${sender||done?action('saveAudit',sender?'下载累计清单 CSV':saved?'下载核对清单 CSV':'下载本次核验 CSV'):''}
        ${!sender&&done?action('changeAck','覆盖后生成回执'):''}
        ${action('anotherChange',sender?'重选凭证':'再核验一份','link')}
      </div>`,confirm?'确认模拟接收':'',()=>{
        const record=commit(d=>C.receive(d,plan,user));
        if(record.duplicate){start();notify('已接收，未重复登记');return;}
        result(plan,'',true);
      },'medium adjust');
    const draw=()=>{
      const q=$('#findChange')?.value.trim().toUpperCase();
      const rows=plan.lines.filter(l=>!q||l.target[2].toUpperCase()===q||l.steps.some(s=>s.key.toUpperCase()===q));
      $('#changeLines').innerHTML=(q?'<small>仅定位依据，确认与导出仍按整份清单。</small>':'')+
        (rows.length?rows.map((l,i)=>lineCard(l,i===0,sender)).join(''):empty('未找到完全匹配的记录'));
      const submit=$('#dlg [type=submit]');
      if(submit){
        if(q)$('#confirmChange').checked=false;
        submit.disabled=!!q||!$('#confirmChange').checked;
      }
    };
    const foot=$('#dlg .dialogFoot'),downloads=$('#dlg .adjustDownloads');
    if(foot){
      foot.prepend($('#dlg .rowCheck'));
      $('#confirmChange').onchange=()=>{foot.querySelector('[type=submit]').disabled=!$('#confirmChange').checked||!!$('#findChange')?.value.trim();};
    }else $('#dlg').append(downloads);
    if($('#findChange'))$('#findChange').oninput=draw;
    draw();
    const suffix=plan.id+'_'+plan.view.ref.hash.slice(0,10);
    if(sender)$('#saveChange').onclick=()=>saveFile('更正包_'+suffix+'.json',packet);
    if(sender||done)$('#saveAudit').onclick=()=>download((sender?'累计差异_':saved?'接收核对_':'本次核验_')+suffix,
      saved?C.receiptReport(plan,log):C.report(plan,sender?'经办侧累计差异，接收端须重新试算':'重复核验，本次无需再扣'));
    if($('#pastAudit'))$('#pastAudit').onclick=()=>download('接收核对_补打_'+suffix,C.receiptReport(plan,log));
    if(!sender&&done){
      $('#saveCovered').onclick=()=>saveFile('核验覆盖表_'+suffix+'.csv',plan.result,'text/csv');
      $('#changeAck').onclick=()=>remoteResult(plan.view);
    }
    $('#anotherChange').onclick=()=>sender?source(plan.id):start();
  }
  return {start,source};
})();
