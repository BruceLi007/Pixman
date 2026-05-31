/* === 像素人生成 Agent - 前端逻辑 === */

let selectedFile = null;
let currentAnalysis = null;
let isGenerating = false;

// 厂商预设
const PROVIDERS = {
  openai:    { name: 'OpenAI',          baseUrl: 'https://api.openai.com/v1',              models: ['gpt-4o','gpt-4o-mini','gpt-4-turbo'],    imgModels: ['dall-e-3'] },
  deepseek:  { name: 'DeepSeek',        baseUrl: 'https://api.deepseek.com/v1',            models: ['deepseek-v4-pro','deepseek-v4-flash','deepseek-chat','deepseek-reasoner'], imgModels: [] },
  qwen:      { name: '通义千问',         baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', models: ['qwen-plus','qwen-max','qwen-turbo'], imgModels: [] },
  glm:       { name: '智谱 GLM',        baseUrl: 'https://open.bigmodel.cn/api/paas/v4',   models: ['glm-4-plus','glm-4','glm-4-flash'],       imgModels: [] },
  kimi:      { name: 'Kimi 月之暗面',   baseUrl: 'https://api.moonshot.cn/v1',              models: ['moonshot-v1-8k','moonshot-v1-32k','moonshot-v1-128k'], imgModels: [] },
  doubao:    { name: '豆包',            baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', models: ['doubao-pro-32k','doubao-lite-32k'],     imgModels: [] },
  siliconflow: { name: '硅基流动',       baseUrl: 'https://api.siliconflow.cn/v1',            models: ['deepseek-v4-pro','deepseek-v4-flash','deepseek-llm','Qwen/Qwen2-VL-72B-Instruct'], imgModels: ['black-forest-labs/FLUX.1-dev','black-forest-labs/FLUX.1-schnell','stabilityai/stable-diffusion-3-5-large'] },
  custom:    { name: '自定义',          baseUrl: '',                                        models: [], imgModels: [] }
};

// ===== 设置面板 =====
function openSettings() {
  document.getElementById('settings-overlay').classList.add('open');
  document.getElementById('settings-panel').classList.add('open');
  loadSettings();
}
function closeSettings() {
  document.getElementById('settings-overlay').classList.remove('open');
  document.getElementById('settings-panel').classList.remove('open');
}
document.getElementById('settings-overlay').addEventListener('click', closeSettings);

function buildProviderOptions(selected) {
  return Object.entries(PROVIDERS).map(([k, v]) =>
    '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + v.name + '</option>'
  ).join('');
}

function onAnalysisProviderChange() {
  const key = document.getElementById('analysisProvider').value;
  const p = PROVIDERS[key];
  document.getElementById('analysisBaseUrl').value = p.baseUrl;
  document.getElementById('analysisModel').value = p.models[0] || '';
  document.getElementById('analysisModelList').textContent = p.models.length ? '常用: ' + p.models.join(', ') : '';
}
function onImageProviderChange() {
  const key = document.getElementById('imageProvider').value;
  const p = PROVIDERS[key];
  document.getElementById('imageBaseUrl').value = p.baseUrl;
  document.getElementById('imageModel').value = p.imgModels[0] || p.models[0] || '';
  document.getElementById('imageModelList').textContent = p.imgModels.length ? '常用: ' + p.imgModels.join(', ') : (p.models.length ? '可用文本模型: ' + p.models.join(', ') : '');
}

function onVisionProviderChange() {
  const key = document.getElementById('visionProvider').value;
  const p = PROVIDERS[key];
  if (p) {
    document.getElementById('visionBaseUrl').value = p.baseUrl;
    // Show vision-capable models from the provider
    const vlModels = p.models.filter(function(m) { return m.toLowerCase().indexOf('vl') >= 0 || m.toLowerCase().indexOf('vision') >= 0 || m.indexOf('Qwen2-VL') >= 0; });
    document.getElementById('visionModel').value = vlModels[0] || p.models[0] || '';
    document.getElementById('visionModelList').textContent = vlModels.length ? '视觉模型: ' + vlModels.join(', ') : (p.models.length ? '可用模型: ' + p.models.join(', ') : '');
  }
}

function useSameKey() {
  const ak = document.getElementById('analysisApiKey').value;
  document.getElementById('imageApiKey').value = ak;
}

function useVisionSameKey() {
  const ak = document.getElementById('analysisApiKey').value;
  document.getElementById('visionApiKey').value = ak;
}

// ===== 设置保存/加载 =====
function loadSettings() {
  document.getElementById('analysisProvider').innerHTML = buildProviderOptions();
  document.getElementById('imageProvider').innerHTML = buildProviderOptions();
  document.getElementById('visionProvider').innerHTML = buildProviderOptions();

  const saved = localStorage.getItem('pixelAgentConfig');
  let loadedConfig = null;
  if (saved) {
    try {
      const c = JSON.parse(saved);
      loadedConfig = c;
      document.getElementById('analysisProvider').value = c.analysisProvider || 'openai';
      document.getElementById('analysisApiKey').value = c.analysisApiKey || c.apiKey || '';
      document.getElementById('imageProvider').value = c.imageProvider || c.analysisProvider || 'openai';
      document.getElementById('imageApiKey').value = c.imageApiKey || c.analysisApiKey || c.apiKey || '';

    } catch (e) {}
  }
  onAnalysisProviderChange();
  onImageProviderChange();
  onVisionProviderChange();
  if (loadedConfig) {
    if (loadedConfig.analysisBaseUrl) document.getElementById('analysisBaseUrl').value = loadedConfig.analysisBaseUrl;
    if (loadedConfig.analysisModel) document.getElementById('analysisModel').value = loadedConfig.analysisModel;
    if (loadedConfig.imageBaseUrl) document.getElementById('imageBaseUrl').value = loadedConfig.imageBaseUrl;
    if (loadedConfig.imageModel) document.getElementById('imageModel').value = loadedConfig.imageModel;
    if (loadedConfig.visionBaseUrl) document.getElementById('visionBaseUrl').value = loadedConfig.visionBaseUrl;
    if (loadedConfig.visionModel) document.getElementById('visionModel').value = loadedConfig.visionModel;
    if (loadedConfig.visionProvider) document.getElementById('visionProvider').value = loadedConfig.visionProvider;
    if (loadedConfig.visionApiKey) document.getElementById('visionApiKey').value = loadedConfig.visionApiKey;
  }
}


async function saveSettings() {
  const config = {

    analysisProvider: document.getElementById('analysisProvider').value,
    analysisBaseUrl: document.getElementById('analysisBaseUrl').value,
    analysisApiKey: document.getElementById('analysisApiKey').value,
    analysisModel: document.getElementById('analysisModel').value,
    imageProvider: document.getElementById('imageProvider').value,
    imageBaseUrl: document.getElementById('imageBaseUrl').value,
    imageApiKey: document.getElementById('imageApiKey').value,
    imageModel: document.getElementById('imageModel').value,
    visionProvider: document.getElementById('visionProvider').value,
    visionBaseUrl: document.getElementById('visionBaseUrl').value,
    visionApiKey: document.getElementById('visionApiKey').value,
    visionModel: document.getElementById('visionModel').value
  };
  config.apiKey = config.analysisApiKey;
  config.baseUrl = config.analysisBaseUrl;
  config.imageApiKey = config.imageApiKey;
  config.imageBaseUrl = config.imageBaseUrl;

  localStorage.setItem('pixelAgentConfig', JSON.stringify(config));
  try {
    const res = await fetch('/api/settings/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });
    const data = await res.json();
    showSettingMsg(data.success ? '设置已保存' : '保存失败', 'success');
    closeSettings();
  } catch (err) {
    showSettingMsg('保存失败: ' + err.message, 'error');
  }
}

async function validateKey() {
  const config = {
    apiKey: document.getElementById('analysisApiKey').value,
    baseUrl: document.getElementById('analysisBaseUrl').value,
    analysisModel: document.getElementById('analysisModel').value,
    provider: 'openai'
  };
  const btn = event.target;
  btn.textContent = '验证中…';
  btn.disabled = true;
  try {
    const res = await fetch('/api/settings/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config)
    });
    const data = await res.json();
    showSettingMsg(data.message, data.valid ? 'success' : 'error');
  } catch (err) {
    showSettingMsg('验证失败: ' + err.message, 'error');
  }
  btn.textContent = '测试连接';
  btn.disabled = false;
}

function showSettingMsg(msg, type) {
  const el = document.getElementById('settingMessage');
  el.textContent = msg;
  el.className = 's-msg ' + type;
}

function toggleKeyVisibility(id) {
  const input = document.getElementById(id);
  input.type = input.type === 'password' ? 'text' : 'password';
}

// ===== 服务器状态 =====
async function checkStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    document.getElementById('status-indicator').className = 'status-dot ' + (data.status === 'ok' ? 'online' : 'error');
    document.getElementById('status-text').textContent = data.apiKeyConfigured ? '已配置' : '未配置';
  } catch (e) {
    document.getElementById('status-indicator').className = 'status-dot error';
    document.getElementById('status-text').textContent = '离线';
  }
}
setInterval(checkStatus, 10000);
checkStatus();

