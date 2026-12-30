# 卡网助手 · 手机融合版

v1.2.7（2026-12-30）：库存角标从底栏移到页面顶部「多件折扣/自动发货」标签行（.discounts）末尾，彻底不与底栏布局打架。

v1.2.5（2026-12-30）：库存角标缩小到8px字，并加碰撞兜底：碰到右侧按钮区就自动换到价格下方一行。

v1.2.4（2026-12-30）：底栏库存角标改到价格右侧（left:100%+4px，垂直居中 9px 字），不再顶到上方、不遮「含手续费」行、不碰「立即购买」。

v1.2.2（2026-12-30）：16688 不限量商品（stock=-1 / status 空）现在显示「不限量」角标；无库存 meta 项时挂到 .meta-row。

v1.2.1（2026-12-30）：修底栏库存角标挤压「立即购买」（底栏里改成绝对定位，不占布局宽度）。

v1.2.0（2026-12-30）：新增商品关键词过滤（隐藏含关键词的 / 只看含关键词的，空格分隔多词）。

v1.1.0（2026-12-30）：适配 wzyp 手机 H5（`.goods-item` 布局）与 16688 手机店铺页（`.product-card` / `.goods-card`），修复手机端隐藏缺货留空洞不重排；库存角标补上 wzyp H5 价和 16688 手机详情页。

把四个油猴脚本合成为一个，面向手机浏览器 / 手机油猴（Tampermonkey、Violentmonkey 等）。

## 安装

1. 安装油猴管理器（手机可用 Tampermonkey / Violentmonkey）。
2. 打开脚本原文：
   <https://raw.githubusercontent.com/Gravitationalplanet/kawang-assistant-mobile/main/kawang-assistant-mobile.user.js>
3. 在安装页确认安装。

## 功能

| 功能 | 适用页面 | 来源 |
|---|---|---|
| 隐藏缺货商品（可选，默认开） | 链动小铺 `pay.ldxp.cn/shop/*`、`wzyp.cn/shop/*` | ①③ |
| 价格排序（默认 / 低→高 / 高→低）+ 瀑布流重排 | 同上 | ① |
| 自动填联系方式 + 安全密码 | 链动小铺 / wzyp / 16688 | ①④ |
| 实时库存角标（余 N / 缺货） | wzyp `/item/*`、16688 `/goods/*` | ④ |
| aibijia.top 全网比价（地板价 / 质保参考价 / 收录数） | 16688、wzyp、kmdian、catfk、kami.su、chatgpt.com、claude.ai、gemini.google.com、grok.com、cursor.com | ② |

### v1.1.0 改动（手机端适配）

- **wzyp 手机 H5**（`wzyp.cn/shop/*` 是另一套 `/package/shop-h5` 页面，容器 `item-selector=".goods-item"`、卡片 `.goods-item`）：隐藏缺货后现在会重新按列摆放（不再留大洞），价格排序生效。
- **16688 手机店铺页**（`.product-card` + `.product-badge.is-out`、`.goods-card.is-soldout`）：隐藏缺货 + 价格排序生效。
- **库存角标**：wzyp 手机商品页价格锚点（`.bottom_btns .goods-price` 下的 `.nowPrice`）与 16688 手机详情页（`.meta-row .meta-item` 的「库存很少 / 缺货」）都能挂上「余 N / 缺货」。
- 16688 手机店铺页也显示「商品显示 / 隐藏缺货」分区。

### 手机端改动

- 面板默认**收起**，页面右下角只留一个 44px 小圆钮；点开是底部卡片，右上角「收起」可关。
- 面板换成**浅色毛玻璃**（半透明白 + `backdrop-filter`），字色深、对比度高。
- 按钮 / 输入框按手指尺寸加大（≥36px 高，输入字号 16px 防 iOS 聚焦放大）。
- 面板随页面类型只显示相关分区：店铺页显示「商品显示」；商品页显示「实时库存」；官网/发卡网显示「全网比价」。
- 不劫持原页面布局：缺货隐藏用属性 + CSS，排序用坐标重排（与 ① 相同）。

## 参考来源

本脚本是以下四个开源脚本的融合改编，功能与实现参考了它们的代码：

1. **链动小铺增强工具** — SuperMaxine  
   <https://github.com/SuperMaxine/ldxp-hide-out-of-stock>（v1.4.0，仓库未标注许可证）  
   参考：隐藏缺货（`.stock.rank0` / 文字「缺货」）、价格排序、瀑布流重排、设置面板结构、自动填写。

2. **AI会员比价助手** — aibijia.top（MIT）  
   <https://greasyfork.org/zh-CN/scripts/612922>（v1.2.0）  
   参考：`HOST_RULES` / `RULES` 识别、`monthly-history.json` 与 `/p/<slug>/` meta 解析、比价展示。

3. **链动小铺 · 隐藏缺货** — Greasy Fork 595073（仓库未标注许可证）  
   <https://greasyfork.org/zh-CN/scripts/595073>（v1.0.0）  
   参考：缺货判定与「隐藏缺货（已隐藏 N 件）」开关思路。

4. **卡网助手（kawang-assistant）** — coderdkai（MIT）  
   <https://github.com/coderdkai/kawang-assistant>（v4.2.0）  
   参考：wzyp / 16688 适配器、`/shopApi/Shop/goodsInfo` + `goodsList`、`/shopApi/goods/detail` 真库存查询、并发 3 / 主机间隔 300ms 调度、库存角标样式、联系方式/安全密码的 GM 存储与自动填写。

许可证说明：④ 与 ② 为 MIT，保留署名即可；① 与 ③ 仓库未声明许可证，本脚本仅供个人自用与学习参考，若原作者介意请联系删除或补上许可证。

## 设置与数据

- 联系方式、安全密码、隐藏缺货开关、排序方式都存在油猴本地存储（`GM_getValue` / `GM_setValue`）。
- 脚本不自动提交订单，不读取账户数据。
- 唯一的外域请求：`aibijia.top`（比价数据）。
- 设置入口：小圆钮 → 面板，或油猴菜单「✏️ 设置联系方式」「🔑 设置安全密码」。

## 已知限制

- 只在模拟 DOM 中测过（jsdom）与本地测试页验证过；真实 wzyp / 16688 / 链动小铺 手机页 DOM 与桌面可能不同，若某个页面没生效，请反馈具体网址。
- 比价数据依赖 aibijia.top 的页面结构，若它改版可能失效。
