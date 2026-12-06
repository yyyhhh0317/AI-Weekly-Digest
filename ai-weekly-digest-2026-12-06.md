# AI 动态周报 · 2026-11-30 — 12-06

> 5 条，约 3 分钟。每条只保留「发生了什么 + 为什么值得关注 + 一手链接」。
> 本周主线：前沿模型的**网络攻防能力**被独立机构实测确认；**开源权重**和**云平台**同时成为分发战场；语音交互进入亚秒级；欧盟 AI Act 进入可开罚单的阶段。

---

## 1. 英国 AISI：GPT-6.2 Astra 用 5 小时 18 分攻破其「最难」网络靶场

**发生了什么**：英国 AI 安全研究所（AISI）公布，其耗时 5 个月设计、加固的模拟企业网络靶场 Zero Energy（未预埋任何攻击路径），被 GPT-6.2 Astra 在 12 次运行中全部攻破，最快一次 5 小时 18 分、估算成本约 50 美元；上一代 GPT-6 Astra 有效运行的 11 次也全部攻破（中位成本 429 美元），7 月发布的 GPT-5.6 Sol 则所有尝试均失败。AISI 特别指出，两代模型都表现出「自主做原创安全研究」的行为——自己提假设、做实验、现造工具，这是此前靶场里没见过的。

**为什么值得关注**：这是第三方机构第一次独立验证 OpenAI 自评的「Critical」网络安全能力档位，而且 AISI 明确说结论是「下限而非上限」。同时要看清限制条件：测试关闭了模型部署时的安全护栏、断网、无人防守，且靶场存在一处配置错误让模型起点权限高于设计预期。对防守方的含义不是「网络已被攻破」，而是「多步攻击链的时间成本被压缩到小时级」。英国 NCSC 同日发文，要求机构重估风险。

