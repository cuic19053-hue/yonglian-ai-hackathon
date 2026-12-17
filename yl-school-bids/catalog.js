// 合成采购目录。品名、元/计价单位、青禾校月用量、插图、规格（可选）。
(function (root) {
'use strict'
const groups = [
['蔬菜类','公斤','散装',`
西红柿 4.80 860 tomato
上海青 3.20 580 greens
西兰花 7.60 350 broccoli
土豆 3.50 820 potato
胡萝卜 3.25 420 carrot
黄瓜 4.25 520 cucumber
大白菜 2.10 900 greens
青椒 6.20 210 pepper
茄子 4.50 310 eggplant
白萝卜 2.50 480 radish
红薯 4.10 310 potato
莲藕 6.35 230 potato
山药 9.80 150 radish
南瓜 3.12 350 pumpkin
冬瓜 2.20 390 cucumber
丝瓜 5.70 165 cucumber
苦瓜 5.60 112 cucumber
西葫芦 4.30 185 cucumber
有机花菜 6.80 250 broccoli
紫甘蓝 4.30 140 eggplant
包心菜 2.80 430 greens
娃娃菜 5.50 230 greens
油麦菜 4.15 260 greens
生菜 4.40 290 greens
菠菜 5.68 275 greens
芹菜 4.55 265 greens
韭菜 5.45 150 greens
空心菜 4.50 210 greens
芥蓝 6.80 180 greens
菜心 5.60 215 greens
莴笋 4.15 210 greens
豌豆尖 8.85 96 greens
蒜薹 8.12 130 greens
荷兰豆 11.65 98 greens
毛豆仁 9.80 160 greens
青豌豆 7.32 148 greens
玉米棒 5.10 270 corn
鲜玉米粒 7.45 130 corn
洋葱 3.20 210 potato
大葱 4.80 95 greens
香葱 6.50 58 greens
生姜 8.60 61 potato
大蒜 9.10 75 potato
香菜 8.90 32 greens
彩椒 8.20 86 pepper
鲜香菇 11.60 105 mushroom
平菇 6.65 130 mushroom
金针菇 6.00 120 mushroom
杏鲍菇 7.55 128 mushroom
蟹味菇 10.55 80 mushroom`],
['肉禽类','公斤','冷鲜',`
猪后腿肉 22.50 620 meat 去皮冷鲜
鸡腿肉 15.60 450 chicken 去骨冷鲜
猪前腿肉 22.80 265 meat
猪里脊 27.50 225 meat
五花肉 24.50 300 meat
猪肋排 35.50 230 meat
猪大排 26.20 210 meat
猪筒骨 14.80 200 meat
猪肉馅 22.30 320 meat 三七比
猪梅花肉 26.80 150 meat
牛腩 55.50 185 meat
牛霖 59.20 128 meat
牛腱 62.10 78 meat
牛肉片 60.80 145 meat
牛肋条 58.80 116 meat
羊腿肉 61.50 85 meat
羊排 55.00 60 meat
整鸡 17.80 250 chicken
鸡胸肉 13.50 396 chicken
鸡翅中 30.50 180 chicken
鸡翅根 16.10 320 chicken
鸡全腿 14.60 285 chicken
鸡小胸 15.50 180 chicken
鸡骨架 5.20 125 chicken
乌鸡 25.50 80 chicken
三黄鸡 19.80 185 chicken
鸭腿 14.50 220 chicken
鸭胸肉 13.25 160 chicken
整鸭 14.60 110 chicken
鹅肉 33.80 50 chicken`],
['蛋奶类','公斤','散装',`
鲜鸡蛋 9.20 760 eggs 约16枚
纯牛奶 2.18 3600 milk 250mL/盒
鹌鹑蛋 15.50 95 eggs
鲜鸭蛋 11.20 68 eggs
咸鸭蛋 1.55 420 eggs 65g/枚
原味酸奶 2.60 1800 milk 180g/杯
鲜牛奶 3.20 1100 milk 200mL/盒
奶酪片 16.80 120 milk 200g/包
无盐黄油 23.80 46 milk 200g/块
全脂奶粉 55.00 38 milk 800g/袋`],
['粮油类','袋','25kg/袋',`
东北大米 132.00 98 rice
一级大豆油 62.50 85 oil 5L/桶
珍珠米 126.00 42 rice
长粒香米 145.50 48 rice
糯米 7.50 95 rice 散装/公斤
黑米 11.50 75 rice 散装/公斤
小米 9.90 126 rice 散装/公斤
糙米 7.65 75 rice 散装/公斤
燕麦片 10.80 76 rice 1kg/袋
玉米面 4.80 78 corn 1kg/袋
高筋面粉 101.00 36 rice
中筋面粉 96.50 62 rice
低筋面粉 50.80 38 rice 10kg/袋
荞麦面 7.56 145 rice 1kg/袋
挂面 6.25 250 rice 1kg/袋
鲜面条 5.60 345 rice 散装/公斤
红薯粉条 12.80 110 rice 1kg/袋
绿豆 10.20 86 rice 散装/公斤
红小豆 12.10 65 rice 散装/公斤
黄豆 6.90 96 rice 散装/公斤
黑豆 9.85 50 rice 散装/公斤
芸豆 11.50 38 rice 散装/公斤
薏米 15.50 40 rice 散装/公斤
花生油 118.80 38 oil 5L/桶
菜籽油 74.80 60 oil 5L/桶
玉米油 79.00 48 oil 5L/桶
葵花籽油 82.50 32 oil 5L/桶
芝麻油 19.90 50 oil 500mL/瓶
食用调和油 69.80 40 oil 5L/桶
土豆淀粉 8.10 65 rice 1kg/袋`],
['水产类','公斤','冰鲜',`
草鱼 15.80 290 fish
鲈鱼 31.80 176 fish
鲫鱼 19.90 130 fish
黑鱼 25.80 85 fish
鳙鱼头 21.50 75 fish
鳊鱼 18.75 95 fish
黄花鱼 28.60 99 fish
带鱼段 24.80 138 fish
鲳鱼 35.80 60 fish
巴沙鱼柳 16.50 210 fish 冷冻
龙利鱼柳 29.80 98 fish 冷冻
鳕鱼段 32.50 120 fish 冷冻
白虾 43.20 130 fish
虾仁 52.80 95 fish 冷冻
虾皮 35.50 18 fish 干制
鱿鱼圈 27.65 76 fish 冷冻
蛤蜊 13.20 68 fish
海带丝 6.55 89 greens 盐渍
海带结 8.10 75 greens 盐渍
紫菜 6.20 80 greens 50g/包`],
['水果类','公斤','散装',`
红富士苹果 7.20 650 apple
香蕉 5.60 490 banana
甜橙 6.80 410 orange
雪梨 5.85 425 apple
蜜橘 5.12 469 orange
哈密瓜 5.80 210 pumpkin
西瓜 4.90 320 pumpkin
火龙果 8.65 180 apple
猕猴桃 9.26 172 apple
圣女果 8.20 210 tomato
葡萄 12.25 180 apple
草莓 23.65 115 apple
青苹果 8.66 166 apple
菠萝 5.20 182 orange
柚子 5.15 148 orange
蓝莓 10.50 140 apple 125g/盒
芒果 8.50 135 orange
桃子 7.80 160 apple
柠檬 9.80 28 orange
香梨 7.20 230 apple`],
['豆制品','公斤','散装',`
老豆腐 4.20 240 tofu
嫩豆腐 3.90 210 tofu
内酯豆腐 1.65 335 tofu 350g/盒
白干 7.20 118 tofu
香干 8.60 135 tofu
千张 9.75 115 tofu
豆皮 10.80 88 tofu
油豆腐 12.10 70 tofu
素鸡 9.80 86 tofu
腐竹 25.50 62 tofu 干制
豆腐丝 9.80 80 tofu
黄豆芽 2.60 170 greens
绿豆芽 2.85 128 greens
豆浆 2.25 360 milk 300mL/袋
豆腐泡 11.90 60 tofu`],
['干货调味','袋','500g/袋',`
加碘食盐 2.15 210 rice
白砂糖 4.60 128 rice
绵白糖 4.80 42 rice
冰糖 6.80 48 rice
红糖 5.10 45 rice
生抽 14.80 96 oil 1.8L/瓶
老抽 15.50 60 oil 1.8L/瓶
陈醋 11.80 52 oil 1.8L/瓶
米醋 5.80 45 oil 500mL/瓶
蚝油 8.60 78 oil 510g/瓶
番茄酱 9.60 48 tomato 500g/瓶
芝麻酱 14.60 39 oil 450g/瓶
黑木耳 32.80 50 mushroom
干香菇 45.60 38 mushroom
银耳 29.50 35 mushroom
红枣 12.80 56 apple
枸杞 26.50 18 apple
干莲子 33.80 23 rice
葡萄干 16.80 32 apple
花生仁 9.50 75 rice
白芝麻 13.50 25 rice
八角 9.80 26 rice 100g/袋
桂皮 5.60 24 rice 100g/袋
花椒 8.80 20 rice 100g/袋
白胡椒粉 9.20 26 rice 100g/袋`]
]
const lists = groups.map(([category, defaultUnit, defaultSpec, lines]) =>
  lines.trim().split('\n').map(line => {
    const [name, price, amount, art, spec=defaultSpec] = line.split(' ')
    const [pack, unit=defaultUnit] = spec.split('/')
    return {name, category, unit, pack, cost:Math.round(Number(price)*100), qty:Number(amount), art}
  })
)
const order = [0,1,0,2,3,0,1,0,3,4,0,5,0,6,0,7,0,1,2,3,4,5,6,7]
const items = [...order.map(n=>lists[n].shift()),...lists.flat()].map((item,i)=>({...item,id:'YR-'+String(i+1).padStart(3,'0')}))
if (typeof module==='object') module.exports=items
else root.catalog=items
})(globalThis)
