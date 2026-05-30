/**
 * GPT Image-2 文生图 API 调用封装
 * 通过 BananaRouter 网关转发到 OpenAI 兼容的 images/generations 端点
 * 文档: https://bananarouter.com/docs/gpt-image-2
 */

const API_KEY = import.meta.env.VITE_IMAGE_API_KEY || '';
const API_BASE = '/api/image/images/generations';

/**
 * 调用 GPT Image-2 生成知识卡片图片
 * @param {Object} params - 生成参数
 * @param {string} params.topic - 教学主题
 * @param {string} params.cardType - 卡片类型（概念卡/时间线卡/对比卡/流程卡/全景图卡）
 * @param {string} params.cardStyle - 卡片风格（学术清透/温暖手稿/潮玩科技）
 * @param {string} params.cardSize - 尺寸比（4:3 / 9:16）
 * @param {string} params.bookName - 参考教材名
 * @param {string} params.notes - 补充说明
 * @returns {Promise<{imageDataUrl: string, revisedPrompt: string}>}
 */
export async function generateCardImage(params) {
  const { topic, cardType, cardStyle, cardSize, bookName, notes } = params;

  const prompt = buildImagePrompt({ topic, cardType, cardStyle, bookName, notes });

  // 尺寸映射
  const SIZE_MAP = {
    '3:2': '1536x1024',
    '9:16': '720x1280',
  };
  const size = SIZE_MAP[cardSize] || '1536x1024';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 240000);

  try {
    const response = await fetch(API_BASE, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: 'gpt-image-2',
        prompt,
        n: 1,
        size,
        quality: 'medium',
        output_format: 'b64_json',
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      let errorMsg = `图片生成失败 (${response.status})`;
      try {
        const errJson = JSON.parse(errorBody);
        errorMsg = errJson.error?.message || errorMsg;
      } catch {}
      throw new Error(errorMsg);
    }

    const data = await response.json();

    if (!data.data || !data.data[0] || !data.data[0].b64_json) {
      throw new Error('API 返回格式异常，未找到图片数据');
    }

    const b64 = data.data[0].b64_json;
    const imageDataUrl = `data:image/png;base64,${b64}`;
    const revisedPrompt = data.data[0].revised_prompt || '';

    return { imageDataUrl, revisedPrompt };
  } catch (error) {
    clearTimeout(timeoutId);
    if (error.name === 'AbortError') {
      throw new Error('图片生成超时（240秒），请重试');
    }
    throw error;
  }
}

/**
 * 构建文生图 prompt —— 综合主题、卡片类型、风格等信息，
 * 生成详细的视觉描述，指导 GPT Image-2 绘制知识卡片图片
 */
export function buildImagePrompt({ topic, cardType, cardStyle, bookName, notes }) {
  // ---- 课件类型 → 内容方向（只给方向，不给结构模板） ----
  const typeDirections = {
    '概念总览': '以"{topic}"为中心，呈现核心概念及其关联，形成知识全貌。内容精炼，层次分明，便于理解整体框架。',
    '时间线卡': '按时间顺序呈现"{topic}"的发展脉络与关键节点。脉络清晰，节点突出，展现演进过程。',
    '教学讲义': '以教学逻辑组织"{topic}"内容，突出重点与层次。结构清晰，便于讲授与学习。',
    '重点提要': '提炼"{topic}"的核心要点，便于快速记忆与回顾。抓大放小，一目了然。',
    '全景图卡': '展现"{topic}"的全局结构与各组成部分的关系。整体布局，一目了然。',
    '宣传海报': '以吸引人的方式呈现"{topic}"，适合展示与传播。视觉冲击力强，主题突出。',
  };

  // ---- 课件风格 → 视觉方向（只给方向，不给完整描述） ----
  const styleDirections = {
    // 学术严谨类
    '白板风格': '白板质感，清晰明亮',
    '黑板风格': '黑板质感，粉笔手绘',
    '学术蓝调': '学术蓝调，专业严谨',
    '期刊杂志': '期刊杂志，学术出版',
    '极简线条': '极简线条，功能至上',
    // 视觉记忆类
    '思维导图': '思维导图，放射布局',
    '时间轴': '时间轴，线性叙事',    '信息图表': '信息图表，数据可视化',
    '对比表格': '对比表格，左右对照',
    '树状层级': '树状层级，分类体系',
    // 创意表达类
    '手绘涂鸦': '手绘涂鸦，轻松活泼',
    '火柴人': '火柴人，极简人物',
    '国风水墨': '国风水墨，传统美学',
    '赛博科技': '赛博科技，未来感',
    '剪纸拼贴': '剪纸拼贴，民俗艺术',
    // 年龄适配类
    '幼儿绘本': '幼儿绘本，圆润可爱',
    '校园笔记': '校园笔记，青春活泼',
    '商务汇报': '商务汇报，专业大气',
    '手写笔记': '手写笔记，温暖质感',
    // 特殊场景类
    '夜间模式': '夜间模式，深色护眼',
  };

  // ---- 组装 prompt ----
  const typeDesc = typeDirections[cardType] || typeDirections['概念总览'];
  const styleDesc = styleDirections[cardStyle] || styleDirections['白板风格'];

  let prompt = `请为教学主题"${topic}"生成一张课件图片。\n\n`;
  prompt += `【内容方向】${typeDesc.replace(/{topic}/g, topic)}\n\n`;
  prompt += `【视觉风格】${styleDesc}\n\n`;
  prompt += `【通用要求】\n`;
  prompt += `- 所有文字必须为中文（简体中文）\n`;
  prompt += `- 信息精炼，使用简短关键词和短语，避免冗长句子\n`;
  prompt += `- 文字大小适合课堂投影（标题：大，正文：中大）\n`;
  prompt += `- 层次清晰，便于教师逐步讲解\n`;
  prompt += `- 学术准确，专业美观\n`;
  prompt += `- 图片需填满整个画面，充分利用空间\n`;

  if (bookName && bookName.trim()) {
    prompt += `\n【教材参考】基于《${bookName.trim()}》的内容，确保与标准课程一致。`;
  }

  if (notes && notes.trim()) {
    prompt += `\n\n【补充说明】${notes.trim()}`;
  }

  return prompt;
}

/**
 * 获取尺寸对应的宽高（用于 UI 显示）
 */
export function getCardDimensions(cardSize) {
  const map = {
    '3:2': { width: 1536, height: 1024, label: '3:2 (1536×1024)' },
    '9:16': { width: 720, height: 1280, label: '9:16 (720×1280)' },
  };
  return map[cardSize] || map['3:2'];
}
