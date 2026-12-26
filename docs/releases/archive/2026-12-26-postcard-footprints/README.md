# 2026-12-26 旅行相册与重游来信

[咪游记](https://bravecat.netlify.app/) 的 Web/PWA 已更新。相册增加淡彩足迹地图、相遇进度与重游纪念章。50 个目的地、111 景共 222 封互动来信。旧照仍可回看。作品灵感的 36 景已随本次 Web 版本发布，素材集中在 [rights-review](../../../../packages/core/src/assets/postcards/rights-review/README.md)，尚未逐项核验授权。

## 版本与回退点

- [PR #29](https://github.com/CCharlesMeng/BraveCat/pull/29) 合入主分支的 `a1456cf5d27fde3963d2fbf716720ca80f6737e8` 通过了 [CI](https://github.com/CCharlesMeng/BraveCat/actions/runs/51923661871) 和 [E2E](https://github.com/CCharlesMeng/BraveCat/actions/runs/51923662049)。
- 在独立干净工作树运行根构建和打包脚本，按 [manifest](manifest.json) 重新比对压缩包及解包后的全部 348 个文件。归档包 SHA-256 为 `9465c59d987ef4321170e65cdeb2d2165f22ab539d13cbef6bc2f63d14bbd4ad`。清单保留打包时的候选状态。
- Netlify CLI 将冻结目录发布至原站点 `2a965a34-74ab-457c-89f6-de16a1286d87`。[部署回执](netlify-deploy.json) 和 [生产引用](published.json) 均指向 [6b2f80dd0907d3723370f1b8](https://6b2f80dd0907d3723370f1b8--bravecat.netlify.app/)。切换前生产部署为 [6abc8a3fe81507debcb94a93](https://6abc8a3fe81507debcb94a93--bravecat.netlify.app/)，回退前需按[手册](../../netlify-operations.md) 再核对状态和存档兼容性。

## 验收

[HTTPS 校验](http.json) 共 357 项，首轮全部通过。部署专属域名比对 347 个公开文件及根页面，另验缺失图片返回 404。主域名复核根页面、index.html、清单、SW、注册脚本、入口 JS 和 CSS，以及缺失图片 404。校验 MIME、内容指纹与缓存规则。首页比对仅扣除 Netlify 在字符集声明后添加的本站托管说明注释及其换行。`_headers` 通过响应头验证。

在主域名的隔离 Chromium 会话中关闭 SW，使用测试相册验证 [390×844 足迹地图](390-footprint-map.png)、[明信片列表](390-footprint-postcards.png)、[重游来信](390-footprint-surprise.png) 和 [1280×720 地图](1280-footprint-map.png)。从地图翻看两封信、返回足迹、读后刷新清除提醒，以及空相册的分区切换均通过。

另用同一隔离浏览器配置在发布前领养「团子」。旧版首次等待 60 秒时缓存仍未就绪，重开并等待后确认旧 SW 已接管。发布后首次访问仍加载 `index-C3jnuTqH.js`，触发 SW 更新并等待安装完成，刷新后加载 `index-DatWmxPG.js`。[领养状态保留](after.png)，未清理 IndexedDB。断网重载可进入[足迹地图](offline-map.png)。断网重开后在 [320×640](short.png) 切换至故事分区，能够[滚至末尾](short-scroll.png)并切回明信片。详见[测试日志](upgrade.txt)。

上述结果覆盖桌面 Chromium 和浏览器模拟的小屏尺寸。未验证真机安装、系统分享、备份导入导出或所有场景的离线游玩。本次未发布微信小程序。
