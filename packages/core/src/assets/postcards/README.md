# 旅途来信

正式画集有 50 个目的地、111 个场景。Minho 可以寄回 222 封不同的来信。原有 25 个目的地的 61 张明信片各有两套互动，共用各自的淡彩背景。另保留 61 幅原画及配套来信，供历史回放或缺少动作素材的形象使用。详见 [经典地标](./classics/README.md)。

另外 25 个目的地共 50 张明信片。淡彩版重绘了前一版的 12 幅相遇场景，另外 38 幅也加入了互动。32 幅有当地人，18 幅有动物。每个目的地的两张卡采用不同动作。作品名称、场景、文案及对应图片集中在 [rights-review](./rights-review/README.md)，其余 14 张景点卡在 [landmarks](./landmarks/)。

景点和作品灵感目录的 `cards.js` 记录场景和合成位置。新旅行只选用 `-v3.webp`。每景的 `previousImageIds` 保留历史文件名（不含扩展名），共 50 幅初版和 12 幅相遇版，用于老存档回放。构建与离线缓存包含这 112 幅背景和 61 幅经典地标互动图，共 173 幅。经典地标的 61 幅原图仍由 `/scenes/` 提供。

## 淡彩画面

以旧系列的 [悉尼歌剧院](../../../../../apps/web/public/scenes/scene--australia-sydney-opera-house--companion-rare--v01.webp) 为色调参考，保留浅色纸纹、细线和远景雾气。每幅独立绘制，背景不含猫。内置 imagegen 的提示词模板、参考图路径与场景参数见 [景点](./landmarks/prompts.v3.json) 和 [作品灵感](./rights-review/prompts.v3.json)。历史参数保留在各自的 `prompts.json`。

## 猫的动作

基础六个姿势沿用生产资源。嗅闻、伸爪、伸懒腰和招手取自项目已有的 [Minho 水彩姿势](../../../../../docs/art/candidates/portraits/minho-watercolor-v2/poses/)，对应文件已按 [项目美术审批清单](../../../../../docs/art/reviews/all-existing-assets-approval-2026-09-29.json) 核对。开发版使用原 PNG，生产版由 Sharp 转为透明 WebP，质量 94、透明通道质量 100，路径为 `apps/web/public/postcard-poses/minho/{pose}-v2.webp`。

Minho 另有 20 幅互动原画。首批包含回眸、双爪扑接、伏低观察、起身够取、轻拨、跨步、听声、打哈欠、舔水和仰望。第二批补入抬鼻轻嗅、踩奶、打滚、背身挥爪、歪头打量、舔爪洗脸、揣爪趴卧、捧爪、小跑和侧躺扑抓。

内置 imagegen 以原有伸爪、行走两幅为参照生成透明图，[提示词](./poses.v1.json)中的 `{pose}` 替换为对应动作描述。Sharp 等比缩至长边 840 像素，WebP 质量 94、透明通道质量 100。开发版和生产版共用 [Minho 透明图](../../../../../apps/web/public/postcard-poses/minho/) 中的 `{action}-v1.webp`。小程序的资源域名也须提供这些文件。以上新增原画不在旧审批清单内。

经典地标 61 景在 `cards.js` 的 `interaction` 和 `revisit` 中分别保存初遇和重游的动作、落脚点、朝向和来信，按相册中同景最近的版本轮换。其余 50 景同样按最近的版本轮换 `interaction` 与基础姿势和来信。七天的期限只影响选景去重。若当前形象的 `postcardActions` 中缺少对应文件映射，则沿用该形象原动作及配套文案。配方的 `pose` 保留基础姿势分类，具体动作见 `composition.id` 及猫图层路径。已寄出的卡片按保存的配方回放。

调整互动时，用合成后的 1200 × 900 成图检查鼻尖、前爪、视线、承重面和信纸遮挡。`compositionSlot` 的 `x`、`y` 是去除透明留白后猫的底边中点，`scale` 是猫的可见高度占画面高度的比例。`flip` 可水平镜像。淡彩版按落脚轮廓绘制投影，并在猫身下沿反射少量地面颜色。旧图沿用先前的合成方式。

默认信纸放在猫对侧的下方。`noteAtTop: true` 改为猫同侧的上方，`noteOnLeft` 可单独指定左侧（true）或右侧（false）。猫的姿势和信纸位置随出行配方保存。换图时保留旧路径可让已收卡片继续显示当时的画面。
