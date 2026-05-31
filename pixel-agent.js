const https = require('https');
const http = require('http');

class PixelAgent {
  constructor(config = {}) {
    this.apiKey = config.apiKey || process.env.OPENAI_API_KEY || '';
    this.baseUrl = config.baseUrl || 'https://api.openai.com/v1';
    this.imageApiKey = config.imageApiKey || this.apiKey;
    this.imageBaseUrl = config.imageBaseUrl || this.baseUrl;
    this.analysisModel = config.analysisModel || 'gpt-4o';
    this.imageModel = config.imageModel || 'dall-e-3';
    this.visionApiKey = config.visionApiKey || this.apiKey;
    this.visionBaseUrl = config.visionBaseUrl || this.baseUrl;
    this.visionModel = config.visionModel || this.analysisModel;
    this.provider = config.provider || 'openai';
  }

  updateConfig(config) {
    if (config.apiKey !== undefined) this.apiKey = config.apiKey;
    if (config.baseUrl !== undefined) this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    if (config.imageApiKey !== undefined) this.imageApiKey = config.imageApiKey;
    if (config.imageBaseUrl !== undefined) this.imageBaseUrl = config.imageBaseUrl.replace(/\/+$/, '');
    if (config.analysisModel !== undefined) this.analysisModel = config.analysisModel;
    if (config.imageModel !== undefined) this.imageModel = config.imageModel;
    if (config.visionApiKey !== undefined) this.visionApiKey = config.visionApiKey;
    if (config.visionBaseUrl !== undefined) this.visionBaseUrl = config.visionBaseUrl.replace(/\/+$/, '');
    if (config.visionModel !== undefined) this.visionModel = config.visionModel;
    if (config.provider !== undefined) this.provider = config.provider;
  }

  _parseUrl(baseUrl, endpoint) {
    const url = new URL(baseUrl);
    let basePath = url.pathname.replace(/\/+$/, '');
    // 当 baseUrl 没有路径（如 https://api.openai.com）时，默认使用 /v1
    if (!basePath) {
      basePath = '/v1';
    }
    const path = `${basePath}/${endpoint}`;
    return {
      hostname: url.hostname,
      port: url.port || 443,
      path,
      protocol: url.protocol
    };
  }

