import {strict as assert} from 'node:assert'

// The same public controls used in the 90-second walkthroughs. Every project gets a fresh context.
export async function secondTrial(n,tab,page,has){
  const ui=s=>tab.locator(s)
  const click=async s=>ui(s).first().click()
  const tap=async(...labels)=>{for(const name of labels)await tab.getByRole('button',{name}).first().click()}
  const text=async(sel,re)=>{await ui(sel).first().filter({hasText:re}).waitFor({timeout:6000})}
  switch(n){
    case '01':
      await tap('回单交班','新建两单演练')
      await has(/HD-02.*超出 5袋/)
      await ui('[data-sh=edit]').nth(1).click()
      await tab.fill('#shRows [data-f=qty]','10')
      await text('#shDelta',/5 → 0/)
      return '乙车跨单超出 5 袋，第二张从 15 改为 10 后超量为 0。'
    case '02':
      await tab.getByText('到货交接',{exact:true}).first().click()
      await has(/按实到 40/)
      await tap('试改为 17 日到货')
      await has(/按实到 0/)
      await tap('恢复 19 日到货')
      await has(/按实到 40/)
      return '第二车跨换证日，按实到计算的范围缺口为 40、0、40 筐。'
    case '03':
      await click('[data-act="review-project"][data-id="B1"]')
      if(await ui('#ack').count())await tab.check('#ack')
      await click('#modal [type="submit"]')
      await tap('箱价试算')
      await tab.fill('#offernet','7.15')
      await tab.check('#packWhole')
      await click('[data-act="drop-pack"][data-id="B1"]')
      await tab.fill('#drop-loads','1')
      await text('#dropResult',/两种买法箱数相同/)
      await tab.fill('#drop-loads','20')
      await has(/分批后由盈转亏.*多买 19 箱.*798.00.*26.40.*-771.60/)
      return '按 20 批买整箱，多买 19 箱，单品毛利从 +26.40 变为 −771.60 元。'
    case '04':
      await tap('接力演练')
      await click('#modal [data-value="refuse"]')
      await ui('#modal [name=failure]').selectOption('denied')
      await has(/重叠时段跨点/)
      await ui('#modal [name=failure]').selectOption('decline')
      await text('.relay-verdict',/拒接/)
      return '借出方拒绝会限制重叠时段跨点借调，切回本人拒接后重算。'
    case '05':
      await tap('试算分货')
      const amounts=async()=> (await ui('.poolLine output').allTextContents()).map(Number)
      assert.deepEqual(await amounts(),[12,12,12])
      await ui('#poolMethod').selectOption({label:'优先保门店海报'})
      assert.deepEqual(await amounts(),[8,8,20])
      return '同一批 36 斤优先保门店海报，从各 12 斤改为线上 8 斤、社群 8 斤、门店 20 斤。'
    case '06':
      for(const a of ['confirmReq','go:2','quote','accept','go:3','confirmDocs','muster'])await click('[data-action="'+a+'"]')
      await tap('试填重复样例')
      await has(/12 条输入.*新增 11 人.*重复 1 次.*YL-12/)
      return '报到 12 条，只有 11 人，YL-12 仍需点名。'
    case '07':
      await tap('退料交接')
      await click('.xf-drill')
      await has(/总量相同，原行不符.*少 1只.*多 1只/)
      await tap('重核实收')
      await tab.fill('#xfLine2','3')
      await tab.fill('#xfLine4','2')
      assert.equal(await ui('#xfLine4').inputValue(),'2')
      return '申报、实收同为 5 只，原单两行相差各 1 只，进入重核并改回 3 和 2。'
    case '08':
      await tap('分道核验')
      await has(/只看双单 4.*分道后可转 2 待核 2/)
      for(const sel of ['#duo-a','#duo-b'])await tab.fill(sel,'17 31 26 28')
      await has(/分道后可转 4 待核 0/)
      return '加验道次留核 2 笔，修正两张表的报号顺序后 4 笔可转。'
    case '09': {
      await click('[data-act=manage]')
      await click('[data-act=open-copy]')
      const r=await fetch(await page.locator('#samples a').first().evaluate(a=>a.href))
      assert.equal(r.status,200)
      await ui('#archive').setInputFiles({name:'08_签收待追办.json',mimeType:'application/json',buffer:Buffer.from(await r.arrayBuffer())})
      await ui('#snapshot dl').waitFor()
      await ui('#dialog [name="confirm"]').check()
      await click('#dialog .modal-foot .primary')
      await tap('工单分析')
      await click('[data-act="reply"][data-val="FK-02"]')
      await has(/XC-0013 · 待复查.*XC-0003 · 不可选.*本次发现前归档/)
      return '导入交班副本后，FK-02 保留待复查单，排除发现前就已归档的旧单。'
    }
    case '10':
      await has(/管报变动.*\+220\.00/)
      await tap('沿用原费用')
      await has(/管报变动.*\+140\.00.*码头店.*\+20\.00/)
      return '沿用原费用，全店变动 +220 → +140 元，码头店仍因重摊增加 20 元。'
    case '13':
      await tab.getByRole('button',{name:'收银',exact:true}).first().click()
      await tap('试一笔')
      await has(/原批隔离 2 件.*下一件优先 YL-01B → YL-01A/)
      await tab.fill('#qcRelease','0')
      await tab.fill('#qcLoss','2')
      await has(/账面 2 → 0 件.*YL-01B/)
      return '从各 1 件改成全报损，A 批账面数量变为 0，下一件仍优先 B。'
    case '17':
      await click('#resume')
      await text('#summary',/最迟验收 08:29.*最晚复工\s*08:06/s)
      await text('#orders',/URG-020.*08:12 压线/s)
      await tap('晚 1 分钟复工')
      await text('#summary',/URG-020 迟 1 分/)
      await text('#orders',/URG-020.*08:13 迟 1 分/s)
      return '区分 08:29 验收与复工截止，晚 1 分钟复工时急单在 08:13 完成。'
    case '18':
      await click('#open-settlement')
      await text('#settle-value',/480\.00/)
      await tab.fill('#settle-extra','1')
      await tab.fill('#settle-change','ZJ-2 第 1 行')
      await tab.check('#settle-same')
      await text('#settle-title',/数量相符/)
      return '原单缺 1 块依据，补齐模拟追加单原行并确认范围后数量相符。'
    case '19':
      await click('#open-channel')
      await has(/居中铺满 冲突 4 类.*完整补边 冲突 0 类/)
      await ui('#channel-pad').uncheck()
      await has(/铺满无法兼顾/)
      await ui('#channel-target').selectOption({index:1})
      // Glyph bounds depend on local fonts. Check displacement against this render's clipped signature.
      await text('#channel-mode',/平移铺满/)
      await text('#channel-before',/冲突 2 类/)
      await text('#channel-after',/冲突 0 类/)
      const signs=ui('#channel-list [data-group="署名"] span')
      const cut=Number((await signs.nth(1).innerText()).match(/裁下\s*(\d+)/)?.[1])
      const up=Number((await ui('#channel-result').innerText()).match(/上移\s*([\d.]+) px/)?.[1])
      assert(cut>0&&up>0&&Math.abs(cut-up)<=1,'上移距离应与署名被裁高度相符')
      assert.equal(await signs.nth(1).getAttribute('data-hit'),'true')
      assert.equal(await signs.nth(2).getAttribute('data-hit'),'false')
      assert.match(await signs.nth(2).innerText(),/贴边|余/)
      return '方卡铺满有 4 类冲突，补边后为 0 类，场边屏上移 '+up+' px 后 2 类冲突均消除。'
    default: throw Error('未登记的项目 '+n)
  }
}
