'use strict';
function frameSource(id){
  if(/^pack[0-8]$/.test(id))return '合成包装 · '+M.sampleProducts()[+id.slice(4)].name+' · 仅供演示';
  if(/^tile[0-8]$/.test(id))return '内置合成图 · 仅供演示';
  const a=state.assets.find(x=>x.id===id);
  return a?a.name+' · '+assetScope(a):'未匹配到素材';
}

// Only draw the photo window. The shaded perimeter reserves the template's overlay bands.
function frameThumb(canvas,img,r,plan){
  const k=canvas.width/r.w;
  canvas.height=Math.round(r.h*k);
  const t=canvas.getContext('2d');
  t.scale(k,k);
  t.fillStyle='#fffdf3';t.fillRect(0,0,r.w,r.h);
  UI.drawPhoto(t,img,plan);
  const {x,y,w,h}=r.safe;
  t.fillStyle='#09282070';t.beginPath();t.rect(0,0,r.w,r.h);t.rect(x,y,w,h);t.fill('evenodd');
  t.lineWidth=4;t.strokeStyle='#fff';t.setLineDash([14,10]);t.strokeRect(x,y,w,h);
  t.setLineDash([]);t.lineWidth=9;t.strokeStyle='#15372f';
  const b=plan.key;
  t.strokeRect(b.x,b.y,b.w,b.h);
  t.lineWidth=6;t.strokeStyle='#ffcf45';t.strokeRect(b.x,b.y,b.w,b.h);
}

