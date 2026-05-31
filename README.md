# Pixman — 像素人生成 Agent

一款基于 AI 的像素角色设计师。输入角色描述或图片，自动分析角色特征并生成 3×3 像素九宫格精灵表。

## 功能

- **角色分析** — 上传角色图片或输入文字描述，AI 自动识别角色并抽取外观特征
- **三阶段推理链** — 角色识别 → 外观特征抽取（头部、表情、服装、鞋履等）→ 像素化映射设计
- **像素九宫格生成** — 一键生成 3×3 像素精灵表，HD-2D 混合像素风格
- **参考图细化** — 可上传多张部位参考图（发型、服装等）并精确提取颜色
- **多厂商支持** — 兼容 OpenAI、硅基流动、DeepSeek、通义千问、智谱 GLM 等多种 API

## 快速开始

### 环境要求

- Node.js 18+
- 一个兼容 OpenAI 标准的 API Key（推荐硅基流动，同时支持推理和图片生成）

### 启动

`ash
node server.js
`

访问 http://localhost:3456

### 配置

点击右上角 ⚙ 齿轮按钮，分别配置：

| 配置项 | 推荐值 |
|---|---|
| 推理/文本模型 | deepseek-v4-pro（或 gpt-4o） |
| 视觉模型（识图） | Qwen/Qwen2-VL-72B-Instruct |
| 图片生成模型 | lack-forest-labs/FLUX.1-dev |

## 项目结构

`
├── server.js          # HTTP 服务（端口 3456）
├── pixel-agent.js     # AI 核心逻辑（分析 + 生成）
├── prompts.md         # 提示词文档
├── public/
│   ├── index.html     # 前端页面
│   ├── app.js         # 前端逻辑
│   └── style.css      # 样式
└── output/            # 生成图片输出目录
`

## 提示词

项目包含两套提示词：
- **System Prompt** — 分析角色特征的三阶段推理链路
- **Image Prompt** — 生成像素九宫格的要求描述

详见 prompts.md。

## 许可证

MIT