// ===== 文件上传 =====
function onFileSelected(event) {
  const file = event.target.files[0];
  if (!file) return;
  selectedFile = file;
  const reader = new FileReader();
  reader.onload = function(e) {
    document.getElementById('previewImg').src = e.target.result;
    document.getElementById('previewContainer').style.display = 'block';
    document.getElementById('uploadZone').style.display = 'none';
  };
  reader.readAsDataURL(file);
}

function removeFile() {
  selectedFile = null;
  document.getElementById('fileInput').value = '';
  document.getElementById('previewContainer').style.display = 'none';
  document.getElementById('uploadZone').style.display = 'block';
}

// ===== 多张参考图 =====
let referenceImages = [];

function addRefImage() {
  const list = document.getElementById('refList');
  const idx = referenceImages.length;
  const div = document.createElement('div');
  div.className = 'ref-item';
  div.id = 'refItem-' + idx;
  div.innerHTML =
    '<div class="ref-upload" id="refUp-' + idx + '" onclick="document.getElementById(\'refFile-' + idx + '\').click()">' +
      '<div class="upload-label">点击上传参考图</div>' +
    '</div>' +
    '<input type="file" id="refFile-' + idx + '" accept="image/*" style="display:none" onchange="onRefFileSelected(' + idx + ', event)">' +
    '<div class="ref-preview" id="refPrev-' + idx + '" style="display:none">' +
      '<img id="refImg-' + idx + '" alt="参考图">' +
      '<button class="preview-remove" onclick="removeRefImage(' + idx + ')">✕</button>' +
    '</div>' +
    '<input class="ref-desc" id="refDesc-' + idx + '" placeholder="描述这个部位（如：发型参考）" maxlength="100">';
  list.appendChild(div);
  referenceImages.push({ file: null, data: null });
}

