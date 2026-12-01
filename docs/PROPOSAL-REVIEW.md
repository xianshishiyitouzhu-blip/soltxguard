# Superteam Agentic Engineering Grant 方案深度评审与纠偏报告

> 核验时间：2026-12-01（基于 GitHub REST API 实测数据与仓库源码比对）

## 1. 前序分析中的关键事实偏差修正

在直接复制前序文本用于公开主页或 Grant 申请前，以下 **4 处实测发现的偏差** 必须修正，否则审核人点开链接核对时会产生明显出入：

1. **`gloam-labs/wraith` 的 PR 编号与数量错误**
   - **原稿问题**：写为“合并了 6 个 PR（含获 5 条评论、改动 +1,103 -16 行的 `#448`）”。
   - **真实核验**：`gloam-labs/wraith/pulls/448` 返回 `404 Not Found`。`#448` 是 PR [`#501`](https://github.com/gloam-labs/wraith/pull/501)（`fix(linq): guard finished orders against late non-terminal webhooks (#448)`）关联的 Issue 编号。你在 `wraith` 实际合并的 PR 共 **7 个**：
     - `#480` (`+883 / -136`)：对齐 backfill 网络监控列表与批量写入
     - `#501` (`+1,103 / -16`, 5 comments)：终态订单防晚到非终态 Webhook 状态机保护
     - `#502` (`+370 / -31`)：拆分 RPC `getEvents` `contractIds` 至 `<=5x5` 过滤批并合并
     - `#503` (`+500 / -9`, 2 comments)：区分 provider 4xx 健康状态与 429 `rate_limited`
     - `#504` (`+243 / -3`)：`HostFnLog` 字节值规范化小写十六进制序列化
     - `#505` (`+429 / -8`)：仅对新插入转账更新账户汇总与发送事件
     - `#506` (`+717 / -34`)：导出流断连处理、CSV 背压控制与 Parquet 临时文件清理
   - **真实合计**：**7 个已合并 PR，累计 `+4,245 / -237` 行**，比原稿表述更有说服力，且每个链接都真实可点击。

2. **`Farm-credit/stellar-app-os#1940` 状态低估**
   - **原稿问题**：仅称“提交了感知哈希（pHash）查重 PR”。
   - **真实核验**：[`Farm-credit/stellar-app-os#1940`](https://github.com/Farm-credit/stellar-app-os/pull/1940) 为 **已合并状态（`merged=True`）**，改动规模 **`+2,662 / -469` 行**，应明确作为已合并的工程 Proof of Work 写入申请书。

3. **`openapi-agent-bridge` 支持模型口径夸大**
   - **原稿问题**：声称“兼容 OpenAI、Claude、Gemini”。
   - **真实核验**：查看 [`openapi_agent_bridge/converter.py`](https://github.com/xianshishiyitouzhu-blip/openapi-agent-bridge/blob/main/openapi_agent_bridge/converter.py) 与 `setup.py` 源码，其输出结构为 `{"type": "function", "function": ...}`，实际适配 **DeepSeek / OpenAI Function Calling** 格式，并未实现 Claude（`input_schema`）或 Gemini（`function_declarations`）专属格式。申请书中已修正为严谨表述：`DeepSeek / OpenAI-compatible function-calling tool schemas`。

4. **其他公开 PR 筛选建议**
   - `bad-antics/lateralus-lang#935`（`feat(wasm,playground)...`）目前处于 `open` 状态，可作为跨栈技术广度的补充说明；
   - `tradermarketcap/tradermarketcap-open` 下的 5 个 bounty PR（`#130, #132, #136, #146, #151`）均为 `closed` 且未合并，建议不要写入 Grant 申请表的主 PoW 列表。

---

## 2. 三个 Solana MVP 立项方向工程评估

| 方案 | 审核契合度 | 1-2 周交付风险 | 运维与演示门槛 | 综合结论 |
| :--- | :--- | :--- | :--- | :--- |
| **1. SolTxGuard** | **极高**：同时命中 Solana 真实 RPC 模拟 + AI Agent 工具调用 + 多签/交易安全刚需 | **低**：无需自写链上合约，靠确定性规则 + RPC `simulateTransaction` 即可产出极高实用价值 | **极低**：纯 Next.js 全栈单仓部署 Vercel，审核人打开网址直接粘贴签名/Base64 或连 Devnet 钱包即测 | **首选立项** |
| **2. Solana OpenAPI Bridge** | **高**：与 `openapi-agent-bridge` 延续性强 | **中偏高**：常见协议（如 Jupiter）IDL 极其庞大且存在 PDA 推导与 LUT 地址查找表依赖，两周内难保任意自然语言构造都可成功上链 | **中**：涉及动态构造多指令交易，演示稳定性不如安全预检 | 可作为后续演进或模块合并 |
| **3. SolVault Watcher Agent** | **中高**：复用了你在 `wraith` 的索引/Webhook 经验 | **中**：监听队列、去重持久化与告警推送调试链条长 | **高**：需要常驻后台进程（WebSocket/轮询 Worker）+ 外部数据库，不适合纯 Serverless 免费托管 | 不建议作 2 周首发 MVP |

---

## 3. 本次落地的架构升级（针对 SolTxGuard）

相较于原稿提出的“Next.js/Vite + Python FastAPI 混合栈”，本次实际工程实现采用 **全栈 TypeScript（Next.js App Router + `@solana/web3.js` + Wallet Adapter）单仓架构**：
- **零跨域与一键部署**：前端页面与 `/api/v1/review`、`/api/v1/openapi.json` API 均部署在同一 Vercel 项目下，审核人无需分别配置前后端域名。
- **保留与 `openapi-agent-bridge` 的真实联动**：服务端暴露完全符合 `OpenAPIParser` / `SchemaConverter` 解析规范的 `/api/v1/openapi.json`，并在 `examples/agent_bridge_demo.py` 中直接演示如何用你自己的 Python 库读取该接口并执行 AI 预检。
- **确定性风控优先 + LLM 可选增强**：所有安全风险（`SetAuthority`、`SystemProgram::Assign`、`CloseAccount`、`Approve`、异常优先费、Writable 账户扩张、未知 Program / CPI 调用、净余额流出）均由可单测的确定性解码器与规则引擎计算；未配置外部 LLM Key 时自动生成结构化英文安全简报，确保线上 Demo 零依赖、永不报错。
- **Grant 窗口与验收口径务实化**：Superteam Agentic Engineering Grants 资助模式为约 **\$200**（分 50% KYC 预付 + 50% 上线交付验收发放），且重点看重线上可点击体验的 MVP 与真实 Solana 集成。新修订的 `GRANT-APPLICATION.md` 已移除了对单一工具发票的死板绑定，改为突出实际 Agentic Engineering 工作流与可验证交付物。
