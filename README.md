# 永联黑客松 · 19 个独立项目

[下载完整 ZIP](https://github.com/cuic19053-hue/yonglian-ai-hackathon/archive/refs/heads/main.zip) · [19 个项目目录](#按场景找项目) · [本地模型配置](本地模型配置.md)

完整解压后再启动。项目沿用仓库原有英文目录，编号见下表。14 号保留仓库中的三维导览版本，双击 [Start-Windows.cmd](yonglian-park/Start-Windows.cmd) 打开双窗口，按 [现场演示卡](yonglian-park/现场演示.md) 验证路线联动。该版本使用运营看板和 CSV 记录，不包含通用交接单。

## 19 项全项试算

Mac 双击 [启动黑客松现场.command](启动黑客松现场.command)，Windows 双击 [启动黑客松现场.cmd](启动黑客松现场.cmd)。也可在仓库根目录运行 `node guide/arena.mjs --open`。统一入口只监听本机，使用 Node.js 22.13 或更高版本，01 另需 Python 3.11 或更高版本。

默认打开「全项试算」。可先选 [03 学校报价](黑客松现场.html#r3-03)，改合购批数、读毛利差额、下载试算单再读入。见 [19 项方案、结果与试点计划](19项优化方案与验收.md)。在项目内按 Alt + T 可再次打开，试算文件只在本机处理。

需要在无开发环境的电脑演示时，可提前运行 `node guide/build-field.mjs --offline`，单独带走 `outputs/yl-third/19项离线试算.html`。单文件包含全部 19 项合成试算，不含原业务系统和存档。

「首轮场景」与「二轮挑战」保留 01–10、13、17–19 共 14 项。

[第二轮实测与五维实证](第二轮14项实测与演示.md) · [首轮验收记录](黑客松14项实测与演示.md) · [离线查看演示步骤](黑客松现场.html#r2-03)

统一演示无需密钥。单独运行 17 号央厨的可选模型服务时，请使用 [配置模板](.env.example) 和 [本地模型配置说明](本地模型配置.md)。

使用合成数据或获准演示素材。16–19 为扩展题。17 可从现场页独立试算，也可从仓库沙盘按剩余作业量重排，试算不写入实账。以下保留原 19 项的场景映射与前期记录。

<!-- yl-cards -->
## 按场景找项目

[逐行对照 27 张场景卡与 4 个扩展项目](场景卡逐项对照.md) · [打开演示目录](index.html) · [查看本轮各项目验收结果](本轮验收.md)

按参赛场景卡「各事业部业务场景卡点表」B2–C28 核对。01–15 各承接一张或多张卡，每行只计一次。16 以另一套商铺档案演示第 21 行，17 延伸第 2 行的备货变更，18、19 在原表中没有直接对应题。项目内 README 保留原来的操作说明，并新增原题、痛点、现有功能、交接规则、复测与下一步计划。

**使用交接单**　进入业务页，点右侧「交接单」或按 Alt + J。01 使用消息联动页，17 使用学校改单页。交接单读取本页业务数据，按优先核对、待办理和参考分类。可筛选环节、搜索编号或问题、复制和下载筛选结果。修改原单后请重新打开或刷新。清单只反映生成时点，不自动审批、过账、派工或发送给其他人。

| 项目 README | 对应关系 | 主要使用人 |
| --- | --- | --- |
| [01 · 计调配送与仓库联动](./yonglian-order-desk/README.md) | 原表第 2 行 | 接单员、计调、仓库与配送员 |
| [02 · 批次追溯与准入复审](./yl-quality/README.md) | 原表第 3、6 行 | 客诉专员、采购、品控及供应商管理 |
| [03 · 学校报价与投标](./yl-school-bids/README.md) | 原表第 4、5 行 | 采购、学校客户经理、投标负责人 |
| [04 · 临时用工与排班](./yl-workforce/README.md) | 原表第 7 行 | 招聘培训、点位主管、人事考勤 |
| [05 · 时令选品与品牌创作](./yl-market/README.md) | 原表第 8、9、19 行 | 零售选品、新媒体编辑与品牌审核人 |
| [06 · 定制行程与团务](./yl-concierge/README.md) | 原表第 10、11 行 | 客户顾问、计调、领队与费用经办人 |
| [07 · 客房与餐饮协作](./yl-hotel/README.md) | 原表第 12、13、14 行 | 客房主管、仓管、厨师长与复核人 |
| [08 · 训练成绩关联](./yl-sports/README.md) | 原表第 15 行 | 教练、教务与成绩复核人 |
| [09 · 社区巡查与工单](./yl-community/README.md) | 原表第 16、17、18 行 | 巡查员、校园主管与工单分析员 |
| [10 · 多店经营与管报](./yl-finance/README.md) | 原表第 20、24 行 | 门店经办、业务会计与管报编制人 |
| [11 · 商铺档案与收款](./yl-leasing/README.md) | 原表第 21 行 | 招商、合同管理、档案馆与财务 |
| [12 · 戏楼与俱乐部](./yl-culture/README.md) | 原表第 22、23 行 | 戏楼管理员、俱乐部负责人及总部审核人 |
| [13 · 票务与商品库存](./yl-park-ops/README.md) | 原表第 25、26 行 | 售票经办、复核员、收银员和库管 |
| [14 · 永联云游 · 三维导览](./yonglian-park/README.md) | 原表第 27 行 | 游客服务、设施值班及运营调度 |
| [15 · 研学线路策划](./yl-study-tour/README.md) | 原表第 28 行 | 研学策划、带队教师与场地联系人 |
| [16 · 永联商业街 · 南北街实景版](./yonglian-leasing/README.md) | 扩展 · 对应第 21 行的另一版本 | 街区招商、档案核查和租约管理 |
| [17 · 央厨异常处置沙盘](./yonglian-kitchen-sandbox/README.md) | 扩展 · 延伸第 2 行的仓库环节 | 学校订单经办、央厨仓管与复核员 |
| [18 · 一单查价 · 车辆维修核价](./yonglian-repair-audit/README.md) | 扩展 SS02 · 原表无直接对应行 | 维修经办、采购与合同复核人 |
| [19 · 底线制片室 · 网球海报审片](./yonglian-tennis-studio/README.md) | 扩展 MT02 · 原表无直接对应行 | 体育运营、设计师与发布审核人 |

## 本地复测与维护

以下数字来自早期本机验收，14 号版本与本仓库有差异。当时在 Windows 运行 `node guide/verify.mjs`，19 个项目共 433 项通过，01 有 1 项权限相关跳过。`node guide/handoff-check.mjs` 通过 Chrome 检查演示数据、场景行覆盖、筛选、下载与快捷键。以下各节中的导入版本记录仅用于回看原始基线。

业务规则位于各项目入口脚本，链接见分项 README。交接界面共用源文件为 [guide/handoff.js](guide/handoff.js)，除 14 号外，各项目均带有本地副本。01、07、08、09 已分别调整交接界面。同步脚本跳过这四个定制副本，运行 `node guide/sync-handoff.mjs --check` 核对通用副本。试算源文件为 [field-models.mjs](guide/field-models.mjs) 与 [field-view.mjs](guide/field-view.mjs)。修改后先运行 `node guide/build-field.mjs` 分发到各目录，再重建单页。14、18、19 在各自目录完成 `npm ci` 和 `npm run build`。17 在 app 目录构建后，将 `app/dist/rice.html` 同步至项目根的 `rice.html`。仅使用现有页面不需要重新构建。

## 启动各项目
<!-- /yl-cards -->

双击 [index.html](./index.html) 可以按事业部和场景查找项目。每个项目文件夹都能单独复制，包含原始代码、素材、说明、测试和 Windows 启动入口。进入文件夹双击 **启动项目.cmd**，14 号用 **Start-Windows.cmd**。15 个项目直接用浏览器打开，01、17、18、19 需要本机服务。启动前请安装表内对应的环境。

保留总目录时，请保持项目文件夹与 guide 的相对位置和名称。独立带走单个项目时不需要 guide。除 14 号外，各项目均自带交接单界面，无需访问总目录。涉及同一场景的 11 和 16 为两个独立版本。请勿将本地存档或凭据发给他人。

| 文件夹与启动说明 | 运行环境 | 演示页面 |
| --- | --- | --- |
| [yonglian-order-desk](./yonglian-order-desk/启动说明.md) | Python 3.11 或更高版本 | [http://127.0.0.1:8635/dispatch.html?tab=link](http://127.0.0.1:8635/dispatch.html?tab=link) |
| [yl-quality](./yl-quality/启动说明.md) | 浏览器 | [index.html](./yl-quality/index.html) |
| [yl-school-bids](./yl-school-bids/启动说明.md) | 浏览器 | [index.html](./yl-school-bids/index.html) |
| [yl-workforce](./yl-workforce/启动说明.md) | 浏览器 | [index.html](./yl-workforce/index.html) |
| [yl-market](./yl-market/启动说明.md) | 浏览器 | [index.html](./yl-market/index.html) |
| [yl-concierge](./yl-concierge/启动说明.md) | 浏览器 | [index.html](./yl-concierge/index.html) |
| [yl-hotel](./yl-hotel/启动说明.md) | 浏览器 | [index.html](./yl-hotel/index.html) |
| [yl-sports](./yl-sports/启动说明.md) | 浏览器 | [index.html](./yl-sports/index.html) |
| [yl-community](./yl-community/启动说明.md) | 浏览器 | [index.html](./yl-community/index.html) |
| [yl-finance](./yl-finance/启动说明.md) | 浏览器 | [index.html](./yl-finance/index.html) |
| [yl-leasing](./yl-leasing/启动说明.md) | 浏览器 | [index.html](./yl-leasing/index.html) |
| [yl-culture](./yl-culture/启动说明.md) | 浏览器 | [index.html](./yl-culture/index.html) |
| [yl-park-ops](./yl-park-ops/启动说明.md) | 浏览器 | [index.html](./yl-park-ops/index.html) |
| [yonglian-park](./yonglian-park/现场演示.md) | 浏览器 | [dist/index.html](./yonglian-park/dist/index.html) |
| [yl-study-tour](./yl-study-tour/启动说明.md) | 浏览器 | [index.html](./yl-study-tour/index.html) |
| [yonglian-leasing](./yonglian-leasing/启动说明.md) | 浏览器 | [yl-leasing/index.html](./yonglian-leasing/yl-leasing/index.html) |
| [yonglian-kitchen-sandbox](./yonglian-kitchen-sandbox/启动说明.md) | Node.js 22.13 或更高版本 | [http://127.0.0.1:4186/rice.html?case=school-change](http://127.0.0.1:4186/rice.html?case=school-change) |
| [yonglian-repair-audit](./yonglian-repair-audit/启动说明.md) | Node.js 22.13 或更高版本 | [http://127.0.0.1:4187/](http://127.0.0.1:4187/) |
| [yonglian-tennis-studio](./yonglian-tennis-studio/启动说明.md) | Node.js 22.13 或更高版本 | [http://127.0.0.1:4188/](http://127.0.0.1:4188/) |

## 首次导入版本与调整

源自 [cuic19053-hue/yonglian-ai-hackathon](https://github.com/cuic19053-hue/yonglian-ai-hackathon/tree/27e03cd2506ae0e69dbe9effce1fe8a9ef92ef66)，提交 `27e03cd2506ae0e69dbe9effce1fe8a9ef92ef66`。保留项目自带的来源和第三方声明。原仓库内的 15 个业务项目覆盖 27 个场景，另含 4 个扩展项目。

本地调整包括中文编号目录、演示目录的路径映射、Windows 启动和说明。计调交接测试附带了同一版本央厨的核对函数副本，使用 Windows 的 python 命令。没有为各项目创建嵌套 Git 仓库。

## 首次导入时的本机验证记录

2026 年 12 月 17 日，在 Windows、Node.js 24.13.0、Python 3.14.2 和 Chrome 下完成以下检查。

| 检查 | 结果 |
| --- | --- |
| 源文件 | 下载时逐个核对了 GitHub 的 543 个文件。导入后 533 个文件内容相同，调整了总目录的 8 个文件和计调的 2 个测试文件，当时业务代码与素材保持原样。后续交接功能与构建产物不在该次比对范围内。 |
| 项目独立运行 | 分别将每个项目复制到独立的临时目录，19 个首页都成功加载。01、17、18、19 在本机服务中检查，其余直接访问本地页面。 |
| 演示目录 | 本地文件和本机服务两种方式均通过 19 个入口检查，覆盖搜索、收藏、桌面和手机宽度。 |
| 业务测试 | 433 项通过，1 项跳过。计调的交接测试另行运行通过。央厨完成依赖安装与构建，已验证随附页面和本机构建两种启动方式。 |

计调的 test_never_accept_a_link 需要创建文件符号链接。仅当 Windows 返回权限错误 1314 时，测试才会标记为跳过。本机未验证该项。复测时在 01 号目录运行 `python -X utf8 -m unittest discover -s tests -v` 可以查看原因。

以上检查使用演示数据，未验收真实业务接入、外部模型或仅限 macOS 的原生识别功能。运行进度保存在浏览器或本机数据目录，迁移源码不保证一并迁移进度。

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

从本文件所在的「永联黑客松独立项目」目录运行。完整业务测试需 Node.js 22.13+ 和 Python 3.11+。各子项目重新构建所需的依赖与可选媒体工具见各自说明。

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
