# 永联实业 AI 入企黑客松

19 个独立项目，覆盖 27 个原始业务场景和 4 个扩展题。点击项目名称进入源码仓库，查看启动说明和演示案例。01 为私有仓库，其余 18 项公开。

[19 项逐项实跑记录](19项逐项实跑记录.md) · [下载 19 项离线试算](./19项离线试算.html?raw=1) · [下载拆分前的完整演示包](https://github.com/cuic19053-hue/yonglian-ai-hackathon/archive/f165649c8c18a9eef92a60adbccf5b0bb6065782.zip) · [项目启动与复测](项目启动与复测.md) · [19 项优化方案与验收](19项优化方案与验收.md)

离线试算只需浏览器。完整演示包固定在 [f165649](https://github.com/cuic19053-hue/yonglian-ai-hackathon/commit/f165649c8c18a9eef92a60adbccf5b0bb6065782)，包含当时已公开的 19 个项目，后续各仓库的更新不会自动加入该包。

<a id="projects"></a>

## 项目仓库

| 编号 | 项目链接 | 现场可以验证什么 | 运行环境 |
| --- | --- | --- | --- |
| 01 | [计调配送与仓库联动（私有）](https://github.com/cuic19053-hue/yonglian-order-desk) | 改单后，货还差在哪一步 | Python 3.11+ |
| 02 | [批次追溯与准入复审](https://github.com/cuic19053-hue/yl-quality) | 批次追回后还有多少在外 | 浏览器 |
| 03 | [学校报价与投标](https://github.com/cuic19053-hue/yl-school-bids) | 余料能跨几批，报价才不亏 | 浏览器 |
| 04 | [临时用工与排班](https://github.com/cuic19053-hue/yl-workforce) | 两处缺岗，后备只有一个人 | 浏览器 |
| 05 | [时令选品与品牌创作](https://github.com/cuic19053-hue/yl-market) | 损耗后还能兑现多少斤 | 浏览器 |
| 06 | [定制行程与团务](https://github.com/cuic19053-hue/yl-concierge) | 座位够，同行家庭坐得下吗 | 浏览器 |
| 07 | [客房与餐饮协作](https://github.com/cuic19053-hue/yl-hotel) | 差异真的是退料在途吗 | 浏览器 |
| 08 | [训练成绩关联](https://github.com/cuic19053-hue/yl-sports) | 校准两台计时设备 | 浏览器 |
| 09 | [社区巡查与工单](https://github.com/cuic19053-hue/yl-community) | 两次暂停，逾期少算多久 | 浏览器 |
| 10 | [多店经营与管报](https://github.com/cuic19053-hue/yl-finance) | 最后一分钱分给哪家店 | 浏览器 |
| 11 | [商铺档案与收款](https://github.com/cuic19053-hue/yl-leasing) | 首月到账，多少才是租金 | 浏览器 |
| 12 | [戏楼与俱乐部](https://github.com/cuic19053-hue/yl-culture) | 两场活动能共用这批物资吗 | 浏览器 |
| 13 | [票务与商品库存](https://github.com/cuic19053-hue/yl-park-ops) | 今天到账为什么少了一笔 | 浏览器 |
| 14 | [永联云游 · 三维导览](https://github.com/cuic19053-hue/yonglian-park) | 把排队和返程算进路线 | 浏览器 |
| 15 | [研学线路策划](https://github.com/cuic19053-hue/yl-study-tour) | 场地够，老师和材料够吗 | 浏览器 |
| 16 | [永联商业街 · 南北街实景版](https://github.com/cuic19053-hue/yonglian-leasing) | 联铺到底能一起租几天 | 浏览器 |
| 17 | [央厨异常处置沙盘](https://github.com/cuic19053-hue/yonglian-kitchen-sandbox) | 第二批货晚到，加人有用吗 | 浏览器或 Node.js 22.13+ |
| 18 | [一单查价 · 车辆维修核价](https://github.com/cuic19053-hue/yonglian-repair-audit) | 质保件与超价不能重复扣 | Node.js 22.13+ |
| 19 | [底线制片室 · 网球海报审片](https://github.com/cuic19053-hue/yonglian-tennis-studio) | 署名没出画，是否留足安全边距 | Node.js 22.13+ |

[27 张场景卡与项目对照](场景卡逐项对照.md) · [首轮演示记录](黑客松14项实测与演示.md) · [二轮演示记录](第二轮14项实测与演示.md) · [本地模型配置](本地模型配置.md)

## 获取项目

只使用一个项目时，直接从上表对应仓库下载或克隆。总仓库通过 Git 子模块固定每个项目的验收版本。GitHub 默认的 Code → Download ZIP 只包含总目录文件和离线试算。

**有 01 访问权限**，可一次获取全部 19 个项目。

```sh
git clone --recurse-submodules https://github.com/cuic19053-hue/yonglian-ai-hackathon.git
cd yonglian-ai-hackathon
node guide/arena.mjs --open
```

**仅访问公开项目**，可先克隆总目录，再拉取其余 18 项。

```sh
git clone https://github.com/cuic19053-hue/yonglian-ai-hackathon.git
cd yonglian-ai-hackathon
git submodule update --init --recursive -- ":(exclude)yonglian-order-desk"
node guide/arena.mjs --open
```

完整的现场程序需要 Node.js 22.13+，01 另需 Python 3.11+。也可双击 Mac 的「启动黑客松现场.command」或 Windows 的「启动黑客松现场.cmd」。演示请使用合成或已获准的脱敏数据。

## 更新与维护

先在独立仓库测试并推送改动，再在总仓库更新对应子模块的版本。总仓库只记录项目链接、验收版本和公共演示材料。通过表中的链接可以查看各仓库最新内容。

已有旧版总仓库时，先保留本地改动与存档，再按上方命令在新目录克隆。已使用子模块的副本可在确认工作区干净后更新总仓库，再执行 `git submodule update --init --recursive`。无 01 权限时沿用上面的排除参数。
