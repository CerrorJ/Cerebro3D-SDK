# Cerebro3D SDK 标识

SDK 标志（代码括号）：左右尖括号代表代码与 API，中间的四面晶体代表被 SDK 封装的 3D 能力。

它与产品 **Cerebro3D Studio**（蓝色六边形 C + 发光节点）刻意区分：SDK 标识不使用六边形或等轴 C 轮廓、不使用蓝色系、不使用发光节点。字标中的 “SDK” 标签是区分子品牌的位置，不可省略。

| 文件 | 用途 |
| --- | --- |
| `cerebro3d-sdk-mark.svg` | 标志，浅色底 |
| `cerebro3d-sdk-mark-on-dark.svg` | 标志，深色底 |
| `cerebro3d-sdk-lockup.svg` | 标志 + 字标横版，浅色底 |
| `cerebro3d-sdk-lockup-on-dark.svg` | 标志 + 字标横版，深色底 |
| `cerebro3d-sdk-app-icon.svg` | 头像 / App 图标（512×512，圆角 23%） |

playground 的 favicon 是 `apps/playground/public/cerebro3d-sdk.svg`，括号颜色随浏览器深浅色模式切换。

## 色彩

| 名称 | 色值 | 用途 |
| --- | --- | --- |
| Ink 墨色 | `#14161F` | 括号、字标、深色底 |
| Ember 余烬橙 | `#EA580C` | 主色、晶体左下面 |
| Glow 浅橙 | `#F5AC86` | 晶体左上面、深色底上的 SDK 标签 |
| Char 炭橙 | `#983908` | 晶体右下面 |
| Tint 橙雾 | `#FCE8DD` | 浅色底上的 SDK 标签底色 |

晶体右上面为 `#EE793D`。

## 字体

- 字标 “Cerebro3D”：Space Grotesk 600。
- “SDK” 标签：JetBrains Mono 700。

横版 SVG 中的文字是 `<text>`（已用 `textLength` 固定宽度），未安装上述字体时回退到系统字体。用于印刷或第三方平台前，请在设计工具中把文字转为轮廓。

## 使用规则

- 四周留白不少于标志宽度的 ¼；最小尺寸 16px。
- 不拉伸、不旋转、不改动晶体四个面的明暗关系。
- 橙色底上：括号与晶体上半改白，下半用墨色。
