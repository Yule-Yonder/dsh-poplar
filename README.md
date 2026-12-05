# 白杨 Poplar

> 先扎根，后成林。
> Root first, then the forest.

dsh（DeepSeek Harness）的学习引擎插件：题目状态、知识图谱、学科地图和复习卡片由引擎记录与校验，进度文档与界面从同一份数据生成。

## 项目组成

- `poplar/` 是 Python 引擎，事件日志负责记录学习状态。
- `index.js` 和 `lib/` 是 dsh 宿主侧插件，负责工具、路由和守卫。
- `src/` 是浏览器界面源码，`client.js` 是构建后的界面入口。
- 学习库单独存放，当前项目的适配层位于 `java-study/_ai/tutor/`，数据位于 `java-study/vault/00-纲领/study/`。

## 学习与界面

在 dsh 中使用学习库工作区会话。输入区提供打开图谱、复习闪卡、暂存和恢复入口；右侧栏提供进度、图谱和掌握度。图谱支持知识节点选择、学习或复习候选，以及全屏和缩放。

学习过程中的题目、判定、复测和图谱变更通过 `study_*` 工具登记。`events.jsonl` 是学习状态的事件日志，`progress.md` 和 `学科地图.md` 由引擎生成。学习数据和个人配置属于学习库，不随插件发布。

## 开发与验证

插件要求 Node.js 22.19 或更新版本及兼容的 dsh 宿主，Python 引擎要求 Python 3.11 或更新版本。安装依赖后在本目录执行：

```powershell
npm run build
npm test
```

`npm run build` 更新 `client.js`。引擎测试使用学习库的 Python 环境，在本目录执行 `D:/dev/project/java-study/.venv/Scripts/python.exe -m pytest`。宿主接线测试需设置 `POPLAR_DSH_EXE` 后运行 `npm run test:host`，依赖学习库的用例还需指定 `POPLAR_STUDY_ROOT`，优先使用隔离测试副本。

复习评分功能受学习库本地 `review_module` 开关控制。卡片格式和评分一致性的当前支持范围、桌面验证情况及后续计划以 [实施计划](docs/学习引擎实施计划.md) 和 [界面交接](handoff/study-ui/01-需求交接.md) 为准。
