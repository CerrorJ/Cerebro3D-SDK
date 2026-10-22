# 独立真实浏览器验收

2026-10-22 按 `verify` 技能执行，仅操作运行中的 Playground，不修改 SDK 或应用源码。测试入口为 `http://127.0.0.1:5190/`，CLI 为 agent-browser 0.37.1，使用独立命名会话 `cerebro-independent-qa`。CLI 实际可用，已加载其版本对应的 `skills get core` 指引。

本次指定的六项核心验收全部通过。证据位于 `artifacts/release/qa/`，其中截图来自实际界面，DOM 快照来自实际运行页面，导出的 JSON 是浏览器实际落盘文件。

| 用户可观察验收标准 | 实际操作与结果 | 证据 |
| --- | --- | --- |
| 导入本地真实 OBJ 并显示模型 | 使用文件输入上传仓库 `triangle.obj`，画布出现实心三角形，页面显示 `1 models / 8 roots` 和 `Model Loaded Successfully` | `01-obj-loaded.png` |
| 在画布点击选中模型 | 在可见三角形区域点击，页面显示 `SELECTION Triangle`、`TRANSFORM selection:Triangle` 和 `Picked Triangle` | `02-obj-selected.png`、`03-wireframe-dom.txt` |
| 修改选中模型材质 | 勾选“当前选中线框”，页面显示 `1 overrides` 与 `Enabled selection wireframe`，截图展示材质变化 | `03-wireframe-material.png`、`03-wireframe-dom.txt` |
| 通过现有用户界面创建测量 | 点击 `Run Measurement Probe`，页面显示 `1 measurements / last:1.732 world` | `04-measurement.png`、`04-measurement-dom.txt` |
| 通过现有用户界面创建标注与覆盖层 | 点击 `Run Overlay Probe`，页面显示 `1 annotations / 1 visible / 2 overlays / css3d:1 / hud:1` | `05-annotation-overlay.png`、`05-annotation-dom.txt` |
| 导出当前场景为实际 JSON 文件 | 独立浏览器导入同一 OBJ 后，实际鼠标点击 `Download Exporter Scene JSON`；文件成功落盘并通过 JSON.parse，包含 Triangle、87 个对象、1 个已加载模型 | `downloads/cerebro3d-playground-scene.json`（156,911 字节）、`real-download-result.json`、`07-cdp-real-download.png` |

## 下载环境的区分

agent-browser 的 `download` 命令在本环境两次尝试应用导出均返回 `Download was canceled`。控制实验在独立 `about:blank` 页面创建普通 Blob JSON 链接，且不调用 revoke，同样返回取消，因此不能将该现象直接判为应用导出缺陷。

随后使用单独 Chrome/CDP 会话，通过 `Browser.setDownloadBehavior(allow)` 明确允许下载，使用 DOM 文件输入上传真实 OBJ，再通过可信鼠标事件点击原应用的原导出按钮。应用保持原有代码，包括 `URL.revokeObjectURL` 调用；真正文件已写入 `qa/downloads/`，并从磁盘读取与解析。该结果验证了实际用户导出路径，没有用 eval 调用 exporter 返回值替代下载。复验脚本保存在 `artifacts/release/qa/check-real-download.mjs`。

## 范围限制

测量、标注使用 Playground 已提供的 probe 按钮，未声称支持页面上不存在的任意点击拾取编辑工作流。本次验收针对本机 WebGL 基础用户交互，不代表 WebGPU、真实 XR 设备、其他浏览器、复杂模型或长期运行已完成验收；这些须分别依据对应发布报告判断。导出验收验证场景快照生成与下载，不承诺该 JSON 是包含全部原始模型几何的无损交换格式。