async function openFrameEditor(usePack=false){
  const d=state.draft,editable=d.status==='editing';
  const pack=d.demo&&Number.isInteger(d.product.tile)?'pack'+d.product.tile:'';
  const image=usePack?pack:d.image;
  const candidate={...d,image,layout:2};
  const denial=W.checkAsset(state,candidate);
  if(denial.length)throw Error(denial[0]);
  const img=new Image();
  img.src=UI.imgSrc(image,state.assets);
  try{await img.decode();}catch{throw Error('图片加载失败，请更换配图');}
  if(d!==state.draft||!currentStorage())return;
  const width=img.naturalWidth,height=img.naturalHeight;
  const initial=image.startsWith('pack')?Framing.sampleMark():
    {x:Math.floor(width*.3),y:Math.floor(height*.3),w:Math.max(1,Math.floor(width*.4)),h:Math.max(1,Math.floor(height*.4))};
  const existing=Framing.valid(candidate)&&width===d.frame.width&&height===d.frame.height;
  if(!editable&&!existing)throw Error('标注与本地图不符，请先修订');
  const f=existing?{...d.frame}:{image,width,height,...initial,pad:false};
  const fields=['x','y','w','h'];
  const previewOnly=!editable?'disabled':'';
  const source=frameSource(image);
  openModal('包装安全区 · '+d.product.name,`
    <div class="frameDesk">
      <section class="frameInput">
        <div class="line"><h3>标出必须保留的字</h3>
          ${editable&&pack&&image!==pack?'<button id="demoPack" class="soft">试用合成包装</button>':''}
          ${usePack?'<button id="backPhoto" class="link">返回当前图</button>':''}
        </div>
        <p class="frameMeta">${e(source)} · ${width} × ${height} px</p>
        <div class="frameStage"><div id="frameSource">
          <img alt="待核对的整张主图" draggable="false">
          <div id="keyRect"><span></span></div>
        </div></div>
        <div class="line markHelp">
          <small>${editable?'拖动黄框，拉右下角缩放，或输入像素':'只读 · 修改需另建草稿或退回'}</small>
          ${editable?'<button class="link" id="allKey">框整图</button><button class="link" id="resetKey">复位</button>':''}
        </div>
        <div class="frameFields">${fields.map((k,j)=>`<label>${['左','上','宽','高'][j]}<input type="number" data-rect="${k}" required step="1" min="${j<2?0:1}" ${previewOnly}></label>`).join('')}</div>
        <div class="frameOption">
          <label class="tick"><input type="checkbox" id="padKey" ${f.pad?'checked':''} ${previewOnly}>满铺保不全时，改用留边</label>
          <small>整图缩入安全区，需人工检查包装小字是否清晰。</small>
        </div>
        <p id="frameDecision" role="status"></p>
        <details class="frameFormula"><summary>计算依据与图层范围</summary>
          <p>保留率 = 安全区内的标注面积 ÷ 标注总面积。白虚线内为安全区，每边预留 32 px。社群顶部留 128 px，出现主品名贴条时底部留 120 px。按本项目模板估算，未识别图中文字或平台浮层。</p>
          <div id="frameMath"></div>
        </details>
      </section>
      <section class="frameOutput">
        <div class="line"><h3>同图试排</h3><div class="frameTabs"><button id="channelsTest" aria-pressed="true">三个渠道</button><button id="ratioTest" aria-pressed="false">横竖挑战</button></div></div>
        <div class="frameHead"><small>照片图窗</small><b>居中裁切</b><b>调整后</b></div>
        <div id="frameResults"></div>
        <small id="frameLegend"></small>
      </section>
    </div>`,
    `<small>${e(d.version)} · ${e(d.channel)}${editable?' · 只改本稿，其他渠道请用「适配其他渠道」':' · 只读复核'}</small>`+
    (editable?`${d.frame&&!usePack&&!image.startsWith('pack')?'<button class="link" id="clearFrame">移除标注，恢复居中</button>':''}
      <button id="applyFrame" class="primary">${usePack?'用包装图并保存':'保存到草稿'}</button>`:btn('close','关闭','outline')),true);
  dialog.classList.add('framing');
  const stage=$('#frameSource'),rect=$('#keyRect'),apply=$('#applyFrame');
  stage.querySelector('img').src=img.src;
  const inputs=Array.from(dialog.querySelectorAll('[data-rect]'));
  const available=M.channels.map((channel,j)=>{
    const v={...candidate,channel};
    return {name:channel,ratio:['3∶4','1∶1','2∶3'][j],...Framing.windowFor(v),denied:W.checkAsset(state,v)[0]};
  });
  const tests=[{name:'横屏',ratio:'16∶9',w:960,h:540},{name:'竖屏',ratio:'9∶16',w:540,h:960}];
  let windows=available;
  function switchView(next){
    windows=next;
    $('#channelsTest').setAttribute('aria-pressed',String(next===available));
    $('#ratioTest').setAttribute('aria-pressed',String(next===tests));
    $('#frameLegend').textContent=next===tests?'仅模拟独立图窗，不生成新渠道。黄框为关键区，白虚线为安全边界。':
      '只展示图窗。黄框为关键区，白虚线内为安全区。下方百分比按安全区计算。';
    $('#frameResults').innerHTML=windows.map(o=>`<article class="frameRow ${o.name===d.channel?'thisFrame':''}">
      <div><h3>${o.name}</h3><small>${o.ratio}<br>${o.w} × ${o.h}</small></div>
      ${o.denied?'<span class="warn">'+e(o.denied)+'，不带图。</span>':
        '<figure><canvas width="480"></canvas><figcaption></figcaption></figure>'.repeat(2)+'<p></p>'}
    </article>`).join('');
    refresh();
  }
  function refresh(){
    for(const [j,v] of [width-f.w,height-f.h,width-f.x,height-f.y].entries())inputs[j].max=v;
    if(inputs.some(el=>!el.validity.valid)){
      if(apply)apply.disabled=true;
      $('#frameDecision').textContent='坐标须为整数，宽高须为正数且标注不能超出原图。';
      $('#frameResults').hidden=true;rect.hidden=true;$('#frameMath').textContent='';
      return;
    }
    if(apply)apply.disabled=false;
    $('#frameResults').hidden=false;rect.hidden=false;
    Object.assign(rect.style,{left:100*f.x/width+'%',top:100*f.y/height+'%',width:100*f.w/width+'%',height:100*f.h/height+'%'});
    const pct=Framing.pct,math=[];
    const results=$('#frameResults').children;
    windows.forEach((o,j)=>{
      if(o.denied)return;
      const r=Framing.compare(f,o),row=results[j];
      row.querySelectorAll('figure').forEach((fig,n)=>{
        const plan=n?r.chosen:r.center;
        frameThumb(fig.querySelector('canvas'),img,r,plan);
        const cap=fig.querySelector('figcaption');
        cap.textContent=(n?(r.padded?'留边 ':'满铺 '):'')+pct(plan.kept);
        cap.className=plan.kept===1?'':'loss';
      });
      const msg=row.querySelector('p');
      msg.className=r.best.kept<1?'warn':'';
      msg.textContent=r.best.kept<1?`${r.reasons.join('、')}，满铺和完整保护不可兼得，上限 ${pct(r.best.kept)}`+
        (r.padded?'。留边后标注仅 '+Framing.projected(r)+'，请核对小字。':''):
        r.center.kept===1?'居中已保全，无需移位':'平移后完整保留';
      math.push(`${o.name} · 仅算矩形裁切 ${pct(r.center.visible)} → ${pct(r.chosen.visible)}，安全区 ${r.safe.w} × ${r.safe.h} px，满铺上限 ${pct(r.best.kept)}。`);
    });
    $('#frameMath').textContent=math.join('\n');
    const draft={...candidate,frame:f},curr=Framing.result(draft);
    const decision=$('#frameDecision');
    decision.className=Framing.issues(draft).length?'warn':'';
    decision.textContent=`本稿 · ${d.channel}　${pct(curr.center.kept)} → ${pct(curr.chosen.kept)}。`+
      (Framing.missesPrint(draft)?Framing.issues(draft)[0]:curr.chosen.kept<1?'保存后暂停送审，请留边或换图。':
        curr.padded?'留边后标注 '+Framing.projected(curr)+'，请复核字号。':'满铺可保全标注。');
  }
  function syncInputs(){
    inputs.forEach((el,j)=>el.value=f[fields[j]]);
  }
  function setRect(next){
    Object.assign(f,next);syncInputs();refresh();
  }
  syncInputs();switchView(available);
  $('#channelsTest').onclick=()=>switchView(available);
  $('#ratioTest').onclick=()=>switchView(tests);
  if(!editable)return;
  inputs.forEach((el,j)=>el.oninput=()=>{
    f[fields[j]]=el.valueAsNumber;
    refresh();
  });
  $('#padKey').onchange=ev=>{f.pad=ev.target.checked;refresh();};
  $('#allKey').onclick=()=>setRect({x:0,y:0,w:width,h:height});
  $('#resetKey').onclick=()=>setRect(initial);
  if($('#demoPack'))$('#demoPack').onclick=()=>openFrameEditor(true).catch(err=>error(err.message));
  if($('#backPhoto'))$('#backPhoto').onclick=()=>openFrameEditor().catch(err=>error(err.message));
  let drag;
  stage.onpointerdown=ev=>{
    if(!ev.isPrimary||ev.button!==0||apply.disabled)return;
    ev.preventDefault();
    const bounds=stage.getBoundingClientRect();
    drag={start:{...f},resize:ev.target===rect.firstElementChild,bounds,px:ev.clientX,py:ev.clientY};
    stage.setPointerCapture(ev.pointerId);
  };
  stage.onpointermove=ev=>{
    if(!drag||!stage.hasPointerCapture(ev.pointerId))return;
    const {start:s,bounds,resize}=drag;
    const dx=Math.round((ev.clientX-drag.px)*width/bounds.width);
    const dy=Math.round((ev.clientY-drag.py)*height/bounds.height);
    const limit=(v,min,max)=>Math.max(min,Math.min(max,v));
    setRect(resize?{w:limit(s.w+dx,1,width-s.x),h:limit(s.h+dy,1,height-s.y)}:
      {x:limit(s.x+dx,0,width-s.w),y:limit(s.y+dy,0,height-s.h)});
  };
  stage.onlostpointercapture=()=>drag=null;
  function commit(clear){
    if(!currentStorage()||state.draft!==d||d.status!=='editing')return;
    const next=clear?{...d,frame:undefined}:{...candidate,frame:{...f}};
    const issue=W.checkAsset(state,next)[0];
    if(issue)return error(issue);
    if(!clear&&!Framing.valid(next))return error('请检查标注坐标');
    state.draft=next;
    save();dialog.close();render();
    notify(clear?'已移除标注，请人工核对居中效果':Framing.issues(next)[0]||'本稿构图已更新，适配其他渠道时将按图窗重算');
  }
  apply.onclick=()=>commit(false);
  if($('#clearFrame'))$('#clearFrame').onclick=()=>commit(true);
}
