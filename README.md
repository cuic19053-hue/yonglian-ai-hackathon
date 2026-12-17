# 永联实业 AI 入企黑客松

**19 个项目，一份演示目录。** 其中 15 个原型覆盖 12 个事业部的 27 个场景（原表第 2 至 28 行），另有 4 个扩展项目。各项目均含源码和使用说明，可单独运行。

[下载完整 ZIP](https://github.com/cuic19053-hue/yonglian-ai-hackathon/archive/refs/heads/main.zip) · [计调演练](./yonglian-order-desk/README.md) · [三维导览演示卡](./yonglian-park/现场演示.md) · [商业街实景版](./yonglian-leasing/README.md)

| 计调配送与仓库联动 | 永联云游与客流模拟 |
| --- | --- |
| [![消息、库存及配送](./yonglian-order-desk/docs/消息仓库联动.png)](./yonglian-order-desk/README.md) | [![三维园区与路线推荐](./yonglian-park/docs/overview.png)](./yonglian-park/README.md) |

## 打开演示目录

解压 ZIP，用 Chrome 打开根目录的 [index.html](./index.html)。按事业部、行号或关键词查找，展开项目可查看操作步骤，点击书签可收藏。**15 个入口可以直接体验**，其余 4 个入口提供本机启动命令和访问地址。GitHub 文件页只显示源码。

使用 Git 和 Node.js 22.13 或更高版本时，可以在终端运行以下命令。

```sh
git clone https://github.com/cuic19053-hue/yonglian-ai-hackathon.git
cd yonglian-ai-hackathon
node guide/server.mjs
```

打开 [本机演示目录](http://127.0.0.1:8500/)。Mac 也可以双击「启动永联演示.command」。服务只监听本机，按 Ctrl + C 停止。8500 端口被占用时，可改用 `YL_PORT=8600 node guide/server.mjs`。

## 需要单独启动的项目

每个项目使用独立的终端。从仓库根目录切换到表中的工作目录，再执行启动命令。

| 项目 | 工作目录 | 启动命令 | 本机入口 |
| --- | --- | --- | --- |
| 计调配送（Python 3.11+） | `yonglian-order-desk` | `python3 demo.py` | [消息仓库联动](http://127.0.0.1:8635/dispatch.html?tab=link) |
| 央厨沙盘（Node.js 22.13+） | `yonglian-kitchen-sandbox/app` | `npm ci && npm run build && npm start` | [学校改单](http://127.0.0.1:4186/rice.html?case=school-change) |
| 维修核价（Node.js 22.13+） | `yonglian-repair-audit` | `node server.mjs` | [一单查价](http://127.0.0.1:4187/) |
| 网球审片（Node.js 22.13+） | `yonglian-tennis-studio` | `node server.mjs` | [底线制片室](http://127.0.0.1:4188/) |

央厨首次构建需要联网安装依赖，也可直接打开 [rice.html](./yonglian-kitchen-sandbox/rice.html) 体验离线版。景区三维导览默认单机运行，如需游客和运营双窗口联动，可从仓库根目录另行运行 `node yonglian-park/launch.mjs`。

## 27 个场景

下列链接指向各项目的操作说明。行号用于定位对应场景，目录中的业务描述已改写为演示摘要。

| 原表行号 | 事业部 | 工作台 | 可以现场试的操作 |
| --- | --- | --- | --- |
| 2 | 永润智配 | [计调配送与仓库联动](./yonglian-order-desk/README.md) | 从模拟语音加单开始，核对现货和缺口，完成两批签收。 |
| 3、6 | 永润智配 | [批次追溯与准入复审](./yl-quality/README.md) | 从一条投诉追到原料批次，再检查同一供应商的到期证明。 |
| 4、5 | 永润智配 | [学校报价与投标](./yl-school-bids/README.md) | 调整一项进价，核对学校报价的毛利变化，再检查标书缺件。 |
| 7 | 永润智配 | [临时用工与排班](./yl-workforce/README.md) | 给两个点位安排相同时段的班次，检查冲突及累计工时。 |
| 8、9、19 | 新零售、品牌营销 | [时令选品与品牌创作](./yl-market/README.md) | 从上市窗口选一件商品，切换品牌，检查用语并导出海报。 |
| 10、11 | 私享服务 | [定制行程与团务](./yl-concierge/README.md) | 把一段客户需求转成行程，改一家供应商，核对团费与分房单。 |
| 12、13、14 | 酒店 | [客房与餐饮协作](./yl-hotel/README.md) | 核对实际做房和布草差异，再从报菜汇总追查食材去向。 |
| 15 | 体育运营 | [训练成绩关联](./yl-sports/README.md) | 导入训练记录，让同一时段的多位候选人进入人工复核。 |
| 16、17、18 | 社区服务 | [社区巡查与工单](./yl-community/README.md) | 上报现场问题，跟进整改复查，再从工单数据定位积压。 |
| 20、24 | 财务管理中心、商业项目运营 | [多店经营与管报](./yl-finance/README.md) | 汇总门店日表，更换费用分摊口径，核对调整前后的合计。 |
| 21 | 招商组 | [商铺档案与收款](./yl-leasing/README.md) | 查看商铺合同，登记一笔部分到账，核对欠缴与预算执行。 |
| 22、23 | 文体 | [戏楼与俱乐部](./yl-culture/README.md) | 处理一笔物资报修，再从活动预算追到会员参与和年度评价。 |
| 25、26 | 景区 | [票务与商品库存](./yl-park-ops/README.md) | 合并不同渠道票单，排查重复与退款，再核对收银后的批次库存。 |
| 27 | 景区 | [永联云游 · 三维导览](./yonglian-park/README.md) | 搜索摩天轮，模拟暂停设施，观察亲子路线变化。 |
| 28 | 景区 | [研学线路策划](./yl-study-tour/README.md) | 调整人数、时长和天气，比较分组路线与备用教案。 |

## 4 个扩展项目

| 项目 | 可以现场试的操作 | 原公开版本 |
| --- | --- | --- |
| [永联商业街](./yonglian-leasing/README.md) | 按南北街查看 249 份脱敏档案，对照街景和租约。第 21 行的 16 铺原型单独保留，两版分别保存进度。 | [c64afe7](https://github.com/cuic19053-hue/yonglian-leasing/tree/c64afe75c3a2de200281fca3f5d812210e13a083) |
| [央厨异常处置沙盘](./yonglian-kitchen-sandbox/README.md) | 对照学校改单前后的备货凭证，复核退库与补拣。 | [87a0eda](https://github.com/cuic19053-hue/yonglian-kitchen-sandbox/tree/87a0edaec42024497512d9fc2b685a069cee3c08) |
| [车辆维修合同核价](./yonglian-repair-audit/README.md) | 逐行比对配件报价与合同单价，回查来源并导出复核表。 | [3724370](https://github.com/cuic19053-hue/yonglian-repair-audit/tree/3724370878a4ef184378100e1be7aa5c0b697f76) |
| [网球海报审片](./yonglian-tennis-studio/README.md) | 调整样片取景，检查球拍与肢体入画范围，导出海报和审片记录。 | [67ff435](https://github.com/cuic19053-hue/yonglian-tennis-studio/tree/67ff435c3cbc441a01cd6a1bc4cf39f9655c2fa5) |

## 数据与素材

- 演示采用合成或脱敏数据。请勿导入真实聊天、合同原件、身份信息、银行流水或接入凭据。各项目的演示数据相互独立，可能保存在浏览器或本机数据库中。
- 计调配送使用脱敏源码和模拟消息，`demo.py` 关闭个人微信接口。公开包不含个人会话、业务数据库、上传附件、密钥或旧仓库的提交历史。
- 目录在本机运行。部分子项目另有独立的在线版本，使用时请留意各自说明中的存储位置。评分、调度、核价和三维路线仅供演示与人工复核。
- 第三方依赖、模型与图片保留各自的许可和来源说明，详见 [计调](./yonglian-order-desk/THIRD_PARTY_NOTICES.txt)、[央厨](./yonglian-kitchen-sandbox/THIRD_PARTY_NOTICES.txt)、[维修 OCR](./yonglian-repair-audit/vision-ocr/NOTICE.txt)、[网球素材](./yonglian-tennis-studio/SOURCES.md)及各子项目文档。

## 复测

从仓库根目录运行。完整业务测试需 Node.js 22.13+ 和 Python 3.11+。各子项目重新构建所需的依赖与可选媒体工具见各自说明。

```sh
node guide/verify.mjs --catalog   # 只检查目录、场景编号、页面入口与说明
npm ci --prefix yonglian-kitchen-sandbox/app   # 首次跑完整测试前安装央厨依赖
node guide/verify.mjs             # 运行 19 个项目的测试及计调与央厨的交接检查
```

浏览器检查需要本机 Chrome 和 Playwright。安装后运行以下命令，分别检查通过本机服务和直接打开文件时的搜索、收藏、入口及桌面与手机布局。需要单独启动的项目在此检查其启动说明页。

```sh
npm install --no-save --package-lock=false playwright
node guide/browser-check.mjs
node guide/browser-check.mjs --direct
```
