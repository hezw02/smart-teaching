import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';

// 讯飞 TTI 图片生成 - 签名生成
const XF_TTI_HOST = 'maas-api.cn-huabei-1.xf-yun.com';
const XF_TTI_PATH = '/v2.1/tti';
const XF_TTI_API_KEY = 'c1e4a9857c125a7096af9309e10699b7';
const XF_TTI_API_SECRET = 'ZmZjNDQxZDhmYjIwMTBmMDJiMWQ0ZTM1';

function buildXFAuthorization() {
  const date = new Date().toUTCString();
  const requestLine = `POST ${XF_TTI_PATH} HTTP/1.1`;
  const tmp = `host: ${XF_TTI_HOST}\ndate: ${date}\n${requestLine}`;
  const hmac = crypto.createHmac('sha256', XF_TTI_API_SECRET);
  hmac.update(tmp);
  const signature = hmac.digest('base64');
  const origin = `api_key="${XF_TTI_API_KEY}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`;
  const authorization = Buffer.from(origin).toString('base64');
  const params = new URLSearchParams({ authorization, date, host: XF_TTI_HOST });
  return `?${params.toString()}`;
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // 讯飞 TTI — 必须放在 /api/xfyun 前面确保优先匹配
      '/api/xfyun/tti': {
        target: `https://${XF_TTI_HOST}`,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            const authQuery = buildXFAuthorization();
            // http-proxy 的 path 可以直接带 query string
            proxyReq.path = XF_TTI_PATH + authQuery;
          });
        },
      },
      '/api/xfyun': {
        target: 'https://maas-coding-api.cn-huabei-1.xf-yun.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/xfyun/, '/v2'),
      },
      '/api/image': {
        target: 'https://api.bananarouter.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/image/, '/v1'),
      },
      '/api/doubao/image': {
        target: 'https://ark.cn-beijing.volces.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/doubao\/image/, '/api/v3/images/generations'),
      },
    },
  },
});