  _apiRequest(baseUrl, apiKey, endpoint, body) {
    return new Promise((resolve, reject) => {
      const data = JSON.stringify(body);
      const parsed = this._parseUrl(baseUrl, endpoint);
      const mod = parsed.protocol === 'http:' ? http : https;
      const options = {
        hostname: parsed.hostname,
        port: parsed.port,
        path: parsed.path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(data)
        }
      };
      const req = mod.request(options, (res) => {
        let responseData = '';
        res.on('data', (chunk) => responseData += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(responseData);
            if (res.statusCode >= 400) {
              reject(new Error(parsed.error?.message || `API error ${res.statusCode}`));
            } else {
              resolve(parsed);
            }
          } catch (e) {
            reject(new Error(`API returned status ${res.statusCode}: ${responseData.length > 300 ? responseData.slice(0,300) + "..." : responseData}`));
          }
        });
      });
      req.on('error', (e) => reject(new Error(`Request failed: ${e.message}`)));
      req.write(data);
      req.end();
    });
  }

  async analyzeCharacter({ description, imageData, refImages }) {
    return this._analyzeOpenAI(description, imageData, refImages);
  }

  async _analyzeOpenAI(description, imageData, refImages) {
    const useVision = !!imageData && this.visionModel;
    const mime = !imageData ? '' : (imageData.indexOf(',') > 0 ? imageData.split(',')[0] : 'image/png');
    const b64 = !imageData ? '' : (imageData.indexOf(',') > 0 ? imageData.split(',')[1] : imageData);

    // Build user message - try standard image_url format first
    const messages = [
      { role: 'system', content: this._getSystemPrompt() }
    ];

    if (imageData) {
      // First try: OpenAI-compatible vision format (content array with image_url)
      const userContent = [];
      if (description) userContent.push({ type: 'text', text: description });
      userContent.push({
        type: 'image_url',
        image_url: { url: `data:${mime};base64,${b64}`, detail: 'high' }
      });
      // 添加参考图
      if (refImages && refImages.length > 0) {
        refImages.forEach(function(ref) {
          if (ref && ref.data) {
            userContent.push({
              type: 'text',
              text: '以下参考图片对应部位描述：' + (ref.description || '无描述')
            });
            userContent.push({
              type: 'image_url',
              image_url: { url: 'data:' + (ref.mime || 'image/png') + ';base64,' + ref.data, detail: 'high' }
            });
          }
        });
      }
      messages.push({ role: 'user', content: userContent });

      const reqBody = {
        model: this.visionModel,
        messages,
        temperature: 0.7,
        max_tokens: 4096
      };

      try {
        const vBase = this.visionBaseUrl || this.baseUrl;
      const vKey = this.visionApiKey || this.apiKey;
      const response = await this._apiRequest(vBase, vKey, 'chat/completions', reqBody);
        const content = response.choices[0]?.message?.content;
        if (!content) throw new Error('分析结果为空');
        const analysis = JSON.parse(content);
        return this._normalizeAnalysis(analysis);
      } catch (err) {
        // If image_url format is not supported, fall back to embedding image in text
        if (err.message && err.message.indexOf('unknown variant') >= 0) {
          console.log('视觉模型不支持 image_url 格式，降级为文本嵌入方式');
          return this._analyzeWithEmbeddedImage(description, mime, b64);
        }
        throw err;
      }
    }

    // Text-only: use standard analysis model
    if (description) {
      messages.push({ role: 'user', content: description });
    } else {
      messages.push({ role: 'user', content: '请分析一个经典角色并设计像素化方案' });
    }

    const response = await this._apiRequest(this.baseUrl, this.apiKey, 'chat/completions', {
      model: this.analysisModel,
      messages,
      response_format: { type: 'json_object' },
      temperature: 0.7,
      max_tokens: 4096
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('分析结果为空');
    const analysis = JSON.parse(content);
    return this._normalizeAnalysis(analysis);
  }

  async _analyzeWithEmbeddedImage(description, mime, b64) {
    // Fallback: embed base64 image data in text content (compatible with more APIs)
    let textContent = (description ? description + '\n\n' : '') +
      '请分析这张角色图片，并完成三阶段推理分析。\n' +
      '图片数据（base64 ' + mime + '）：' + b64;
    // 参考图嵌入文本
    if (refImages && refImages.length > 0) {
      refImages.forEach(function(ref) {
        if (ref && ref.data) {
          textContent += '\n\n参考图片（' + (ref.description || '无描述') + '）：data:' + (ref.mime || 'image/png') + ';base64,' + ref.data;
        }
      });
    }

    const messages = [
      { role: 'system', content: this._getSystemPrompt() },
      { role: 'user', content: textContent }
    ];

    const vBase2 = this.visionBaseUrl || this.baseUrl;
    const vKey2 = this.visionApiKey || this.apiKey;
    const response = await this._apiRequest(vBase2, vKey2, 'chat/completions', {
      model: this.visionModel,
      messages,
      temperature: 0.7,
      max_tokens: 4096
    });

    const content = response.choices[0]?.message?.content;
    if (!content) throw new Error('分析结果为空');
    const analysis = JSON.parse(content);
    return this._normalizeAnalysis(analysis);
  }


  _getSystemPrompt() {
    return `你是一个专业像素角色设计师（Pixel Character Designer）。你的任务是通过严格的三阶段推理链路来分析一个角色，并设计出像素化的九宫格表现方案。

你必须以 JSON 格式输出（不要包含 markdown 代码块标记）。

## 推理链路

### 阶段一：角色识别
分析输入的角色是谁。如果输入是图片，仔细观察视觉特征来判断角色身份。

### 阶段二：外观特征抽取（从头到脚系统描述）
从头发到脚尖，系统地描述角色的每一个可见外观细节，不要遗漏任何部位。
如果只有文字描述，根据文字描述来填充以下所有字段；如果上传了参考图（如发型、服装等部位特写），仅参考图中角色的部位外观（发型、服装纹理、颜色等），忽略参考图的背景和无关环境元素。
用参考图的部位细节替换或补充对应字段的内容，确保参考图中的特征体现在正确的部位描述中。
注意：参考图可能不是像素风格。请将参考图中的外观特征「像素化」理解——提取简化的几何形状、纯色色块来表述，忽略渐变和过于复杂的细节纹理，用适合像素画的表现方式来描述。
颜色提取要求：对每一张参考图中的各部位，必须提取出具体的颜色特征。在 color_palette 中按部位列出对应的十六进制色值（如从发型参考图提取发色，从服装参考图提取衣服颜色）。在每个部位字段（outfit_upper、shoes 等）的描述中，必须在颜色后面标注对应的十六进制色值，例如"红色（#CC2222）紧身短袖"、"蓝色（#2244AA）长裤"，确保生图模型能精确还原参考图的颜色。

头部：
- head_details: 头部详细描述（发型样式、颜色长度、刘海形状、发饰、头冠、帽子等头部配饰）（字符串）
- face_expression: 面部表情详细描述，必须最详细（眼睛形状大小颜色、眉毛角度形状、鼻子形状、嘴巴形态表情、耳朵等）（字符串）

身体与比例：
- body_type: 体型特征描述（高矮胖瘦、身形比例等）（字符串）
- head_ratio: 头部相对于身体的比例（如"Q版大头"、"偏大头"、"写实比例"）（字符串）

服装：
- outfit_upper: 上身服装详细描述（颜色、款式、领口、袖子、材质等细节）（字符串）
- outfit_lower: 下身服装详细描述（颜色、款式、裤长裙长、材质等细节）（字符串）
- outfit_accessories: 服装配饰（腰带、手套、肩甲、披风、围巾等装饰物）（字符串）
- shoes: 鞋履详细描述（颜色、款式、高度、细节装饰等）（字符串）

整体特征：
- iconic_items: 标志性造型元素（武器、特殊饰品、独特标记等）（数组）
- color_palette: 核心配色（从外观提取的十六进制色值，4-6个）
- key_feature: 角色最具辨识度的视觉特征（如"标志性的红色披风"、"独特的机械手臂"、"标志性的王冠"等），九宫格中将重点表现这个特征（字符串）
- character_vibe: 根据角色定位设定的氛围/意境描述（如"黑暗压抑的末日战士"、"明亮活泼的童话公主"、"神秘优雅的暗夜精灵"），这个氛围将主导角色外观的整体设计方向（字符串）

### 阶段三：像素化映射设计
- pixel_style: 像素风格定位（如"HD 混合像素风格（高分辨率光影丰富）"）
- palette: 固定配色板（8色以内十六进制）
- proportions: 角色比例描述（如"Q版大头2头身"），应优先考虑较大头部比例
- description: 用于图片生成的详细角色外观描述，必须从头到脚覆盖所有可见细节，重点详述头部特征（脸型、眼睛、发型等），然后是服装配饰鞋履等（中文，300字以内）
- poses: 9个不同姿势的数组，每个姿势包含 name / viewpoint / prompt（英文DALL-E prompt）

JSON 结构示例：
{
  "name": "角色名称",
  "nameEn": "英文名",
  "source": "作品来源",
  "identity": "角色定位描述",
  "analysisSummary": "一句话总结分析结果",
  "traits": {
    "head_details": "金色短发背头、无发饰",
    "face_expression": "方脸、浓眉、锐利蓝色眼睛、紧抿嘴唇、表情坚毅",
    "body_type": "健壮高大",
    "head_ratio": "Q版大头",
    "outfit_upper": "红色紧身短袖战衣、蓝色领口、胸前金色S标志",
    "outfit_lower": "蓝色紧身长裤、红色腰带",
    "outfit_accessories": "红色披风、金色腰带扣",
    "shoes": "红色高筒靴、金色鞋边",
    "iconic_items": ["红色披风", "胸前S标志"],
    "color_palette": ["#003366", "#CC0000", "#FFD700", "#FFFFFF"],
    "key_feature": "红色披风和胸前S标志",
    "character_vibe": "正义凛然的超级英雄氛围"
  },
  "pixelDesign": {
    "pixel_style": "HD 混合像素风格",
    "palette": ["#hex x8"],
    "proportions": "Q版2.5头身",
    "description": "详细角色外观描述",
    "poses": [
      { "name": "正面站立", "viewpoint": "正面", "prompt": "..." },
      ...
    ]
  }
}`;
  }

  _normalizeAnalysis(analysis) {
    const defaultTraits = {
      head_details: '', face_expression: '', body_type: '', head_ratio: '',
      outfit_upper: '', outfit_lower: '', outfit_accessories: '', shoes: '',
      iconic_items: [], key_feature: '', character_vibe: '',
      color_palette: ['#333333', '#FFFFFF', '#CC0000']
    };
    const defaultDesign = {
      pixel_style: 'HD混合像素风格 高清细腻 光影丰富',
      palette: ['#333333', '#FFFFFF', '#CC0000', '#FFD700', '#FFA500'],
      proportions: 'Q版2.5头身', description: '', poses: []
    };
    return {
      name: analysis.name || '未知角色',
      nameEn: analysis.nameEn || '',
      source: analysis.source || '',
      identity: analysis.identity || '',
      analysisSummary: analysis.analysisSummary || '',
      traits: { ...defaultTraits, ...(analysis.traits || {}) },
      pixelDesign: { ...defaultDesign, ...(analysis.pixelDesign || {}) }
    };
  }

  async generatePixelGrid(analysis) {

    const design = analysis.pixelDesign;
    const poses = design.poses || [];
    if (poses.length === 0) throw new Error('没有姿势数据，请先完成分析');
    const targetPoses = poses.slice(0, 9);
    const prompt = this._buildGridPrompt(analysis, targetPoses);
    try {
      // 图片 API 地址为空时降级使用分析模型的地址
      const imgBase = this.imageBaseUrl || this.baseUrl;
      const imgKey = this.imageApiKey || this.apiKey;
      const response = await this._apiRequest(imgBase, imgKey, 'images/generations', {
        model: this.imageModel,
        prompt, n: 1, size: '1024x1024', response_format: 'b64_json'
      });
      // 兼容两种 API 返回格式：base64（OpenAI）或 URL（部分开源模型 API）
      const imgData = response.data[0];
      let b64 = imgData?.b64_json;
      if (!b64 && imgData?.url) {
        // 如果返回的是 URL，下载图片并转成 base64
        const imgResp = await fetch(imgData.url);
        const imgBuffer = await imgResp.arrayBuffer();
        b64 = Buffer.from(imgBuffer).toString('base64');
      }
      if (!b64) throw new Error('图片生成结果为空');
      return { images: [{ index: 0, poseName: '九宫格', viewpoint: '全部', b64 }], gridImage: null };
    } catch (err) {
      console.error('九宫格生成失败:', err.message);
      return { images: [{ index: 0, poseName: '九宫格', viewpoint: '全部', b64: null, error: err.message }], gridImage: null };
    }
  }

  _buildGridPrompt(analysis, poses) {
    const design = analysis.pixelDesign;
    const traits = analysis.traits;
    const poseList = poses.map((p, i) => (i+1) + '. ' + p.name + ' (' + p.viewpoint + ')').join('\n');
    return `An HD-2D high-resolution pixel art character sprite sheet of ${analysis.nameEn || analysis.name}, showing 9 different poses arranged in a 3x3 grid.

Character design - follow EXACTLY:
- Detailed appearance description (must follow precisely): ${design.description}
- Head details: ${traits.head_details}
- Face expression: ${traits.face_expression}
- Upper outfit: ${traits.outfit_upper}
- Lower outfit: ${traits.outfit_lower}
- Accessories: ${traits.outfit_accessories}
- Shoes: ${traits.shoes}
- Color palette (use these exact colors): ${traits.color_palette.join(', ')}
- Character vibe/atmosphere: ${traits.character_vibe}
- Key feature to highlight: ${traits.key_feature}
- Proportions: ${design.proportions}
- Pixel style: ${design.pixel_style}

9 poses in the grid (left to right, top to bottom):
${poseList}

Requirements:
- 2-bit pixel art, very low resolution, minimal pixel graphics
- Exactly 3x3 grid layout with 9 character sprites, equally divided grid cells
- Retro pixel style, clean simple lines, solid color fills only, NO gradients
- Every character detail from head to toe MUST be clearly visible in each sprite, with PARTICULAR focus on the head/face details (eyes, hair, facial features)
- Larger head proportion compared to body, chibi-like or Q-style big head aesthetic
- Flat color palette, minimal colors, 80s retro game aesthetic
- ALL 9 sprites MUST be the SAME scale and size, showing full body from head to feet
- Every pose MUST prominently emphasize the character's key visual feature to make it recognizable
- Each sprite centered in its cell with consistent vertical and horizontal positioning
- Sharp edges, no anti-aliasing
- Transparent background, completely empty background, no background color at all
- ONLY the character in each cell, NO objects, NO furniture, NO props, NO decorations
- ONE complete character per cell: exactly 1 head, 1 body, 2 arms, 2 legs per sprite
- No text, no watermark, no labels, no numbers`;
  }

  async validateApiKey() {
    try {
      await this._apiRequest(this.baseUrl, this.apiKey, 'chat/completions', { model: this.analysisModel, messages: [{role:'user',content:'hi'}], max_tokens:1 });
      return { valid: true, message: 'API Key 验证成功' };
    } catch (err) {
      return { valid: false, message: err.message };
    }
  }
}

module.exports = PixelAgent;
