const http = require('http');
const fs = require('fs');
const path = require('path');
const PixelAgent = require('./pixel-agent');

// 全局错误兜底，防止进程崩溃
process.on('uncaughtException', (err) => {
  console.error('[未捕获异常]', err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[未处理拒绝]', reason);
});
const PORT = 3456;
const PUBLIC_DIR = path.join(__dirname, 'public');
const OUTPUT_DIR = path.join(__dirname, 'output');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const agent = new PixelAgent();

function sendJSON(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(JSON.parse(body)); }
      catch (e) { reject(new Error('无效的 JSON')); }
    });
    req.on('error', reject);
  });
}

// API 路由
const apiRoutes = {
  // 验证 API Key
  'POST /api/settings/validate': async (req, res) => {
    const body = await readBody(req);
    agent.updateConfig(body);
    const result = await agent.validateApiKey();
    sendJSON(res, result.valid ? 200 : 400, result);
  },

  // 保存设置（后端暂存）
  'POST /api/settings/save': async (req, res) => {
    const body = await readBody(req);
    agent.updateConfig(body);
    sendJSON(res, 200, { success: true, message: '设置已保存' });
  },

  // 角色分析
  'POST /api/analyze': async (req, res) => {
    const body = await readBody(req);
    agent.updateConfig(body.apiConfig || {});
    try {
      const analysis = await agent.analyzeCharacter({
        description: body.description,
        imageData: body.imageData
      });
      sendJSON(res, 200, { success: true, analysis });
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
  },

  // 生成九宫格
  'POST /api/generate': async (req, res) => {
    const body = await readBody(req);
    agent.updateConfig(body.apiConfig || {});
    try {
      const result = await agent.generatePixelGrid(body.analysis);
      // 保存生成的图片到 output 目录
      const savedImages = [];
      for (const img of result.images) {
        if (img.b64) {
          const filename = `${Date.now()}_${img.index}.png`;
          const filepath = path.join(OUTPUT_DIR, filename);
          fs.writeFileSync(filepath, Buffer.from(img.b64, 'base64'));
          savedImages.push({ ...img, b64: null, url: `/output/${filename}` });
        } else {
          savedImages.push(img);
        }
      }
      sendJSON(res, 200, { success: true, images: savedImages });
    } catch (err) {
      sendJSON(res, 500, { success: false, error: err.message });
    }
  },

  // 服务器状态
  'GET /api/status': async (req, res) => {
    sendJSON(res, 200, {
      status: 'ok',
      nodeVersion: process.version,
      apiKeyConfigured: !!agent.apiKey
    });
  }
};

function serveStatic(req, res) {
  let filePath = path.join(PUBLIC_DIR, req.url === '/' ? 'index.html' : req.url);
  const ext = path.extname(filePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const routeKey = `${req.method} ${req.url.split('?')[0]}`;
  const handler = apiRoutes[routeKey];

  if (handler) {
    handler(req, res).catch(err => {
      console.error('路由错误:', err);
      sendJSON(res, 500, { success: false, error: err.message });
    });
  } else if (req.url.startsWith('/output/')) {
    const filePath = path.join(OUTPUT_DIR, path.basename(req.url));
    const ext = path.extname(filePath);
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'image/png' });
      res.end(data);
    });
  } else {
    serveStatic(req, res);
  }
});

server.listen(PORT, () => {
  console.log(`  ✦ 像素人生成 Agent 服务已启动`);
  console.log(`  ✦ 访问地址: http://localhost:${PORT}`);
  console.log(`  ✦ 按 Ctrl+C 停止服务`);
  console.log(`  ✦ Node.js ${process.version}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，请关闭其他服务后重试`);
  } else {
    console.error('服务器错误:', err);
  }
});

