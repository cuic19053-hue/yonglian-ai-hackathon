// Optional cross-repository contract test. Only the kitchen reconciliation source is needed.
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { reconcileFiles } from "../../yonglian-kitchen-sandbox/app/src/rice-reconcile.js";
const source = String.raw`
import csv,io,server,fulfillment as f,demo,tempfile,json
from pathlib import Path

def file(s,n,k="order"):
    return dict(name=n+".csv",rows=list(csv.reader(io.StringIO(f.export(s,k).decode("utf-8-sig")))))

with tempfile.TemporaryDirectory() as d:
    server.DATA=Path(d)
    demo.seed()
    with server.database() as db:
        s=server.create(db,"测试学校")
        server.ingest(db,s,"西红柿20斤")
        server.change(db,s,dict(action="confirm"))
        pair=dict(before=file(s,"A"))
        server.save(db,s,*f.prepare(db,s,dict(owner="模拟计调",free={"1":20},revision=f.revision(db),due="2026-12-20T09:00")))
        def act(op,**kw):
            server.save(db,s,*f.step(db,s,dict(line="1",op=op,note="模拟核对",**kw)))
        act("pick",qty=15)
        pair["prep"]=file(s,"P","prep")
        act("amend",qty=12)
        act("approve",back=3)
        pair["after"]=file(s,"B")
        assert f.inventory(db)["YL-0101"]["free"]==8
        assert s["plan"]["lines"][0]["picked"]==12
        s=server.load(db,2)
        orig=json.loads(db.execute("select state from history where oid=2 and version=2").fetchone()[0])
        print(json.dumps([pair,dict(before=file(orig,"1"),after=file(s,"2"),prep=file(s,"3","prep"))]))
`;
const results = JSON.parse(
  execFileSync("python3", ["-c", source], { encoding: "utf8" }),
).map(reconcileFiles);
for (const result of results) {
  assert.equal(result.blocked, false, result.issues.join("; "));
  for (const line of result.lines)
    assert.equal(line.blocked, false, line.issues.join("; "));
}
const first = results[0].lines[0];
assert.deepEqual([first.keep, first.toReturn, first.toPick], [12, 3, 0]);
assert.equal(results[1].lines.length, 4);
console.log(
  "Warehouse handover OK: keep 12, return 3, pick 0. Four mixed packing lines also accepted.",
);