- 发布日期：2026-12-01
- 原始链接：[GPT-6 Astra and GPT-6.2 Astra solve Zero Energy, our hardest cyber range to date — AISI](https://aisi.gov.uk/blog/gpt-6-astra-and-gpt-6-2-astra-solve-zero-energy-our-hardest-cyber-range-to-date)

---

## 2. AWS re:Invent：一边开源万亿参数 Ergo，一边把 GPT-6.2 Cyber 摆上 Bedrock

**发生了什么**：12 月 1 日 keynote 上，AWS 发布自研开放权重模型 **Amazon Ergo**——MoE 架构，总参数 1.1 万亿、单 token 激活 550 亿、100 万 token 上下文，在 Bedrock 上跑出 400+ token/s（Turbo 模式 2,200 token/s），定价 1 美元/百万输入、3 美元/百万输出，权重可在 Hugging Face 下载、用 vLLM/SGLang 自部署。同日 OpenAI 与 AWS 宣布扩大合作：GPT-6.2 Cyber 即将上 Bedrock，符合条件的客户可经 Daybreak Red/Blue 提前用；面向医疗、金融、能源等关键行业提供最高 2,500 万美元 AWS 额度；并首次组建 AWS+OpenAI 联合前置工程（FDE）团队进客户现场。

**为什么值得关注**：两条新闻指向同一个变化——**云厂商正在同时做「模型供应方」和「模型分发层」**。Ergo 把「前沿开源权重」的价格锚拉到 1/3 美元档，且用自研 Trainium3 承载，等于把成本和部署地点一起交到客户手里；而 OpenAI 把专攻攻防的 Cyber 模型放进 Bedrock，说明高风险能力正在以「受控计划 + 行业额度」的方式商品化。对开发者的实际影响：选型维度从「谁最强」变成「跑在哪、按什么价、受什么治理」。

- 发布日期：2026-12-01
- 原始链接：
  - [Introducing Amazon Ergo — Amazon](https://www.aboutamazon.com/amazon-ergo)
  - [OpenAI and AWS expand partnership at re:Invent — OpenAI](https://openai.com/index/openai-aws-reinvent-2026/)

---

## 3. MiniMax M4：2.74 万亿参数发布了，但权重没放

**发生了什么**：12 月 3 日晚，MiniMax 发布原生多模态旗舰 M4：总参数 2.74 万亿、单 token 激活 660 亿、100 万 token 上下文，API 定价 0.8/3.1 美元每百万输入/输出。技术卖点是为「算力受限」做的架构改造：68 层注意力全部改用稀疏注意力 MSA2，单 token KV 缓存降到上一代约 1/4，预填充/解码吞吐分别提升 4.48 倍和 8 倍；配套 MFlashKV 把大部分 KV 缓存放到 SSD。模型已在华为昇腾 950DT、平头哥真武 M890 上完成推理部署。但官方博客写明：权重将在内部及第三方安全评测完成后「未来几周内」开放。

**为什么值得关注**：一是它把「在受限 HBM 上把吞吐做上去」当成核心卖点，昇腾 950DT 在 HBM 容量只有 GB300 一半、算力约 13% 的前提下，官方称 100 TPS 输出时解码吞吐达 GB300 上 Kimi K3.1 的 3 倍（该数据援引 SemiAnalysis，非独立复现）。二是「开源」的默认动作变了：先亮能力、先卖 API、后放权重，在权重放出前，所有榜单数字都无法被外部验证。三是官方承认公开版削弱了部分网络安全能力（破解前沿密码方案、逃逸沙箱），另设需审核的 Cyber 版——模型能力的风险分级开始写进发布说明。

- 发布日期：2026-12-03 发布，官方技术博客 2026-12-04
- 原始链接：[MiniMax M4: The Intelligence Frontier Under Compute Constraints — MiniMax](https://www.minimax.io/blog/m4)

---

## 4. Google 发布 Gemini 4 Live / Live Translate：首音延迟 0.39 秒

**发生了什么**：12 月 2 日，Google DeepMind 发布两款实时音频模型。Gemini 4 Live 把「收到请求到开口」的延迟从上一代 1 秒以上压到 0.39 秒（提速 3 倍以上），并支持按需调高思考档位、复杂请求先口头回应再后台并行调工具，Tau Voice v2 从 65.1% 升到 79.6%；新增「主动视频」预览，能盯着摄像头/屏幕，画面变化时不等提问就主动开口（视障辅助应用 Aira 在试点）。Gemini 4 Live Translate 支持 70+ 语言实时互译，起译等待从 3 秒以上降到 2 秒以内，并加入自动回声消除。两款模型已进 Gemini 应用、Search Live、Google 翻译、Meet、AI Studio 与 Live API，12 月 10 日开售的 Gemini 智能眼镜同步搭载。

**为什么值得关注**：亚秒级首音 + 可调的「边想边说」，把语音 agent 从「能对话」推到「可以插话、可以被打断、可以主动提醒」，这是产品形态的变化而不是跑分变化。同时它是「模型 + 硬件 + 系统入口」同日铺开的样本：同一套模型同时落到搜索、翻译、会议、眼镜四个入口，语音交互的默认体验被一次性改写。

- 发布日期：2026-12-02（美西时间，国内报道为 12-03）
- 原始链接：[Introducing Gemini 4 Live and Gemini 4 Live Translate — Google Blog](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-4-live-gemini-4-live-translate/)

---

## 5. 欧盟 AI Act：两项义务 12 月 2 日正式生效，开始能开罚单

**发生了什么**：12 月 2 日起，AI Act 新增禁令生效——禁止在欧盟投放、使用会生成未经同意的私密/性化内容（nudification）及儿童性虐待材料的 AI 系统，违反者最高罚 3,500 万欧元或全球年营业额 7%。同日，针对 2026 年 8 月 2 日前已上市生成式系统的**合成内容机器可读标识**过渡期结束，文本/图片/音频/视频输出必须可被机器识别为 AI 生成，违反者最高 1,500 万欧元或全球营业额 3%。附件三所列高风险系统的义务排到 2027-12-02。

**为什么值得关注**：这是「宣示」转「执行」的节点，且具有域外效力——只要产品在欧盟市场提供服务就受约束，出海团队要按「提供者」身份承担最高一档责任。工程上真正的难点在于：欧盟统一的标识技术标准与检测互操作细则仍未定稿，而压缩、转码、截图等常规处理很容易让水印失效，标注义务实际上会落到模型侧防护 + 平台侧检测两条链路上。两档罚则也常被混为一谈，3% 是标识义务、7% 是禁止性条款。

- 发布日期：2026-12-02
- 原始链接：
  - [AI Act ban on nudification apps starts applying — European Commission](https://commission.europa.eu/news-and-media/news/ai-act-ban-nudification-apps-starts-applying-2026-12-02_en)
  - [欧盟 AI 法案内容标记义务 12 月 2 日生效 — 经济观察网](https://m.eeo.com.cn/2026/1202/1110206.shtml)

---

## 顺带一提（未单列，但同期一手信息）

- **Claude Managed Agents for Amazon Bedrock 公测（12-01）**：AWS 托管 agent 运行时，工具跑在客户自己账号的 AgentCore 沙箱里，14 个区域开放、不额外收费。[AWS 公告](https://aws.amazon.com/about-aws/whats-new/2026/12/claude-managed-agents-amazon-bedrock-preview/)
- **Trainium3SR / Trainium4 路线（12-01）**：新的推理加速系统（Trainium3 + SRAM 芯片），Ergo 的 2,200 token/s Turbo 模式即跑在上面；Trainium4 定于 2027 年下半年量产。[re:Invent 汇总](https://aboutamazon.com/news/aws/aws-re-invent-2026-ai-news-updates)

---

## 筛选标准

1. **时间窗按一手发布/生效日计**：2026-11-30 至 12-06，以官方博客、机构公告的原始日期为准，转载日期不计入。
2. **一手源优先，媒体只用于交叉核对**：每条至少附一个可点开的原始链接（厂商官方博客、监管机构公告、独立评测机构）。媒体稿仅在核对数字口径时使用，不作为条目的唯一依据。
3. **看「变化」而不是「热度」**：判断是否改变了三件事之一——可测的能力边界、成本与可得性（价格/权重/区域）、或合规义务（生效日/罚则）。纯 PR、无数字的「最强」「颠覆」直接排除。
4. **标注口径与不确定性**：厂商自报数据一律写明条件（如 MiniMax 的 3 倍吞吐援引 SemiAnalysis、限定 100 TPS；AISI 的结果标注了护栏关闭、断网、配置错误）。有争议的地方保留分歧，不做单向结论。
5. **多样性配额**：能力与风险、模型与成本、产品形态、监管四类各至少一条，避免五条全是「又发了一个模型」。
6. **按影响半径排序**：优先选会改变开发者日常决策的事件（选型、单价、部署地、合规动作），其次才是发布会的声量。
