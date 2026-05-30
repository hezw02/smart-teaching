/**
 * 讯飞星火 TTI 图片生成 API
 * 通过 Vite 代理转发到 maas-api.cn-huabei-1.xf-yun.com/v2.1/tti
 * 代理层自动处理 HMAC-SHA256 签名
 */

const API_BASE = '/api/xfyun/tti';
const APP_ID = import.meta.env.VITE_XFYUN_APP_ID || '';
const MODEL_ID = 'xopqwentti20b';

/** 尺寸映射：课件比例 → 讯飞 TTI 支持的分辨率 */
const SIZE_MAP = {
  '3:2': { width: 1024, height: 768 },
  '9:16': { width: 576, height: 1024 },
};

/**
 * 调用讯飞星火 TTI 生成图片
 * @param {Object} params - 同 generateCardImage
 * @returns {Promise<{imageDataUrl: string}>}
 */
export async function generateCardImageXF(params) {
  const { cardSize = '3:2' } = params;
  const dims = SIZE_MAP[cardSize] || SIZE_MAP['3:2'];
  const seed = Math.floor(Math.random() * 2147483647);

  // 复用 imageGen 的 prompt 构建
  const { buildImagePrompt } = await import('./imageGen');
  const prompt = buildImagePrompt(params);

  const body = {
    header: {
      app_id: APP_ID,
      patch_id: [],
    },
    parameter: {
      chat: {
        domain: MODEL_ID,
        width: dims.width,
        height: dims.height,
        seed,
        num_inference_steps: 20,
        guidance_scale: 5.0,
        scheduler: 'Euler',
      },
    },
    payload: {
      message: {
        text: [
          { role: 'user', content: prompt },
        ],
      },
    },
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 240000);

  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(`讯飞 TTI 请求失败 (${response.status}): ${errorBody}`);
    }

    const data = await response.json();

    if (data.header?.code !== 0) {
      throw new Error(`讯飞 TTI 返回错误 (${data.header?.code}): ${data.header?.message || '未知错误'}`);
    }

    const b64 = data.payload?.choices?.text?.[0]?.content;
    if (!b64) {
      throw new Error('讯飞 TTI 未返回图片数据');
    }

    const imageDataUrl = `data:image/png;base64,${b64}`;

    return { imageDataUrl };
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('讯飞 TTI 图片生成超时（240秒），请重试');
    }
    throw error;
  }
}
