"""Local SKU mapping and distribution. All writes run inside the order transaction."""

import csv
import io
import json
import re
from datetime import datetime
from decimal import Decimal, InvalidOperation
from difflib import SequenceMatcher
from unicodedata import normalize

from engine import CATALOG, ITEMS, MATCH


def setup(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS goods(sku TEXT PRIMARY KEY, record TEXT NOT NULL, free TEXT);
    CREATE TABLE IF NOT EXISTS sku_links(customer TEXT, signature TEXT, sku TEXT, demo INTEGER,
      PRIMARY KEY(customer,signature,demo));
    CREATE TABLE IF NOT EXISTS school_orders(customer TEXT, external TEXT, oid INTEGER UNIQUE,
      PRIMARY KEY(customer,external));
    CREATE TABLE IF NOT EXISTS inventory_log(id INTEGER PRIMARY KEY, at TEXT, reason TEXT, details TEXT);
    """)
    for p in CATALOG:
        spec = {"大米": "25kg/袋", "牛奶": "250ml×24", "鸡蛋": "30枚/板"}.get(
            p["name"], ""
        )
        db.execute(
            "INSERT OR IGNORE INTO goods VALUES(?,?,NULL)",
            (
                p["sku"],
                json.dumps(dict(p, spec=spec)),
            ),
        )


def label(x, n=60, optional=False):
    value = str(x if x is not None else "").strip()
    if (
        (not optional and not value)
        or len(value) > n
        or any(ord(c) < 32 for c in value)
    ):
        raise ValueError(f"请填写有效字段，长度不超过 {n} 字")
    return value


def dec(value):
    return Decimal(str(value))


def amount(x, allow_zero=False):
    try:
        d = dec(x)
        if (
            not d.is_finite()
            or d < 0
            or d > 10000000
            or (d == 0 and not allow_zero)
            or d != d.quantize(Decimal("0.000001"))
        ):
            raise ValueError
        return float(d) if d else 0
    except (InvalidOperation, ValueError, OverflowError):
        raise ValueError(
            "数量须为有效数字，最多六位小数，不能为负或超过一千万"
        ) from None


def fmt(q):
    return format(dec(q).normalize(), "f")


def stamp(x):
    try:
        return datetime.strptime(str(x), "%Y-%m-%dT%H:%M").strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        raise ValueError("请选择日期和时间") from None


def inventory(db):
    return {
        sku: dict(json.loads(record), free=None if free is None else float(free))
        for sku, record, free in db.execute(
            "SELECT sku,record,free FROM goods ORDER BY sku"
        )
    }


def revision(db):
    return db.execute("SELECT coalesce(max(id),0) FROM inventory_log").fetchone()[0]


def journal(db, reason, details):
    db.execute(
        "INSERT INTO inventory_log(at,reason,details) VALUES(datetime('now','localtime'),?,?)",
        (reason, json.dumps(details, ensure_ascii=False)),
    )


def key(x):
    return re.sub(r"\s+", "", normalize("NFKC", x)).casefold()


def save_goods(db, b):
    if b["revision"] != revision(db):
        raise ValueError("库存刚有变动，请刷新后重新核对可用量")
    goods = inventory(db)
    updated = {}
    if not 1 <= len(b["rows"]) <= 2000:
        raise ValueError("请导入 1 至 2000 行商品")
    for i, row in enumerate(b["rows"], 2):
        try:
            sku = label(row["sku"])
            name = label(row["name"], 50)
            unit = label(row["unit"], 12)
            spec = label(row.get("spec"), 60, True)
            aliases = label(row.get("aliases"), 250, True)
            if sku in updated:
                raise ValueError("商品编码重复")
            if sku.startswith(("=", "+", "-", "@")):
                raise ValueError("编码不能以公式符号开头")
            old = goods.get(sku)
            if old and (name, unit, spec) != (old["name"], old["unit"], old["spec"]):
                raise ValueError(f"{sku} 已有不同品名、规格或单位，换品请使用新编码")
            free = amount(row["free"], True)
            rec = dict(
                sku=sku,
                name=name,
                unit=unit,
                spec=spec,
                aliases=re.split(r"[,，、| ]+", aliases)
                if aliases
                else (old or {}).get("aliases", []),
                art=ITEMS.get(name, {}).get("art", "other"),
            )
            updated[sku] = [old and old["free"], free]
            db.execute(
                "INSERT OR REPLACE INTO goods VALUES(?,?,?)",
                (sku, json.dumps(rec), fmt(free)),
            )
        except ValueError as e:
            raise ValueError(f"商品第 {i} 行 · {e}") from e
    journal(db, "导入可用库存", updated)
    return {"count": len(updated)}


def signature(row):
    return json.dumps(
        [row["code"], row["name"], row["spec"], row["unit"]], ensure_ascii=False
    )


def original_fields(row):
    return {
        k: label(row.get(k), 160, True)
        for k in ("line", "code", "name", "spec", "qty", "unit")
    }


def platform_rows(b):
    rows = []
    seen = set()
    if not 1 <= len(b["rows"]) <= 500:
        raise ValueError("一张学校订单请导入 1 至 500 行")
    for i, r in enumerate(b["rows"], 2):
        try:
            line = label(r.get("line") or str(i - 1))
            if line in seen:
                raise ValueError("平台行号重复")
            seen.add(line)
            rows.append(
                dict(
                    line=line,
                    code=label(r.get("code"), 60, True),
                    name=label(r["name"]),
                    spec=label(r.get("spec"), 60, True),
                    qty=amount(r["qty"]),
                    unit=label(r["unit"], 12),
                )
            )
            if "raw" in r:
                rows[-1]["raw"] = original_fields(r["raw"])
        except ValueError as e:
            raise ValueError(f"平台第 {i} 行 · {e}") from e
    return rows


def recommend(r, goods, remembered):
    name = key(r["name"])
    ranked = []
    fuzzy = []
    for p in goods.values():
        direct = p["sku"] == r["code"]
        equal = key(p["name"]) == name
        alias = name in [key(a) for a in p["aliases"]] or p["name"] in MATCH.get(
            r["name"], []
        )
        spec_ok = key(r["spec"]) == key(p["spec"])
        unit_ok = key(r["unit"]) == key(p["unit"])
        if p["sku"] == remembered:
            score, why = 150, "该客户已确认"
        elif direct or equal or alias:
            score, why = (
                (100, "编码相同")
                if direct
                else ((90, "品名相同") if equal else (86, "别名匹配"))
            )
        else:
            # Similar spelling is only useful when no code, name or alias matched.
            if not ranked:
                fuzzy.append(p)
            continue
        if spec_ok:
            score += 12
        if unit_ok:
            score += 8
        if not unit_ok:
            why += " · 单位不同"
        if not spec_ok:
            why += " · 核规格"
        if direct and not (equal or alias):
            why += " · 核品名"
        ranked.append(
            (
                score,
                p["sku"],
                why,
                unit_ok and (remembered == p["sku"] or (spec_ok and (equal or alias))),
            )
        )
    if not ranked:
        for p in fuzzy:
            ratio = SequenceMatcher(None, name, key(p["name"])).ratio()
            if ratio >= 0.55:
                ranked.append((round(60 * ratio), p["sku"], "品名相近，请核实", False))
    ranked.sort(key=lambda v: -v[0])
    result = dict(sku="", reason="待选择商品", candidates=[v[1] for v in ranked[:5]])
    if ranked:
        score, sku, why, ok = ranked[0]
        tied = len(ranked) > 1 and ranked[1][0] == score
        result.update(
            sku=sku if ok and not tied else "", reason="多个候选" if tied else why
        )
    return result


def preview(db, b):
    customer = label(b["customer"], 50)
    rows = platform_rows(b)
    links = dict(
        db.execute(
            "SELECT signature,sku FROM sku_links WHERE customer=? AND demo=?",
            (customer, int(bool(b.get("demo")))),
        )
    )
    goods = inventory(db)
    return [dict(r, **recommend(r, goods, links.get(signature(r)))) for r in rows]


def mapped_rows(db, customer, demo, rows, b):
    """Only SKU decisions are reusable. Quantities always come from this order."""
    goods = inventory(db)
    resolved = []
    changes = []
    decisions = {}
    if len(rows) != len(b["rows"]):
        raise ValueError("明细行数有变动，请重新核对")
    for r, choice in zip(rows, b["rows"]):
        if r["line"] != str(choice.get("line", r["line"])):
            raise ValueError("明细行号有变动，请重新核对")
        g = goods.get(choice.get("sku"))
        if not g:
            raise ValueError("第 " + r["line"] + " 行尚未选择内部商品")
        qty = (
            amount(choice.get("converted"))
            if key(r["unit"]) != key(g["unit"])
            else r["qty"]
        )
        k = signature(r)
        if k in decisions and decisions[k] != g["sku"]:
            raise ValueError("相同商品对应不同内部编码，请补全规格或编码")
        decisions[k] = g["sku"]
        if b.get("remember"):
            db.execute(
                "INSERT OR REPLACE INTO sku_links VALUES(?,?,?,?)",
                (customer, k, g["sku"], int(demo)),
            )
        resolved.append(
            dict(
                line=r["line"],
                sku=g["sku"],
                name=g["name"],
                spec=g["spec"],
                qty=qty,
                unit=g["unit"],
                origin=r,
                mid=1,
                source_ids=[1],
            )
        )
        changes.append(
            f"{r['name']} {fmt(r['qty'])}{r['unit']} → {g['sku']} {g['name']} {fmt(qty)}{g['unit']}"
        )
    return resolved, changes


def remap_chat(db, s, b):
    if s.get("external") or s.get("plan") or not s["confirmed"]:
        raise ValueError("请从已确认、未分配的消息单进入")
    original = s.setdefault("message_rows", s["rows"])
    raw = platform_rows({"rows": original})
    mapped, changes = mapped_rows(db, s["customer"], s["demo"], raw, b)
    for r, source in zip(mapped, original):
        r.update(mid=source["mid"], source_ids=source["source_ids"])
    s["rows"] = mapped
    return "核对消息与内部档案", changes


def school(db, b, create, save, now):
    customer = label(b["customer"], 50)
    external = label(b["external"])
    rows = platform_rows(b)
    demo = bool(b.get("demo"))
    if not demo:
        existing = db.execute(
            "SELECT oid FROM school_orders WHERE customer=? AND external=?",
            (customer, external),
        ).fetchone()
        if existing and existing[0] != b.get("revise"):
            raise ValueError(
                f"平台单号已导入为 YR-{existing[0]:05}，请从调货配送查看或重新映射"
            )
    if b.get("revise"):
        previous = db.execute(
            "SELECT state FROM orders WHERE id=?", (b["revise"],)
        ).fetchone()
        s = json.loads(previous[0]) if previous else {}
        if (
            not s.get("external")
            or s.get("plan")
            or s["version"] != b.get("version")
            or (customer, external, demo) != (s["customer"], s["external"], s["demo"])
        ):
            raise ValueError("原单已变化或已进入配送，请重新打开")
        if [r["line"] for r in rows] != [r["line"] for r in s["rows"]]:
            raise ValueError("重新映射不能替换原订单行号")
        for r, old in zip(rows, s["rows"]):
            origin = old["origin"]
            if "raw" in origin or original_fields(r) != original_fields(origin):
                r["raw"] = origin.get("raw", original_fields(origin))
    else:
        s = create(db, customer)
        s.update(demo=demo, external=external)
        db.execute("UPDATE orders SET demo=? WHERE id=?", (int(demo), s["id"]))
        if not demo:
            db.execute(
                "INSERT INTO school_orders VALUES(?,?,?)", (customer, external, s["id"])
            )
    s["rows"], changes = mapped_rows(db, customer, demo, rows, b)
    for r in rows:
        if r.get("raw"):
            changes.append(
                f"原表第 {r['line']} 行 · " + json.dumps(r["raw"], ensure_ascii=False)
            )
    mid = len(s["messages"]) + 1
    for r in s["rows"]:
        r.update(mid=mid, source_ids=list(range(1, mid + 1)))
    s["messages"].append(
        dict(
            id=mid,
            text="\n".join(changes),
            kind="file",
            name=external,
            author="阳光平台",
            time=now()[11:16],
            changes=changes,
        )
    )
    s.update(confirmed=True, confirmed_at=now())
    return save(db, s, "人工确认平台映射", changes)


def line_sku(row):
    p = ITEMS.get(row["name"])
    return row.get("sku") or (p["sku"] if p and p["unit"] == row["unit"] else "")


def order_lines(s):
    for i, r in enumerate(s["rows"], 1):
        yield dict(r, line=r.get("line", str(i)), sku=line_sku(r))


def prepare(db, s, b):
    if not s["confirmed"] or s.get("plan"):
        raise ValueError("仅已确认且未分配的订单可以安排调货")
    goods = inventory(db)
    due = stamp(b["due"])
    owner = label(b["owner"], 32)
    if not s["demo"] and revision(db) != b.get("revision"):
        raise ValueError("可用库存已变化，请刷新核对后再分配")
    lines = []
    changes = []
    remaining = {}
    for r in order_lines(s):
        sku = r["sku"]
        # Manually entered goods may have no internal SKU. Their counts are per order.
        tracked = sku in goods and goods[sku]["unit"] == r["unit"] and not s["demo"]
        pool = (sku, r["unit"]) if sku else (r["name"], r["unit"])
        if pool not in remaining:
            qty = goods[sku]["free"] if tracked else None
            if qty is None:
                qty = amount(b["free"].get(r["line"]), True)
            remaining[pool] = dec(qty)
        base = min(remaining[pool], dec(amount(r["qty"])))
        remaining[pool] -= base
        shortage = dec(r["qty"]) - base
        lines.append(
            dict(
                line=r["line"],
                base=float(base),
                short=float(shortage),
                arrived=0,
                picked=0,
                sent=0,
                signed=0,
                source="",
                owner=owner,
                eta="",
                tracked=tracked,
            )
        )
        changes.append(
            f"{r['name']} 分配 {fmt(base)}{r['unit']}，缺 {fmt(shortage)}{r['unit']}"
        )
        if tracked:
            db.execute(
                "UPDATE goods SET free=? WHERE sku=?", (fmt(remaining[pool]), sku)
            )
    if not s["demo"]:
        journal(db, f"订单 {s['id']} 预留", changes)
    s["plan"] = dict(due=due, owner=owner, lines=lines)
    return "分配库存并生成调货任务", changes


def amend(db, s, r, t, b, title):
    """Freeze a single line until the physical quantity and supplier change agree."""
    op = b["op"]
    pending = t.get("amend")
    unit = r["unit"]
    if op == "amend":
        if pending or t["signed"] == r["qty"]:
            raise ValueError("该行已经签完或有待复核的改量")
        if r.get("origin", {}).get("unit", unit) != unit:
            raise ValueError("该行经过人工换算，请另行核对原单位与退补单")
        old, target = dec(r["qty"]), dec(amount(b["qty"]))
        if target >= old or target < max(dec(t["sent"]), dec(t["arrived"])):
            raise ValueError(
                "仅支持减量，不能少于已发或已到仓的数量。已发部分请另走退货流程"
            )
        # Keep actual receipts and reduce the unreceived balance first.
        base = min(dec(t["base"]), target - dec(t["arrived"]))
        refund = dec(t["base"]) - base
        reduction = old - target - refund
        back = max(Decimal(0), dec(t["picked"]) - target)
        note = label(b.get("note"), 100)
        t["amend"] = dict(
            qty=float(target),
            back=float(back),
            refund=float(refund),
            reduction=float(reduction),
            note=note,
        )
        return "提出减量，暂停本行", [
            title,
            f"{fmt(old)} → {fmt(target)}{unit} · 待退拣 {fmt(back)}{unit} · 释放预留 {fmt(refund)}{unit} · 减调 {fmt(reduction)}{unit}",
            note,
        ]
    if not pending:
        raise ValueError("没有待复核改量")
    if op == "reject":
        del t["amend"]
        return ("撤回取消申请" if pending.get("cancel") else "撤回减量申请"), [
            title,
            "维持原数量和预留",
            label(b.get("note"), 100),
        ]
    if op != "approve":
        raise ValueError("本行因改单暂停，请先复核退拣或撤回申请")
    if amount(b.get("back"), True) != pending["back"]:
        raise ValueError("实退数量与待退拣不符")
    if pending["reduction"] and t["source"] and b.get("adjusted") != "yes":
        raise ValueError("请先联系调货方，确认调减未到仓数量")
    note = label(b.get("note"), 100)
    old = r["qty"]
    r.setdefault("original_qty", old)
    r["qty"] = pending["qty"]
    if pending.get("cancel"):
        r["cancelled"] = True
        r["source_ids"] = list(dict.fromkeys([*r["source_ids"], pending["mid"]]))
    for field, k in [("picked", "back"), ("base", "refund"), ("short", "reduction")]:
        t[field] = float(dec(t[field]) - dec(pending[k]))
    if t["tracked"] and pending["refund"]:
        sku = line_sku(r)
        free = db.execute("SELECT free FROM goods WHERE sku=?", (sku,)).fetchone()[0]
        db.execute(
            "UPDATE goods SET free=? WHERE sku=?",
            (fmt(dec(free) + dec(pending["refund"])), sku),
        )
        journal(
            db,
            "减量释放预留",
            dict(order=s["id"], line=r["line"], sku=sku, qty=pending["refund"]),
        )
    del t["amend"]
    return ("取消复核完成" if pending.get("cancel") else "减量复核完成"), [
        title,
        f"{fmt(old)} → {fmt(r['qty'])}{unit} · 已退拣 {fmt(pending['back'])}{unit} · 释放预留 {fmt(pending['refund'])}{unit} · 减调 {fmt(pending['reduction'])}{unit}",
        pending["note"],
        note,
    ]


def step(db, s, b, *, batch=None):
    plan = s.get("plan")
    if not plan:
        raise ValueError("请先分配库存")
    op = b["op"]
    if op == "release":
        if any(
            t["arrived"]
            or t["picked"]
            or t["source"]
            or t.get("amend")
            or "original_qty" in r
            for t, r in zip(plan["lines"], s["rows"])
        ):
            raise ValueError("已有调货或拣货记录，不能直接解除分配")
        for row, t in zip(order_lines(s), plan["lines"]):
            if t["tracked"]:
                free = db.execute(
                    "SELECT free FROM goods WHERE sku=?", (row["sku"],)
                ).fetchone()[0]
                db.execute(
                    "UPDATE goods SET free=? WHERE sku=?",
                    (fmt(dec(free) + dec(t["base"])), row["sku"]),
                )
        del s["plan"]
        if not s["demo"]:
            journal(db, "解除分配", s["id"])
        return "解除分配", ["已退回预留库存"]
    idx = next((i for i, t in enumerate(plan["lines"]) if t["line"] == b["line"]), None)
    if idx is None:
        raise ValueError("未找到对应商品行")
    t = plan["lines"][idx]
    r = s["rows"][idx]
    title = f"第 {t['line']} 行 · {r['name']}"
    if str(r.get("line", idx + 1)) != t["line"]:
        raise ValueError("订单行与任务不一致，请复核")
    if op in ("amend", "approve", "reject") or t.get("amend"):
        return amend(db, s, r, t, b, title)
    if t.get("batch"):
        if op == "receive" and batch != t["batch"]:
            raise ValueError("合并调货须在缺货工作台按批次登记到仓")
        if op == "request" and label(b["source"]) != t["source"]:
            raise ValueError("合并调货的来源已锁定")
    if batch and op == "request":
        t["batch"] = batch
    if t.get("batch") and op in ("request", "receive"):
        title += " · " + t["batch"]
    if op == "request":
        if t["short"] <= t["arrived"]:
            raise ValueError("该行无需调货")
        if t["arrived"] and label(b["source"]) != t["source"]:
            raise ValueError("已分批到仓，不能改写该批来源")
        if (label(b["source"]), label(b["owner"]), stamp(b["eta"])) == (
            t["source"],
            t["owner"],
            t["eta"],
        ):
            raise ValueError("调货安排没有变化，无需重复登记")
        t.update(
            source=label(b["source"]), owner=label(b["owner"], 32), eta=stamp(b["eta"])
        )
        return "登记调货安排", [
            title,
            f"{t['source']} · {t['owner']} · 预计 {t['eta'].replace('T', ' ')} 到仓",
        ]
    field, event, maximum = {
        "receive": (
            "arrived",
            "调货到仓",
            dec(t["short"]) - dec(t["arrived"]) if t["source"] else Decimal(0),
        ),
        "pick": (
            "picked",
            "拣货完成",
            dec(t["base"]) + dec(t["arrived"]) - dec(t["picked"]),
        ),
        "send": (
            "sent",
            "补送出库" if t["sent"] else "首批出库",
            dec(t["picked"]) - dec(t["sent"]),
        ),
        "sign": ("signed", "客户签收", dec(t["sent"]) - dec(t["signed"])),
    }[op]
    qty = dec(amount(b["qty"]))
    if qty > maximum:
        raise ValueError("数量超出当前可操作范围，请核对前序进度")
    note = label(b.get("note"), 100, op == "pick")
    if op == "receive" and b.get("receipt"):
        receipt = label(b["receipt"])
        if key(receipt) in [key(value) for value in t.get("receipts", [])]:
            raise ValueError("该行已登记此入库单号，请勿重复到仓")
        t.setdefault("receipts", []).append(receipt)
        note = receipt + " · " + note
    t[field] = float(dec(t[field]) + qty)
    return event, [title, f"{fmt(qty)}{r['unit']} · {note or t['owner']}"]


def queue(db, now):
    result = []
    for (v,) in db.execute(
        "SELECT state FROM orders WHERE json_extract(state,'$.confirmed')=1 ORDER BY id DESC"
    ):
        s = json.loads(v)
        plan = s.get("plan")
        item = {
            k: s.get(k)
            for k in ("id", "customer", "demo", "external", "updated", "version")
        }
        item.update(
            status="待分配",
            alert="",
            todo=len(s["rows"]),
            total=len(s["rows"]),
            owner="",
            due="",
            missing=[],
            waitOwners=[],
        )
        if plan:
            lines = plan["lines"]
            due = plan["due"]
            item.update(
                owner=plan["owner"],
                due=due,
                total=sum(not r.get("cancelled") for r in s["rows"]),
            )
            waiting = [t for t in lines if t["arrived"] < t["short"]]
            pending = [t for t, r in zip(lines, s["rows"]) if t["signed"] < r["qty"]]
            item["todo"] = len(pending)
            item["waitOwners"] = sorted({t["owner"] for t in waiting})
            item["missing"] = [
                dict(
                    name=r["name"],
                    unit=r["unit"],
                    qty=fmt(dec(t["short"]) - dec(t["arrived"])),
                    eta=t["eta"],
                )
                for t, r in zip(lines, s["rows"])
                if t["arrived"] < t["short"]
            ]
            item["status"] = (
                "已签收"
                if not pending
                else "待调货"
                if any(not t["source"] for t in waiting)
                else "待到仓"
                if waiting
                else "待签收"
                if all(t["sent"] == r["qty"] for t, r in zip(lines, s["rows"]))
                else "待配送"
            )
            if not item["total"]:
                item["status"] = "已取消"
            elif any(t.get("amend") for t in lines):
                item["status"] = "改单待核"
                item["alert"] = "暂停相关行"
            elif pending and due < now:
                item["alert"] = "配送超时"
            elif any(t["eta"] and t["eta"] < now for t in waiting):
                item["alert"] = "到仓超时"
            elif any(t["eta"] > due for t in waiting):
                item["alert"] = "预计迟到"
        if any(
            m.get("intent", {}).get("manual")
            and str(m["id"]) not in s.get("link_reviews", {})
            for m in s["messages"]
        ):
            item["alert"] = "留言待核" + (
                " · " + item["alert"] if item["alert"] else ""
            )
        result.append(item)
    return result


def csv_bytes(rows):
    out = io.StringIO()
    writer = csv.writer(out)
    for row in rows:
        writer.writerow(
            [
                "'" + x
                if isinstance(x, str) and x.lstrip().startswith(("=", "+", "-", "@"))
                else x
                for x in row
            ]
        )
    return out.getvalue().encode("utf-8-sig")


def packing(r):
    # A loose item has no package size. Label the unit basis consistently
    # in both exports so mixed bag/weight orders stay comparable.
    return r.get("spec") or f"按{r['unit']}计（未列规格）"


def export(s, kind="order"):
    if not s["confirmed"]:
        raise ValueError("请先确认订单")
    name = f"YR-{s['id']:05}"
    if any(t.get("amend") for t in s.get("plan", {}).get("lines", [])):
        raise ValueError("存在暂停行，复核或撤回改量后可导出。处理记录可查逐笔流水")
    if kind == "order":
        rows = [
            [
                "订单号",
                "行号",
                "版本",
                "客户",
                "商品编码",
                "商品名称",
                "数量",
                "单位",
                "规格",
                "原消息序号",
                "确认时间",
                "平台单号",
                "来源编码",
                "来源品名",
                "来源规格",
                "来源数量",
                "来源单位",
                "导入原值",
                "减量前数量",
            ]
        ]
        for r in order_lines(s):
            if r.get("cancelled"):
                continue
            source = r.get("origin", {})
            rows.append(
                [
                    name,
                    r["line"],
                    s["version"],
                    s["customer"],
                    r["sku"] or "人工录入",
                    r["name"],
                    fmt(r["qty"]),
                    r["unit"],
                    packing(r),
                    "|".join(map(str, filter(bool, r["source_ids"]))) or "人工",
                    s.get("confirmed_at", s["updated"]),
                    s.get("external", ""),
                    *[
                        source.get(k, "")
                        for k in ("code", "name", "spec", "qty", "unit")
                    ],
                    json.dumps(source["raw"], ensure_ascii=False)
                    if "raw" in source
                    else "",
                    r.get("original_qty", ""),
                ]
            )
    else:
        plan = s.get("plan")
        if not plan:
            raise ValueError("请先分配库存")
        prep = kind == "prep"
        rows = [
            [
                "订单号",
                "行号",
                "备货单号",
                "商品编码",
                "品名",
                "规格",
                "单位",
                "已拣数量",
            ]
            if prep
            else [
                "订单号",
                "行号",
                "客户",
                "商品编码",
                "品名",
                "规格",
                "单位",
                "订购",
                "预留",
                "需调",
                "调货来源",
                "负责人",
                "预计到仓",
                "已到",
                "已拣",
                "已发",
                "已签",
                "待送",
                "承诺送达",
            ]
        ]
        for r, t in zip(order_lines(s), plan["lines"]):
            if r.get("cancelled"):
                continue
            common = [r["sku"] or "人工录入", r["name"], packing(r), r["unit"]]
            if prep:
                rows.append(
                    [
                        name,
                        r["line"],
                        f"P-{s['id']}-{r['line']}",
                        *common,
                        fmt(t["picked"]),
                    ]
                )
            else:
                rows.append(
                    [
                        name,
                        r["line"],
                        s["customer"],
                        *common,
                        fmt(r["qty"]),
                        fmt(t["base"]),
                        fmt(t["short"]),
                        t["source"],
                        t["owner"],
                        t["eta"],
                        *[fmt(t[k]) for k in ("arrived", "picked", "sent", "signed")],
                        fmt(dec(r["qty"]) - dec(t["sent"])),
                        plan["due"],
                    ]
                )
    return csv_bytes(rows)


def ledger(db, s):
    """One row per changed line and committed version, including the first allocation."""
    if not s["confirmed"]:
        raise ValueError("订单尚未确认")
    rows = [
        [
            "订单号",
            "版本",
            "时间",
            "操作",
            "行号",
            "编码",
            "品名",
            "单位",
            "订购",
            "预留",
            "需调",
            "到仓变动",
            "拣货变动",
            "发出变动",
            "签收变动",
            "累计到仓",
            "当前已拣",
            "累计发出",
            "累计签收",
            "调货来源",
            "负责人",
            "预计到仓",
            "承诺送达",
            "凭证与说明",
        ]
    ]
    previous = {}
    quantities = ("arrived", "picked", "sent", "signed")
    for v, at, event, changes, raw in db.execute(
        "SELECT version,at,event,changes,state FROM history WHERE oid=? AND version<=? ORDER BY version",
        (s["id"], s["version"]),
    ):
        state = json.loads(raw)
        plan = state.get("plan") or {}
        current = {t["line"]: t for t in plan.get("lines", [])}
        for r in order_lines(state):
            t = current.get(r["line"], {})
            last = previous.get(r["line"], {})
            if t == last:
                continue
            deltas = [float(dec(t.get(k, 0)) - dec(last.get(k, 0))) for k in quantities]
            rows.append(
                [
                    f"YR-{s['id']:05}",
                    v,
                    at,
                    event,
                    r["line"],
                    r["sku"],
                    r["name"],
                    r["unit"],
                    r["qty"],
                    t.get("base", 0),
                    t.get("short", 0),
                    *deltas,
                    *[t.get(k, 0) for k in quantities],
                    t.get("source", ""),
                    t.get("owner", ""),
                    t.get("eta", ""),
                    plan.get("due", ""),
                    " / ".join(json.loads(changes))[:500],
                ]
            )
        previous = current
    return csv_bytes(rows)
