"use strict";
const bridge = (() => {
  let draftToken,
    selected,
    trial,
    focus = "new",
    camera = "overview",
    sandbox,
    running = false,
    checking = false,
    waiting = false,
    stale = false,
    successor,
    localStock = new Map();
  const current = () => order.rows[active];
  const task = () => order.plan?.lines[active];
  const link = (id, line) =>
    "?tab=link&id=" +
    id +
    (line != null ? "&line=" + encodeURIComponent(line) : "");
  const stageNames = [
    "消息接单",
    "核对商品",
    "分配库存",
    "拣货",
    "发车",
    "签收",
  ];
  const label = { file: "表格", text: "文字", voice: "语音", image: "图片" };
  const sampleName = {
    rice: "大米加单",
    school: "图文混合",
    review: "改单待核",
  };
  const proofUrl = (m) =>
    /^\/(?:sim-[a-z0-9_.-]+|list\.png|change\.wav|api\/file\?key=[a-f0-9]+)$/i.test(
      m.url,
    )
      ? esc(m.url)
      : "";
  const kind = (m) => m.wechat?.kind || m.kind;
  const idsFor = (m) =>
    order.rows.flatMap((r, i) =>
      r.source_ids?.includes(m.id) ||
      (m.intent?.line === r.line && m.intent?.name === r.name)
        ? [i]
        : [],
    );
  function chooseIndex() {
    const i = order.rows.findIndex((r) => r.line === params.get("line"));
    if (i >= 0) return i;
    if (order.plan)
      return Math.max(
        0,
        order.rows.findIndex((r, j) => order.plan.lines[j].signed < r.qty),
      );
    return Math.max(
      0,
      order.rows.findIndex((r) => r.prev),
    );
  }
  function markSource() {
    selected = order.messages
      .filter((m) => idsFor(m).includes(active))
      .at(-1)?.id;
  }
  async function start() {
    sandbox = (await environment).sandbox;
    document.body.classList.add("twin");
    routeLabel("计调配送 / 消息仓库联动");
    if (params.has("id")) {
      order = await api("order?id=" + Number(params.get("id")));
    } else if (sandbox) {
      const key = params.get("case");
      trial = await api("trial/analyze", {
        case: Object.hasOwn(sampleName, key) ? key : "rice",
        local: false,
      });
      if (!trial.token) throw Error("样例未能完成识别，请返回微信演练复核");
      draftToken = trial.token;
      order = {
        demo: true,
        customer: trial.chat + " · " + trial.buyer,
        confirmed: false,
        messages: trial.events
          .filter((m) => m.mid)
          .map((m) => ({ ...m, id: m.mid })),
        rows: trial.rows,
        pending: trial.pending,
      };
    } else {
      root.innerHTML =
        title("消息仓库联动", "选择一个订单，接单台仍可在另一页同步新消息。") +
        '<section class="paper choices">' +
        (await api("list"))
          .map(
            ([id, customer, d, confirmed, count, pending, updated]) =>
              `<a href="${link(id)}">${esc(customer)} · ${oid(id)}　${d ? "模拟" : ""} ${count} 项 · ${pending ? pending + " 待核" : confirmed ? "已确认" : "草稿"} <small>${esc(updated)}</small></a>`,
          )
          .join("") +
        "</section>";
      return;
    }
    active = chooseIndex();
    markSource();
    mount();
    render(true);
    setInterval(watch, 2200);
    window.addEventListener("focus", () => watch());
  }
  function mount() {
    $("#tools").innerHTML =
      `<a href="/dispatch.html" class="btn">${icon("list", 16)}配送总览</a>` +
      (sandbox
        ? '<a href="/chat.html" class="btn">微信演练</a>'
        : '<a class="btn" target="_blank" rel="noopener" href="/">微信接单</a>');
    root.innerHTML = `<div class="linkHead"><div><h1 id="customerName"></h1><div id="sub"></div></div>
   <div class="linkActions">${
     sandbox
       ? `<select id="caseMenu" aria-label="新开模拟会话"><option value="">新开模拟会话</option>${Object.entries(
           sampleName,
         )
           .map(([k, v]) => `<option value="${k}">${v}</option>`)
           .join("")}</select>`
       : ""
   }<span id="trackOrder"></span></div></div>
   <div id="network" role="alert" hidden></div><div id="follow" hidden></div>
   <div id="quickNav" aria-label="跳转到工作区"><button data-do="link:warehouse">三维仓库</button><button data-do="link:feed">客户消息</button><button data-do="link:tasks">调度作业</button></div>
   <div class="twinGrid">
    <section class="feed">
     <div class="moduleTitle"><h2>${icon("chat", 19)} ${order.external ? "平台原单" : order.demo || order.wx_source ? "微信消息" : "客户消息"}</h2><span id="feedState"></span></div>
     <div id="incoming"></div>
     <div id="composer"></div>
    </section>
    <section class="rightPane twinStage">
     <div class="views inline"><b id="current"></b><div class="inline">${[
       ["overview", "全景", "box"],
       ["top", "俯视", "grid"],
       ["dock", "待发区", "focus"],
     ]
       .map(
         ([v, l, k]) =>
           `<button data-do="view:${v}" aria-pressed="${v === camera}">${icon(k, 14)}${l}</button>`,
       )
       .join(
         "",
       )}<button class="expand" data-do="expand" aria-label="放大仓库">${icon("fullscreen", 15)}</button></div></div>
     <div id="world" aria-label="仓库作业图"></div>
     <div id="locationBar"></div>
     <div class="measure"></div>
    </section>
    <section id="decisions"><div class="moduleTitle"><h2>${icon("warehouse", 20)} 调度作业</h2><span id="phase"></span></div><div id="attention" hidden></div><div id="decisionBody"></div>
    <div id="response"></div></section>
   </div>
   <ol id="process"></ol>`;
    $("#incoming").addEventListener(
      "play",
      (e) => {
        const mid = +e.target.closest("article").dataset.msg;
        const m = order.messages.find((m) => m.id === mid);
        if (m && idsFor(m).length) focusRow(idsFor(m)[0], mid);
      },
      true,
    );
    if ($("#caseMenu"))
      $("#caseMenu").onchange = (e) => {
        if (e.target.value) location.href = "?tab=link&case=" + e.target.value;
      };
    if (sandbox && order.demo && !order.external) {
      $("#composer").innerHTML =
        `<form id="simulate"><label for="incomingText">模拟客户来信</label><div><input id="incomingText" required maxlength="500" placeholder="输入改单或询问进度" autocomplete="off"><button type="submit" aria-label="模拟收到消息">${icon("arrow", 19)}</button></div></form><div id="quick"></div>`;
      $("#simulate").onsubmit = (e) => {
        e.preventDefault();
        append($("#incomingText").value).catch((e) => toast(e.message));
      };
    } else
      $("#composer").innerHTML =
        "<p>本页跟随订单更新。" +
        (order.wx_source
          ? "微信同步请保持接单台打开。"
          : "可在原单查看与复核。") +
        "</p>";
  }
  function head() {
    $("#customerName").textContent = order.customer;
    $("#sub").innerHTML =
      `${order.demo ? tag("模拟订单", "amber") : tag(order.external ? "阳光平台" : order.wx_source ? "微信接单" : "消息接单", "blue")} <span>${order.id ? oid(order.id) + "　V" + order.version : "会话预览 · 尚未建单"}</span> ${order.plan ? `<span>${esc(order.plan.owner)} 负责</span> <span>${showTime(order.plan.due)} 前送达</span>` : ""}`;
    $("#feedState").textContent = order.id
      ? "跟随本单 · " + order.messages.length + " 条"
      : "模拟 · " + order.messages.length + " 条有效";
    $("#trackOrder").innerHTML = order.id
      ? `<a class="btn" href="/?id=${order.id}" target="_blank" rel="noopener">${icon("file", 15)}查看原单</a>${btn("history", "处理记录", "history")}`
      : `<a class="btn" href="/chat.html?case=${trial.case}">${icon("refresh", 15)}重新识别</a>`;
  }
  function renderFeed(scroll) {
    const host = $("#incoming"),
      previous = host.scrollTop;
    const signature = JSON.stringify([
      order.messages.length,
      order.pending.map((p) => p.id),
      order.rows.map((r) => [r.line, r.name, r.source_ids]),
    ]);
    if (host.dataset.state !== signature) {
      host.dataset.state = signature;
      host.innerHTML =
        order.messages
          .map((m) => {
            const type = kind(m),
              url = proofUrl(m);
            const media = !url
              ? ""
              : type === "voice"
                ? `<audio controls preload="metadata" aria-label="播放原音" src="${url}"></audio>`
                : type === "image"
                  ? `<a href="${url}" target="_blank"><img src="${url}" alt="查看采购单原图"></a>`
                  : `<a href="${url}" download>${icon("download", 14)} ${esc(m.name)}</a>`;
            const pending = order.pending.filter((p) => p.mid === m.id),
              lines = idsFor(m);
            const note =
              m.sample_info?.source ||
              m.source ||
              m.wechat?.source ||
              (m.manual ? "人工抄录" : "");
            return `<article data-msg="${m.id}" class="${pending.length ? "held" : ""}"><div class="sender"><span>${esc(m.author)}　${esc(m.time)}</span><span>${icon({ file: "file", voice: "wave", image: "image", text: "chat" }[type] || "file", 14)}${esc(note || label[type])}</span></div>
      <div>${media}<button class="msgBody" data-do="link:message:${m.id}">${esc(m.text)}<small>${esc(pending.length ? pending.map((p) => p.reason).join(" · ") : (m.changes || []).join("　"))}</small></button>
      ${lines.length > 1 ? `<div class="msgItems">${lines.map((i) => `<button data-line-index="${i}" data-do="link:src${m.id}:${i}">${esc(order.rows[i].name)}</button>`).join("")}</div>` : ""}</div></article>`;
          })
          .join("") ||
        "<p>暂无消息。在接单台录入客户需求后，本页会同步更新。</p>";
      host.scrollTop = previous;
    }
    for (const it of host.querySelectorAll("[data-msg]")) {
      const mid = +it.dataset.msg;
      it.classList.toggle("chosen", mid === selected);
      for (const chip of it.querySelectorAll("[data-line-index]"))
        chip.setAttribute(
          "aria-pressed",
          String(+chip.dataset.lineIndex === active),
        );
      it.classList.toggle("connected", !!current()?.source_ids?.includes(mid));
    }
    if (scroll && $(".chosen")) {
      const el = $(".chosen");
      if (
        el.offsetTop + el.offsetHeight > host.scrollTop + host.clientHeight ||
        el.offsetTop < host.scrollTop
      )
        host.scrollTop = el.offsetTop - 12;
    }
    const r = current();
    if ($("#quick"))
      $("#quick").innerHTML = (
        order.confirmed
          ? [
              ...(!task()?.sent && !task()?.amend && !r?.cancelled
                ? r?.name === "鸡蛋"
                  ? ["鸡蛋不要了"]
                  : r?.name === "大米" && r.unit === "袋" && r.qty >= 70
                    ? ["先送70袋吧"]
                    : []
                : []),
              "剩下的什么时候到？",
            ]
          : r?.name === "大米"
            ? ["再加10袋大米", "先送70袋吧"]
            : ["鸡蛋不要了", "番茄少送两斤"]
      )
        .map((text) => `<button data-quick="${text}">${text}</button>`)
        .join("");
    if ($("#quick"))
      $("#quick").onclick = (e) => {
        if (e.target.dataset.quick) {
          $("#incomingText").value = e.target.dataset.quick;
          $("#incomingText").focus();
        }
      };
  }
  function stock() {
    const left = new Map();
    return order.rows.map((r) => {
      const k = stockKey(r);
      if (!left.has(k))
        left.set(k, localStock.has(k) ? localStock.get(k) : rowStock(r));
      const free = left.get(k);
      if (free == null) return {};
      const base = Math.min(free, r.qty);
      left.set(k, calc(free - base));
      return { free, base, short: calc(r.qty - base) };
    });
  }
  function status() {
    const r = current(),
      t = task(),
      preview = !t;
    const a = t || stock()[active] || {},
      u = esc(r?.unit);
    return {
      r,
      t,
      u,
      preview,
      a,
      unknown: a.base == null,
      missing: t ? balance(t).receive : a.short,
      base: t ? stockZones(t).base : a.base,
    };
  }
  function view(v) {
    camera = v;
    for (const b of document.querySelectorAll(".views [aria-pressed]"))
      b.setAttribute("aria-pressed", String(b.dataset.do === "view:" + v));
    scene?.setView(v);
  }
  async function world() {
    const el = $("#world");
    if (!scene && !scenePending && !el.classList.contains("flat")) {
      scenePending = true;
      try {
        const lib = await import("/warehouse.js");
        scene = lib.createRiceScene(el, {
          onSelect: (z) => zoneClick(z).catch((e) => toast(e.message)),
        });
        el.querySelector("canvas")?.addEventListener(
          "webglcontextlost",
          () => {
            scene?.dispose();
            scene = null;
            el.classList.add("flat");
            world();
          },
          { once: true },
        );
      } catch {
        el.classList.add("flat");
      } finally {
        scenePending = false;
      }
    }
    if (scenePending) return;
    const { r, t, preview, a, missing, unknown, base } = status();
    if (!r) {
      el.classList.add("blank");
      return;
    }
    el.classList.remove("blank");
    const { added = 0, dock = 0, held = 0 } = t ? stockZones(t) : {};
    if (!scene) {
      $(".views .inline").hidden = true;
      el.innerHTML = `<div class="floor"><small>平面货位图</small><div class="bays">${[
        ["new", preview ? "现货可配" : "现货待拣", base],
        ["old", preview ? "预计缺口" : "调入待拣", preview ? missing : added],
        ["dock", "待发区", dock],
        ["hold", "复核待退", held],
      ]
        .map(
          ([k, label, n]) =>
            `<button data-do="zone:${k}" aria-pressed="${focus === k}">${label}<b>${n == null ? "待盘点" : n + esc(r.unit)}</b></button>`,
        )
        .join("")}</div></div>`;
      return;
    }
    scene.setState({
      stage: t && (held || balance(t).pick) ? 2 : 4,
      selected: focus,
      conflict: !!t?.amend,
      heldOld: held,
      stagedOld: held,
      oldStock: added,
      newStock: base ?? 0,
      stagedNew: dock,
      needNew: preview ? missing || 0 : t.amend ? 0 : balance(t).pick,
      product: {
        imported: true,
        preview,
        unknown,
        oldName: r.name,
        newName: r.name,
        oldUnit: r.unit,
        newUnit: r.unit,
        status: preview ? "库存预演" : lineStatus(r, t),
        rackLabel: preview ? "现货可配" : "现货待拣",
        dockLabel: dock + " " + r.unit,
      },
    });
  }

  function outstanding() {
    return order.messages.filter(
      (m) => m.intent?.manual && !Object.hasOwn(order.link_reviews || {}, m.id),
    );
  }
  function partial() {
    const r = current(),
      t = task();
    if (!r) return null;
    if (outstanding().length || order.pending.length || t?.amend || r.cancelled)
      return null;
    const m = order.messages
      .filter(
        (m) =>
          m.intent?.kind === "partial" &&
          m.intent.line === r?.line &&
          m.intent.unit === r.unit &&
          m.intent.name === r.name,
      )
      .at(-1);
    return m && !t?.sent && m.intent.qty <= r.qty ? m.intent.qty : null;
  }
  function suggest(op) {
    const n = partial(),
      t = task();
    if (!n || !t) return;
    if (op === "pick" && n > t.picked)
      return Math.min(calc(n - t.picked), balance(t).pick);
    if (op === "send") return Math.min(n, balance(t).send);
  }
  function reply() {
    const { r, t, u, missing } = status();
    if (!r || order.pending.length || outstanding().length)
      return "您好，您发来的需求还有细节需要核实，确认后再给您回复。";
    const unit = r.unit,
      name = r.name + (r.spec ? "（" + r.spec + "）" : "");
    if (r.cancelled)
      return "您好，" + name + " 已核对取消，本次不再配送该商品。";
    if (!order.confirmed)
      return `您好，请核对本次${name}的需求量为 ${r.qty}${unit}，配送安排待确认。`;
    let txt = `您好，${name}已确认订购 ${r.qty}${unit}。`;
    if (!t) return txt + "正在核对库存和配送安排。";
    if (t.amend)
      return (
        "您好，" +
        name +
        " 的" +
        (t.amend.cancel ? "取消要求" : "数量变更") +
        "正在核对，确认后再回复您。"
      );
    if (t.signed === r.qty)
      return txt + `已全部签收，共 ${t.signed}${unit}。感谢您的确认。`;
    const pending = calc(r.qty - t.sent);
    const onRoad = balance(t).sign;
    if (t.signed) txt += `已签收 ${t.signed}${unit}。`;
    if (onRoad) txt += `在途 ${onRoad}${unit}。`;
    if (pending) txt += `还有 ${pending}${unit} 未发车。`;
    if (missing) {
      txt += `其中 ${missing}${unit} `;
      txt +=
        t.eta && t.eta >= time()
          ? `预计 ${t.eta.replace("T", " ")} 到仓，到仓后再确认送达时间。`
          : "正在协调补货，到仓和送达时间待核实。";
    } else if (pending) txt += "货已备齐，正在安排配送。";
    if (alertText(t)) txt += "送达时间需要重新核实，我们会跟进。";
    else if (!missing)
      txt += `约定送达时间为 ${order.plan.due.replace("T", " ")}。`;
    return txt;
  }
  function renderDecision() {
    const { r, t, u, preview, a, unknown, missing, base } = status(),
      pending = order.pending.length;
    const p = partial(),
      v = t ? balance(t) : null;
    const alerts = outstanding(),
      first = alerts[0];
    $("#attention").hidden = !first;
    $("#attention").innerHTML = first
      ? `<button data-do="link:ack:${first.id}">${icon("alert", 16)}<span>${esc(first.changes[0])}<b>核实留言 · ${alerts.length} 条</b></span></button>`
      : "";
    $("#phase").innerHTML = tag(
      pending
        ? pending + " 项待核"
        : t
          ? lineStatus(r, t)
          : order.confirmed
            ? "待分配"
            : "未占库存",
      pending || missing || preview ? "amber" : "green",
    );
    const body = $("#decisionBody");
    const problem = pending
      ? `<div class="linkWarn">${icon("alert", 16)}${esc(order.pending[0].reason)}</div>`
      : "";
    const review = order.id
      ? `<a class="btn primary" href="/?id=${order.id}" target="_blank" rel="noopener">去接单台复核 ${icon("arrowR", 15)}</a>`
      : btn("link:review", "带入接单台复核", "edit", true);
    if (r?.cancelled) {
      body.innerHTML =
        product(
          r.name,
          "本行已取消 · 原订 " + r.original_qty + r.unit,
          store.get(skuFor(r)),
        ) +
        '<p class="splitNote">预留已释放，原单和复核凭证保留在流水中。</p>' +
        btn("history", "查看取消流水", "history", true);
      return;
    }
    if (!r) {
      body.innerHTML =
        problem + "<p>当前没有可作业商品，等待补充客户需求。</p>" + review;
      return;
    }
    const pre = lastQuantity(r);
    const delta = pre == null ? null : calc(r.qty - pre);
    const changed =
      delta && !r.original_qty
        ? `<p class="qtyDiff">上次 ${pre} ${u}<span>${delta > 0 ? "+" : ""}${delta} ${u}</span></p>`
        : "";
    const prep = `<div class="itemHeading">${product(r.name, [skuFor(r) || "人工行", r.spec].filter(Boolean).join(" · "), store.get(skuFor(r)))}<strong>${r.qty}<small>${u}</small></strong></div>${changed}
      <div class="twinMeter" aria-label="已备比例">${unknown ? "" : `<i style="width:${((r.qty - missing) / r.qty) * 100}%"></i>`}</div>
      <div class="stockRead"><span>${preview ? "现货可配" : "已备数量"}<b>${unknown ? "待盘点" : calc(r.qty - missing) + " " + u}</b></span><span>${t?.source ? "待到仓" : "调货缺口"}<b>${unknown ? "待核" : missing + " " + u}</b></span></div>`;
    let ops = "";
    if (preview) {
      const explained = unknown
        ? "待盘点，确认分配前请核对库存"
        : order.demo
          ? "模拟库存 · 预演不占用库存"
          : "可用量已扣除其他订单预留";
      ops = `<p class="forecastNote">${explained}</p>`;
      if (!unknown && pre != null && delta)
        ops += `<p class="effect">调货缺口　${calc(Math.max(0, pre - a.free))} → ${missing} ${u}</p>`;
      if (pending) ops += problem + review;
      else if (!order.confirmed)
        ops += btn("link:confirm", "核对并确认订单", "check", true);
      else ops += btn("link:plan", "核对库存并分配", "warehouse", true);
      if (order.id && !pending && !order.external)
        ops += `<a class="editLink" href="${order.confirmed ? "?tab=school&chat=" + order.id : "/?id=" + order.id}" target="_blank" rel="noopener">${order.confirmed ? "核对内部商品" : "编辑草稿"}</a>`;
    } else {
      const late = alertText(t);
      if (late)
        ops += `<div class="linkWarn">${icon("alert", 16)}${esc(late)}</div>`;
      if (t.source)
        ops += `<p class="eta">${esc(t.owner)} 跟进 · ${esc(t.source)}<br>已到 ${t.arrived} / ${t.short} ${u} ${missing ? ` · ${showTime(t.eta).slice(5)} 到仓` : ""}</p>`;
      if (t.amend)
        ops +=
          `<div class="linkWarn">${t.amend.cancel ? "确认后释放 " + t.amend.refund + u : "申请改为 " + t.amend.qty + u} · 待退拣 ${t.amend.back} ${u}</div>` +
          btn(
            "approve",
            t.amend.cancel ? "复核取消" : "复核改量",
            "check",
            true,
          ) +
          btn("reject", "撤回申请", "undo");
      else {
        const taskBtn = (name, label, n, ico, primary) =>
          btn("step:" + name, label + " " + n + " " + u, ico, primary);
        const next = nextTask(r, t, v)[0];
        if (missing && !t.source)
          ops += taskBtn("request", "安排调货", missing, "truck", true);
        if (missing && t.source)
          ops += taskBtn(
            "receive",
            t.batch ? "整批到仓" : "登记到仓",
            missing,
            "box",
            next === "receive",
          );
        if (v.pick)
          ops += taskBtn(
            "pick",
            t.sent ? "补拣" : "确认拣货",
            suggest("pick") ?? v.pick,
            "box",
            next === "pick",
          );
        if (v.send)
          ops += taskBtn(
            "send",
            t.sent ? "安排补送" : "登记发车",
            suggest("send") ?? v.send,
            "truck",
            next === "send",
          );
        if (v.sign)
          ops += taskBtn("sign", "登记签收", v.sign, "check", next === "sign");
        if (t.signed === r.qty) {
          ops += btn("history", "查看签收流水", "history", true);
          if (!order.plan.lines.some((line) => line.amend))
            ops += btn("slip", "客户核对单", "file");
        }
      }
      ops += `<div class="auxOps"><a href="?id=${order.id}&line=${encodeURIComponent(r.line)}">仓库明细</a>${!t.amend && t.sent < r.qty ? '<button data-do="amend">申请减量</button>' : ""}${t.source && missing && !t.amend ? '<button data-do="step:request">调整调货</button>' : ""}</div>`;
    }
    body.innerHTML =
      prep +
      (p ? `<p class="splitNote">客户要求首批 ${p} ${u} · 总量不变</p>` : "") +
      `<div class="twinOps">${ops}</div>`;
  }
  function renderScene() {
    const { r, t, a, unknown, missing, base, preview, u } = status();
    $("#current").textContent = r
      ? r.name + "  /  " + (t ? "仓内作业" : "库存预演")
      : "暂无商品";
    const nums = !r
      ? []
      : t
        ? [
            ["待拣", balance(t).pick],
            ["待发", calc(balance(t).send - (t.amend?.back || 0))],
            ["在途", balance(t).sign],
            ["已签收", t.signed],
          ]
        : [
            ["需求量", r.qty],
            ["现货可配", base],
            ["待调货", missing],
            ["已预留", 0],
          ];
    $(".measure").innerHTML = nums
      .map(
        ([label, n]) =>
          `<div>${label}<b>${n == null ? "—" : n} <small>${n == null ? "" : u}</small></b></div>`,
      )
      .join("");
    $("#locationBar").innerHTML =
      `<div class="chooseLine">${order.rows.map((x, i) => `<button data-do="link:item:${i}" aria-pressed="${active === i}">${esc(x.name)} ${x.qty}${esc(x.unit)}</button>`).join("")}</div>${r ? btn("link:related", "关联客户", "user") : ""}`;
    const line = $("#locationBar [aria-pressed=true]");
    if (line) line.parentElement.scrollLeft = Math.max(0, line.offsetLeft - 4);
    const i = r?.cancelled
      ? -1
      : !order.confirmed
        ? 1
        : !t
          ? 2
          : !t.sent
            ? 3
            : t.signed === r.qty
              ? 6
              : t.sent === r.qty
                ? 5
                : 4;
    $("#process").innerHTML = r?.cancelled
      ? "<li>本行已取消 · 不再出库</li>"
      : stageNames
          .map(
            (name, j) =>
              `<li class="${i > j ? "passed" : i === j ? "doing" : ""}">${i > j ? icon("circle", 16) : `<b>0${j + 1}</b>`}${name}</li>`,
          )
          .join("");
    world().catch((e) => toast(e.message));
  }
  function render(scroll = false) {
    head();
    renderFeed(scroll);
    renderDecision();
    renderScene();
    $("#response").innerHTML =
      `<button data-do="link:reply"><b>${icon("chat", 16)}客户回复草稿 ${icon("arrowR", 14)}</b><span>${esc(reply())}</span></button>`;
  }
  function focusRow(i, mid) {
    active = i;
    if (mid) selected = mid;
    else markSource();
    const t = task();
    focus =
      t && stockZones(t).held
        ? "hold"
        : t && balance(t).send
          ? "dock"
          : t && stockZones(t).added && !stockZones(t).base
            ? "old"
            : "new";
    render(true);
    view(focus === "hold" ? "dock" : focus);
    $("#decisionBody").scrollTop = 0;
    if (order.id && current())
      history.replaceState(null, "", link(order.id, current().line));
    if (innerWidth < 801) $(".twinStage").scrollIntoView({ block: "start" });
  }
  async function zoneClick(z) {
    focus = z;
    await world();
    view(z === "hold" ? "dock" : z);
    return showRelated();
  }
  async function showRelated() {
    const { r, u, t, base, missing, preview } = status();
    if (!r) return;
    const id = order.id,
      ver = order.version,
      k = active;
    const related = skuFor(r)
      ? await api(
          id
            ? "link/related?id=" + id + "&line=" + encodeURIComponent(r.line)
            : "link/preview?name=" +
                encodeURIComponent(r.name) +
                "&unit=" +
                encodeURIComponent(r.unit),
        )
      : [];
    if (order.version !== ver || active !== k || dialog.open) return;
    const where = {
      new: "B2 现货",
      old: preview ? "A1 调货缺口预演" : "A1 调入",
      dock: "03 待发",
      hold: "04 复核",
    }[focus];
    const messages = order.messages.filter((m) => idsFor(m).includes(active));
    const n =
      focus === "new"
        ? base
        : focus === "old"
          ? preview
            ? missing
            : stockZones(t).added
          : focus === "hold"
            ? t?.amend?.back || 0
            : t
              ? stockZones(t).dock
              : 0;
    modal(
      where + " · " + r.name,
      `<div class="customers"><p>${esc(order.customer)} · ${id ? oid(id) : "预览"}<br>本单${preview ? "试算" : ""} ${n == null ? "待盘点" : n + " " + u} · 订购 ${r.qty} ${u}</p>${messages.map((m) => `<button type="button" data-return="${m.id}">${esc(m.time)}　${esc(m.author)}<b>${esc(m.text)}</b></button>`).join("")}
    <h3>同编码未签完的其他订单</h3>${related.map((x) => `<a href="${link(x.id, x.line)}">${esc(x.customer)} <b>${oid(x.id)} · 行 ${esc(x.line)}</b><small>${esc(x.spec || "未列规格")} · 已签 ${x.signed} / ${x.qty} ${u} · ${x.missing == null ? "待分配" : "缺 " + x.missing + u}</small></a>`).join("") || `<p>${!skuFor(r) ? "待确认内部商品编码。" : "暂无其他在办订单。"}</p>`}<small>按单据关联，不代表其他订单占用此货位。模拟库存按单隔离。</small></div>`,
      "",
      null,
    );
    for (const b of document.querySelectorAll("[data-return]"))
      b.onclick = () => {
        dialog.close();
        selected = +b.dataset.return;
        renderFeed(true);
      };
  }

  function setOrder(s, latest = false) {
    const before = current()?.line;
    order = s;
    draftToken = null;
    const keep = order.rows.findIndex((r) => r.line === before);
    active = keep < 0 ? 0 : keep;
    const last = order.messages.at(-1);
    if (latest && last) {
      const affected = idsFor(last);
      if (affected.length) active = affected[0];
      selected = last.id;
    } else if (!order.messages.some((m) => m.id === selected)) markSource();
    history.replaceState(null, "", link(s.id, current()?.line));
    if (task()) {
      const t = task(),
        q = stockZones(t);
      focus = q.held
        ? "hold"
        : q.dock
          ? "dock"
          : q.base
            ? "new"
            : q.added
              ? "old"
              : "dock";
    } else focus = "new";
    render(true);
    if (latest && last && current() && idsFor(last).length)
      view(focus === "hold" ? "dock" : focus);
  }
  async function materialize() {
    if (!order.id) {
      const fresh = await api("trial/import", { token: draftToken });
      setOrder(fresh);
    }
  }
  async function append(text) {
    if (!text.trim() || running || loading || !sandbox || stale) return;
    running = true;
    const field = $("#incomingText");
    field.disabled = true;
    try {
      await materialize();
      const s = await api("link/message", {
        id: order.id,
        version: order.version,
        text,
      });
      field.value = "";
      setOrder(s, true);
      if (innerWidth <= 660) $(".twinStage").scrollIntoView({ block: "start" });
      const m = s.messages.at(-1);
      toast(
        m.intent?.kind === "progress"
          ? "已按当前进度生成回复草稿"
          : m.changes.join("　"),
      );
      if (m.intent?.kind === "progress") showReply();
    } catch (e) {
      toast(e.message);
      if (e.message.includes("刷新")) waiting = true;
    } finally {
      field.disabled = false;
      running = false;
    }
  }
  function showReply() {
    const version = order.version;
    modal(
      "客户回复草稿",
      `<p>${esc(order.customer)} · ${order.id ? oid(order.id) + " / V" + order.version : "会话预览"}${order.rows.length > 1 ? "<br>仅回复当前商品 · " + esc(current()?.name) : ""}</p><textarea name="draft" rows="6" aria-label="编辑回复" maxlength="1500" required>${esc(reply())}</textarea><p class="forecastNote">仅复制文字，不会发送微信。请先核对商品与交期。</p>`,
      "复制回复",
      async ({ draft }) => {
        if (
          order.id &&
          (await api("link/watch?id=" + order.id)).version !== version
        )
          throw Error("进度已更新，请关闭后重新生成回复");
        await navigator.clipboard.writeText(draft);
        toast("已复制，未发送");
      },
    );
  }
  function plan() {
    const seen = new Set();
    const inputs = order.rows
      .map((r, i) => {
        const k = stockKey(r),
          v = rowStock(r),
          locked = !order.demo && v != null;
        if (seen.has(k))
          return `<p>${esc(r.name)} · 需求 ${r.qty} ${esc(r.unit)}，沿用同编码余量</p>`;
        seen.add(k);
        return field(
          "stock" + i,
          esc(r.name) + " · 需求 " + r.qty + esc(r.unit) + " / 当前可用",
          v ?? "",
          'type="number" min="0" max="10000000" step="0.000001" required' +
            (locked ? " readonly" : ""),
        );
      })
      .join("");
    const revisionSeen = revision;
    modal(
      "分配库存 · " + oid(order.id),
      inputs +
        field(
          "owner",
          "计调负责人",
          order.demo ? "陈师傅" : "",
          "required maxlength=32",
        ) +
        field("due", "承诺送达", time(720), 'type="datetime-local" required') +
        '<div id="impact" class="impact"></div>',
      "确认预留并生成任务",
      async (data) => {
        const free = Object.fromEntries(
          order.rows.flatMap((r, i) =>
            Object.hasOwn(data, "stock" + i)
              ? [[r.line, data["stock" + i]]]
              : [],
          ),
        );
        await change({
          op: "plan",
          free,
          revision: revisionSeen,
          owner: data.owner,
          due: data.due,
        });
      },
    );
    function update() {
      localStock.clear();
      for (const [i, r] of order.rows.entries()) {
        const input = $("#fields [name=stock" + i + "]");
        if (input)
          localStock.set(
            stockKey(r),
            input.validity.valid ? input.valueAsNumber : null,
          );
      }
      $("#impact").innerHTML =
        (order.demo ? "本单使用模拟库存" : "将占用对应库存") +
        "<br>" +
        stock()
          .map(
            ({ base, short }, i) =>
              esc(order.rows[i].name) +
              (base == null
                ? " 待盘点"
                : "　预留 " +
                  base +
                  " · 需调 " +
                  short +
                  esc(order.rows[i].unit)),
          )
          .join("<br>");
    }
    $("#fields").addEventListener("input", update);
    dialog.addEventListener(
      "close",
      () => {
        $("#fields").removeEventListener("input", update);
        localStock.clear();
      },
      { once: true },
    );
    update();
  }
  async function action(op, b) {
    if (op === "refresh") {
      await watch(true);
      return;
    }
    if (op === "reply") return showReply();
    if (op === "related") return showRelated();
    if (op === "item") return focusRow(+b);
    if (op.startsWith("src")) return focusRow(+b, +op.slice(3));
    const jump = {
      warehouse: ".twinStage",
      feed: ".feed",
      tasks: "#decisions",
    }[op];
    if (jump) return $(jump).scrollIntoView({ block: "start" });
    if (op === "message") {
      const m = order.messages.find((m) => m.id === +b),
        ids = idsFor(m);
      if (m.intent?.kind === "progress") return showReply();
      if (!ids.length) {
        selected = m.id;
        renderFeed(true);
        return toast(m.changes.join(" · ") || "该消息没有在办商品行");
      }
      const index = ids.includes(active) ? active : ids[0];
      return focusRow(index, m.id);
    }
    if (stale || running) return toast("请先刷新核对最新进度");
    if (op === "ack") {
      const msg = outstanding().find((m) => m.id === +b);
      if (!msg) return;
      modal(
        "核对客户留言",
        `<p>${esc(msg.author)} · ${esc(msg.time)}<br>${esc(msg.text)}</p><p>${esc(msg.changes[0])}</p>` +
          field("note", "人工处理结果", "", "required maxlength=100") +
          "<p>仅记录核对结果，涉及实物退回、减量或补单仍需分别处理。</p>",
        "记录处理结果",
        async (data) => {
          setOrder(
            await api("action", {
              action: "acknowledge",
              id: order.id,
              version: order.version,
              mid: msg.id,
              note: data.note,
            }),
          );
          toast("处理结果已留档，库存未变");
        },
      );
      return;
    }
    if (op === "review") {
      await materialize();
      location.href = "/?id=" + order.id;
      return;
    }
    if (op === "confirm") {
      const reviewed = order.version;
      modal(
        "确认客户订单",
        `<p>${esc(order.customer)}</p><div class="checklist">${order.rows.map((r) => `<p>${esc(r.name)} <b>${r.qty} ${esc(r.unit)}</b></p>`).join("")}</div><p>仅确认订购明细。下一步核对可用量和送达时间，再分配库存。${order.id ? "" : "本次将保留一张独立模拟单。"}</p>`,
        "确认订单",
        async () => {
          await materialize();
          if (reviewed != null && order.version !== reviewed)
            throw Error("订单版本已变化，请重新核对");
          setOrder(
            await api("action", {
              action: "confirm",
              id: order.id,
              version: order.version,
            }),
          );
          toast("订单已确认，尚未预留库存");
        },
      );
    }
    if (op === "plan") plan();
  }
  async function saved(payload) {
    if (!order.plan) await refreshStock();
    setOrder(order);
    if (payload.op === "plan") view("overview");
    if (["send", "pick"].includes(payload.op))
      view(payload.op === "pick" ? "dock" : "overview");
    if (payload.op === "receive") view("old");
    if (payload.op === "sign") view("overview");
    toast(
      oid(order.id) +
        " · " +
        (order.plan ? lineStatus(current(), task()) : "待分配") +
        " · V" +
        order.version,
    );
  }
  async function watch(force = false) {
    if (
      !order?.id ||
      checking ||
      loading ||
      running ||
      (document.hidden && !force)
    )
      return;
    checking = true;
    const id = order.id,
      version = order.version;
    try {
      const info = await api("link/watch?id=" + id);
      if (loading || running || id !== order.id || order.version !== version)
        return;
      successor = info.successor;
      $("#follow").hidden = !successor;
      if (successor)
        $("#follow").innerHTML =
          `同一微信会话另有新订单，当前单保留原进度。 <a href="${link(successor)}">查看 ${oid(successor)}</a>`;
      const updated = info.version !== version;
      if (
        updated ||
        (info.revision !== revision && !order.plan) ||
        force ||
        waiting
      ) {
        if (dialog.open) {
          waiting = true;
          return;
        }
        const [fresh, data] = await Promise.all([
          api("order?id=" + id),
          api("goods"),
        ]);
        if (
          loading ||
          running ||
          dialog.open ||
          order.id !== id ||
          order.version !== version
        )
          return;
        goods = data.goods;
        store = new Map(goods.map((g) => [g.sku, g]));
        revision = data.revision;
        const newMessage = fresh.messages.length > order.messages.length;
        setOrder(fresh, newMessage);
        waiting = false;
        if (updated)
          toast(
            newMessage
              ? "收到新消息，已更新预演"
              : "仓库进度已同步 · V" + fresh.version,
          );
      }
      stale = false;
      $("#network").hidden = true;
    } catch {
      stale = true;
      waiting = true;
      $("#network").hidden = false;
      $("#network").innerHTML =
        "本机连接中断，当前显示上次进度。" +
        btn("link:refresh", "重新连接", "refresh");
    } finally {
      checking = false;
    }
  }
  return {
    start,
    action,
    saved,
    view,
    suggest,
    zone: zoneClick,
    ready: () => !stale && !running,
  };
})();
