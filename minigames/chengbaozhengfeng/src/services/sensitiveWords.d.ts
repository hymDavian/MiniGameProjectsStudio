/** 词表运行时类型；sensitiveWords.js 为编码载荷，禁止用 AI Read 打开该文件。 */
export function checkSensitiveWord(text: string): {
  valid: boolean
  /** 命中词，仅供服务端/内部日志；禁止展示给玩家 */
  word: string | null
}
