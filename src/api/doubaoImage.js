/**
 * 豆包 Seedream 5.0 图片生成 API
 * OpenAI 兼容接口，通过 Vite 代理转发到 ark.cn-beijing.volces.com
 */

const API_BASE = '/api/doubao/image';
const API_KEY = import.meta.env.VITE_DOUBAO_API_KEY || '';

/** 尺寸映射：课件比例 → 豆包支持的尺寸（≥3686400px） */
const SIZE_MAP = {
  '3:2': '2048x2048',
  '9:16': '2048x2048',
};

/**
 * 调用豆包 Seedream 5.0 生成图片
 * @param {Object} params - 同 generateCardImage
 * @returns {Promise<{imageDataUrl: string}>}
 */
export async function generateCardImageDoubao(params) {
  const { cardSize = '3:2' } = params;
  const size = SIZE_MAP[cardSize] || '2K';

  // 复用 imageGen 的 prompt 构建
  const { buildImagePrompt } = await import('./imageGen');
  const prompt = buildImagePrompt(params);

  const body = {
    model: 'doubao-seedream-5-0-260128',
    prompt,
    n: 1,
    size,
    response_format: 'b64_json',
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 240000);

  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(`豆包 Seedream 请求失败 (${response.status}): ${errorBody}`);
    }

    const data = await response.json();

    const b64 = data.data?.[0]?.b64_json;
    if (!b64) {
      throw new Error('豆包 Seedream 未返回图片数据');
    }

    const imageDataUrl = `data:image/png;base64,${b64}`;

    return { imageDataUrl };
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('豆包 Seedream 图片生成超时（240秒），请重试');
    }
    throw error;
  }
}