function onRefFileSelected(idx, event) {
  const file = event.target.files[0];
  if (!file) return;
  referenceImages[idx].file = file;
  const reader = new FileReader();
  reader.onload = function(e) {
    document.getElementById('refImg-' + idx).src = e.target.result;
    document.getElementById('refPrev-' + idx).style.display = 'block';
    document.getElementById('refUp-' + idx).style.display = 'none';
  };
  reader.readAsDataURL(file);
}

function removeRefImage(idx) {
  referenceImages[idx] = null;
  const el = document.getElementById('refItem-' + idx);
  if (el) el.remove();
}

// ===== 推理链 =====
function showStep(num, content, status) {
  const step = document.getElementById('step' + num);
  const statusEl = document.getElementById('step' + num + 'Status');
  const body = document.getElementById('step' + num + 'Body');
  step.className = 'chain-step ' + (status === 'loading' ? 'active' : status === 'done' ? 'done' : '');
  statusEl.textContent = status === 'loading' ? '分析中…' : status === 'done' ? '完成' : '等待中';
  body.innerHTML = content || '';
}
function clearSteps() {
  for (let i = 1; i <= 3; i++) showStep(i, '', '');
}

function renderAnalysis(analysis) {
  const s1 = '<div style="font-weight:500;font-size:13px;color:var(--text);margin-bottom:2px">' + analysis.name +
    (analysis.nameEn ? ' <span style="color:var(--text-tertiary);font-weight:400">/ ' + analysis.nameEn + '</span>' : '') + '</div>' +
    (analysis.source ? '<div style="color:var(--text-tertiary);font-size:11px;margin-top:2px">' + analysis.source + '</div>' : '') +
    (analysis.identity ? '<div style="margin-top:4px;font-size:12px">' + analysis.identity + '</div>' : '') +
    (analysis.analysisSummary ? '<div style="margin-top:4px;font-size:12px;color:var(--accent)">' + analysis.analysisSummary + '</div>' : '');
  showStep(1, s1, 'done');

  const t = analysis.traits;
  let s2 = '';
  if (t.key_feature) {
    s2 += '<div style="margin-bottom:8px;padding:8px 10px;background:var(--accent-muted);border-radius:var(--radius);border:1px solid var(--accent)"><span style="color:var(--accent);font-weight:600;font-size:12px">★ 核心视觉特征</span><br><span style="font-size:13px;font-weight:500;color:var(--text)">' + t.key_feature + '</span></div>';
  }
  if (t.body_type) {
    s2 += '<div style="margin-bottom:5px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">体型</span><br><span style="font-size:12px">' + t.body_type + '</span></div>';
  }
  if (t.face_shape) {
    s2 += '<div style="margin-bottom:6px"><span style="color:var(--accent);font-size:10px;text-transform:uppercase;letter-spacing:0.05em;font-weight:600">▸ 头部特征</span><br><span style="font-size:12px;line-height:1.6">' + t.face_shape + '</span></div>';
  }
  if (t.hairstyle) {
    s2 += '<div style="margin-bottom:5px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">发型</span><br><span style="font-size:12px">' + t.hairstyle + '</span></div>';
  }
  if (t.character_vibe) {
    s2 += '<div style="margin-bottom:6px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">角色氛围</span><br><span style="font-size:12px;font-style:italic;color:var(--accent)">' + t.character_vibe + '</span></div>';
  }
  if (t.head_ratio) {
    s2 += '<div style="margin-bottom:5px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">头部比例</span><br><span style="font-size:12px">' + t.head_ratio + '</span></div>';
  }
  if (t.outfit) {
    s2 += '<div style="margin-bottom:5px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">服装</span><br><span style="font-size:12px">' + t.outfit + '</span></div>';
  }
  if (t.iconic_items && t.iconic_items.length) {
    s2 += '<div style="margin-bottom:6px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">标志性元素</span><br>' +
      t.iconic_items.map(function(p) { return '<span class="tag item">' + p + '</span>'; }).join('') + '</div>';
  }
  if (t.color_palette && t.color_palette.length) {
    s2 += '<div style="margin-bottom:6px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">配色</span><br>' +
      t.color_palette.map(function(c) { return '<span class="tag color" style="color:' + c + '">' + c + '</span>'; }).join('') + '</div>';
  }
  showStep(2, s2 || '<span style="color:var(--text-tertiary)">无数据</span>', 'done');

  const d = analysis.pixelDesign;
  let s3 = '';
  s3 += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px">';
  s3 += '<div><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">风格</span><br><span style="font-size:12px">' + (d.pixel_style || '-') + '</span></div>';
  s3 += '<div><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">比例</span><br><span style="font-size:12px">' + (d.proportions || '-') + '</span></div>';
  s3 += '</div>';
  if (d.palette && d.palette.length) {
    s3 += '<div style="margin-bottom:8px"><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">色板</span><br>' +
      d.palette.map(function(c) { return '<span class="tag color" style="color:' + c + '">' + c + '</span>'; }).join('') + '</div>';
  }
  if (d.poses && d.poses.length) {
    s3 += '<div><span style="color:var(--text-tertiary);font-size:10px;text-transform:uppercase;letter-spacing:0.05em">九宫格姿势</span><br>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:2px;margin-top:4px">' +
      d.poses.slice(0,9).map(function(p,i) { return '<div style="background:var(--bg);padding:4px 6px;border-radius:3px;font-size:10px;text-align:center;color:var(--text-secondary)">' + (i+1) + '. ' + p.name + '</div>'; }).join('') +
      '</div></div>';
  }
  showStep(3, s3 || '<span style="color:var(--text-tertiary)">无数据</span>', 'done');

  document.getElementById('chainEmpty').style.display = 'none';
  document.getElementById('chainContent').style.display = 'block';
}

