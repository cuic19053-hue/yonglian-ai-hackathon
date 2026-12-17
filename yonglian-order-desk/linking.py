"""Order-linked messages. Inventory changes always require a warehouse confirmation."""

import json
import re

import fulfillment as flow
from engine import MATCH, NUM, PRODUCT, UNCERTAIN, UNIT, normalized, number


def instruction(text, confirmed=False):
    text = re.sub(r"\s+", "", normalized(text)).rstrip("。!")
    if re.fullmatch(
        r"(?:请问)?(?:剩下的|余下的|剩余的|剩下的货|补货|剩下那批|这单)(?:大概)?(?:什么时候|几点|多久)(?:能)?(?:到|到货|送到|送达)[呀呢啊?]*",
        text,
    ):
        return {"kind": "progress"}
    # Keep even a poorly formed first-trip quantity out of the order parser.
    uncertain = {"kind": "check"} if "先送" in text else None
    if UNCERTAIN.search(text) or len(text) > 100:
        return uncertain
    if confirmed:
        cancel = re.fullmatch(
            rf"(?:请|麻烦)?(?:取消({PRODUCT.pattern})|({PRODUCT.pattern})(?:不要了|取消|不用了))",
            text,
        )
        if cancel:
            return {"kind": "cancel", "product": cancel[1] or cancel[2]}
    match = re.fullmatch(
        rf"(?:请|麻烦)?({PRODUCT.pattern})?先送({PRODUCT.pattern})?({NUM})({UNIT})({PRODUCT.pattern})?(?:吧|哈)?",
        text,
    )
    if match:
        first, middle, qty, unit, last = match.groups()
        names = [n for n in (first, middle, last) if n]
        if len(names) <= 1:
            try:
                value = flow.amount(number(qty))
            except (ValueError, OverflowError):
                return uncertain
            return {
                "kind": "partial",
                "qty": value,
                "unit": unit,
                "product": names[0] if names else "",
            }
    return uncertain


def bind(s, intent):
    """A note is an instruction for human review, never an order-quantity edit."""
    if intent["kind"] == "progress":
        return "询问配送进度 · 未改订量"
    if intent["kind"] == "check":
        return "先送要求待核 · 请核实商品、单位和首批数量，原订量不变"
    token = intent["product"]
    candidates = MATCH.get(token, [])
    lines = [
        r
        for r in flow.order_lines(s)
        if not r.get("cancelled")
        and (not token or r["name"] in candidates)
        and r["unit"] == intent["unit"]
    ]
    if len(lines) != 1 or (token and len(candidates) != 1):
        return "先送要求待核 · 未明确对应商品或单位"
    r = lines[0]
    if s.get("plan"):
        t = next(t for t in s["plan"]["lines"] if t["line"] == r["line"])
        if t["sent"] or t.get("amend"):
            return "首批已发车或本行暂停，需人工核实后续配送要求"
    if intent["qty"] > r["qty"]:
        return "先送要求待核 · 数量超过订量"
    intent.update(line=r["line"], name=r["name"])
    return f"{r['name']} 先送 {flow.fmt(intent['qty'])}{r['unit']} · 订量不变"


def request_cancel(s, m, intent):
    """Stage one unambiguous cancellation, preserving the original line and quantities."""
    candidates = MATCH.get(intent["product"], [])
    rows = [
        (i, r)
        for i, r in enumerate(s["rows"])
        if r["name"] in candidates and not r.get("cancelled")
    ]
    if len(candidates) != 1 or len(rows) != 1:
        intent["manual"] = True
        return ["取消请求待核 · 未找到唯一有效商品，保留原单"]
    i, r = rows[0]
    intent.update(line=r["line"], name=r["name"])
    if not s.get("plan"):
        # Put the unallocated order back into supervised review. No stock to release.
        if s.get("message_rows"):
            s["rows"] = s.pop("message_rows")
            r = s["rows"][i]
        s["confirmed"] = False
        s["seq"] += 1
        s["pending"].append(
            dict(
                id=s["seq"],
                mid=m["id"],
                reason="客户要求取消，请核实原商品",
                raw=m["text"],
                choices=[r["name"]],
                qty=r["qty"],
                unit=r["unit"],
                mode="remove",
                target=r["name"],
            )
        )
        return ["取消请求待核 · 尚未预留库存"]
    t = s["plan"]["lines"][i]
    if t["line"] != r["line"]:
        raise ValueError("订单行号不一致，请复核")
    if t.get("amend"):
        intent["manual"] = True
        return ["已有待核变更，本行仍暂停，请合并核对原话"]
    if t["sent"] or t["arrived"]:
        intent["manual"] = True
        return ["已有发车或到仓记录，不能直接取消。请人工核对退货或减量"]
    t["amend"] = dict(
        cancel=True,
        qty=0,
        back=t["picked"],
        refund=t["base"],
        reduction=t["short"],
        note=m["text"][:100],
        mid=m["id"],
    )
    return [
        f"{r['name']} 取消待核 · 暂停本行，待退拣 {flow.fmt(t['picked'])}{r['unit']}，待释放 {flow.fmt(t['base'])}{r['unit']}"
    ]


def acknowledge(s, b):
    mid = b["mid"]
    m = next((m for m in s["messages"] if m["id"] == mid), None)
    records = s.setdefault("link_reviews", {})
    if not m or not m.get("intent", {}).get("manual") or str(mid) in records:
        raise ValueError("该消息无需再次核对")
    note = flow.label(b.get("note"), 100)
    records[str(mid)] = note
    return "人工核对配送留言", [m["text"][:120], note, "未改变订单或库存"]


def related(db, s, line):
    r = next((r for r in flow.order_lines(s) if r["line"] == line), None)
    if not r or not r["sku"]:
        return []
    result = []
    for (raw,) in db.execute(
        "SELECT state FROM orders WHERE demo=? AND json_extract(state,'$.confirmed')=1 ORDER BY id DESC",
        (int(s["demo"]),),
    ):
        other = json.loads(raw)
        if other["id"] == s["id"]:
            continue
        for i, row in enumerate(flow.order_lines(other)):
            if row["sku"] != r["sku"] or row["unit"] != r["unit"]:
                continue
            if row.get("spec") and r.get("spec") and row["spec"] != r["spec"]:
                continue
            t = other["plan"]["lines"][i] if other.get("plan") else None
            if t and t["signed"] == row["qty"]:
                continue
            result.append(
                dict(
                    id=other["id"],
                    customer=other["customer"],
                    line=row["line"],
                    qty=row["qty"],
                    spec=row.get("spec", ""),
                    signed=t["signed"] if t else 0,
                    missing=flow.fmt(flow.dec(t["short"]) - flow.dec(t["arrived"]))
                    if t
                    else None,
                )
            )
    return result


def watch(db, s):
    next_id = None
    if s.get("wx_route"):
        latest = db.execute(
            "SELECT oid FROM wx_routes WHERE route=? AND oid>?",
            (s["wx_route"], s["id"]),
        ).fetchone()
        if latest:
            next_id = latest[0]
    return dict(version=s["version"], revision=flow.revision(db), successor=next_id)