function renderGrid(images) {
  document.getElementById('resultEmpty').style.display = 'none';
  document.getElementById('resultLoading').style.display = 'none';
  const grid = document.getElementById('resultGrid');
  grid.innerHTML = '';

  // Single sprite sheet image (九宫格合一图)
  if (images.length === 1) {
    grid.style.display = 'block';
    grid.style.gridTemplateColumns = '';
    const img = images[0];
    if (img.error) {
      grid.innerHTML = '<div style="padding:40px;text-align:center;color:var(--error);font-size:13px">' + img.error + '</div>';
    } else if (img.url) {
      grid.innerHTML = '<img src="' + img.url + '" alt="角色九宫格" style="width:100%;max-width:600px;display:block;margin:0 auto;image-rendering:pixelated;border-radius:var(--radius)">';
    } else if (img.b64) {
      grid.innerHTML = '<img src="data:image/png;base64,' + img.b64 + '" alt="角色九宫格" style="width:100%;max-width:600px;display:block;margin:0 auto;image-rendering:pixelated;border-radius:var(--radius)">';
    }
    return;
  }

  // Fallback: multiple images (original grid behavior)
  grid.style.display = 'grid';
  const cols = Math.min(3, images.length);
  grid.style.gridTemplateColumns = 'repeat(' + cols + ', 1fr)';
  images.forEach(function(img, i) {
    const cell = document.createElement('div');
    cell.className = 'grid-cell';
    if (img.error) {
      cell.innerHTML = '<div class="cell-error">' + img.poseName + '<br><span style="font-size:10px;color:var(--text-tertiary)">' + img.error + '</span></div>';
    } else if (img.url) {
      cell.innerHTML = '<img src="' + img.url + '" alt="' + img.poseName + '" loading="lazy"><div class="cell-label">' + img.poseName + '</div>';
    } else if (img.b64) {
      cell.innerHTML = '<img src="data:image/png;base64,' + img.b64 + '" alt="' + img.poseName + '"><div class="cell-label">' + img.poseName + '</div>';
    }
    grid.appendChild(cell);
  });
}

function buildApiConfig() {
  return {
    provider: 'openai',
    apiKey: document.getElementById('analysisApiKey').value,
    baseUrl: document.getElementById('analysisBaseUrl').value,
    analysisModel: document.getElementById('analysisModel').value,
    imageApiKey: document.getElementById('imageApiKey').value,
    imageBaseUrl: document.getElementById('imageBaseUrl').value,
    imageModel: document.getElementById('imageModel').value,
    visionApiKey: document.getElementById('visionApiKey').value,
    visionBaseUrl: document.getElementById('visionBaseUrl').value,
    visionModel: document.getElementById('visionModel').value
  };
}

// ===== 主流程 =====
async function startGeneration() {
  if (isGenerating) return;
  isGenerating = true;
  const btn = document.getElementById('generateBtn');
  btn.disabled = true;
  btn.classList.add('loading');

  clearSteps();
  document.getElementById('chainEmpty').style.display = 'none';
  document.getElementById('chainContent').style.display = 'block';
  document.getElementById('resultEmpty').style.display = 'none';
  document.getElementById('resultGrid').style.display = 'none';
  document.getElementById('resultGrid').innerHTML = '';
  document.getElementById('resultLoading').style.display = 'flex';
  document.getElementById('loadingFill').style.width = '0%';
  document.getElementById('loadingSub').textContent = '分析角色特征中…';

  try {
    const config = buildApiConfig();
    const description = document.getElementById('descInput').value.trim();
    let imageData = null;
    if (selectedFile) {
      const dataUrl = document.getElementById('previewImg').src;
      const parts = dataUrl.split(',');
      const mime = parts[0].split(':')[1].split(';')[0];
      const b64 = parts[1];
      imageData = mime + ',' + b64;
    }

    showStep(1, '正在分析…', 'loading');

    // 收集参考图
    const refImages = referenceImages.filter(function(r) { return r && r.data; }).map(function(r) {
      const dataUrl = r.data;
      const parts = dataUrl.split(',');
      const mime = parts[0].split(':')[1].split(';')[0];
      const b64 = parts[1];
      return { data: b64, mime: mime, description: document.getElementById('refDesc-' + referenceImages.indexOf(r)).value || '' };
    });

    const analyzeRes = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: description, imageData: imageData, refImages: refImages, apiConfig: config })
    });
    const analyzeData = await analyzeRes.json();
    if (!analyzeData.success) throw new Error(analyzeData.error || '分析失败');

    currentAnalysis = analyzeData.analysis;
    renderAnalysis(currentAnalysis);
    document.getElementById('loadingFill').style.width = '40%';
    document.getElementById('loadingSub').textContent = '正在生成像素角色…';

    const genRes = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis: currentAnalysis, apiConfig: config })
    });
    const genData = await genRes.json();
    if (!genData.success) throw new Error(genData.error || '生成失败');


    document.getElementById('loadingFill').style.width = '100%';
    setTimeout(function() {
      document.getElementById('resultLoading').style.display = 'none';
      if (genData.images) renderGrid(genData.images);
    }, 400);

  } catch (err) {
    document.getElementById('resultLoading').style.display = 'none';
    document.getElementById('resultEmpty').style.display = 'block';
    document.getElementById('resultEmpty').querySelector('.result-empty-text').textContent = err.message;
  }

  btn.disabled = false;
  btn.classList.remove('loading');
  isGenerating = false;
}

document.getElementById('descInput').addEventListener('keydown', function(e) {
  if (e.key === 'Enter' && e.ctrlKey) startGeneration();
});

loadSettings();
