// Deterministic message classifiers for the agent module. Inputs are the user's own prompts in
// memory; only the resulting counts enter the payload. Thresholds that turn these into persona
// letters live in packages/content/data/mbti.json (A4a) and B3, not here.
//
// Shared by the collector (coding-agent transcripts) and the web app (chat exports read in the
// browser), so both count the same message the same way.

const segmenter = new Intl.Segmenter('und', { granularity: 'grapheme' })

export function graphemes(text: string): number {
  return [...segmenter.segment(text)].length
}

const QUESTION_MARK = /[?？]/
const QUESTION_WORDS_EN =
  /\b(what|why|how|where|when|which|who|whose|is there|are there|can you|could you|would you|should i|do you|does (it|this|that)|is (it|this|that))\b/i
const QUESTION_WORDS_ZH =
  /(嗎|吗|呢|什麼|甚麼|什么|為什麼|为什么|怎麼|怎么|如何|哪|是否|能不能|可不可以|要不要|有沒有|有没有|是不是|對不對)/

/** A question: ？/? or an English/Chinese question word. */
export function isQuestion(text: string): boolean {
  return QUESTION_MARK.test(text) || QUESTION_WORDS_EN.test(text) || QUESTION_WORDS_ZH.test(text)
}

const WHY = /(為什麼|为什么|為何|怎麼會|怎么会|幹嘛|干嘛|\bwhy\b|\bhow come\b)/i
/** "Why" lexicon (only counted among questions). */
export const isWhy = (text: string): boolean => WHY.test(text)

const CONFIRM =
  /(你確定|你确定|確定嗎|确定吗|真的嗎|真的吗|真的假的|\bare you sure\b|\byou sure\b|\bis that right\b|\breally\?)/i
/** "Are you sure" lexicon. */
export const isConfirm = (text: string): boolean => CONFIRM.test(text)

const OVERRIDE =
  /^\s*(不要|不用|不是|不對|算了|別|别|先不要|換個|换个|改用|還是用|还是用|no\b|nope\b|don'?t\b|stop\b|instead\b|actually,?\s+(let'?s|use|do)\b|let'?s not\b)/i
/** Message opening that rejects the previous proposal (position rule applied by the caller). */
export const isOverride = (text: string): boolean => OVERRIDE.test(text)

const SHORT_LIMIT = 20
const CORRECTION =
  /(不對|不对|不是這樣|不是这样|錯了|错了|改一下|再改|還是不行|还是不行|還是錯|还是错|還是壞|没用|沒用|不行|重來|重来|再試|再试|\bwrong\b|\bnope\b|\bnot (that|this|what)\b|\btry again\b|\bstill (broken|failing|wrong|not)\b|\bdoesn'?t work\b|\bfix it\b|\bagain\b)/i
/** Short correction ("不對", "改一下"): at most 20 graphemes and a correction word. */
export function isShortCorrection(text: string, length = graphemes(text)): boolean {
  return length <= SHORT_LIMIT && CORRECTION.test(text)
}

const FEELING =
  /(謝謝|谢谢|感謝|感谢|謝啦|謝了|拜託|拜托|麻煩|麻烦|哈哈|呵呵|笑死|QQ|嗚|呜|哭|靠北|靠|幹|干你|\bthanks?\b|\bthx\b|\bty\b|\bplease\b|\bpls\b|\bplz\b|\blol\b|\blmao\b|\bhaha|\bwtf\b|\bdamn\b|\bfuck|\bshit\b|[!！]|😭|😂|🙏|🥲|😢|🤣|❤|🥺)/i
/** Thanks / please / haha / crying / ! / swearing. */
export const hasFeeling = (text: string): boolean => FEELING.test(text)

const THANKS =
  /(謝謝|谢谢|感謝|感谢|謝啦|謝了|多謝|辛苦了|\bthanks?\b|\bthx\b|\bty\b|\bappreciate)/i
/** Message thanks the agent. */
export const isThanks = (text: string): boolean => THANKS.test(text)

const SWEAR =
  /(幹(?!嘛|麻|什麼|啥|部)|靠北|靠杯|媽的|他媽|白癡|白痴|智障|垃圾(?!回收|桶)|廢物|\bwtf\b|\bfuck|\bshit\b|\bdamn\b|\bstupid\b|\bidiot)/i
/** Message swears at the agent. */
export const isSwear = (text: string): boolean => SWEAR.test(text)

const CODE = /`|^\s{4}\S|[{};]\s*$/m
const PATH =
  /(^|[\s("'])(~|\.{1,2})?\/[\w.@-]+\/|[A-Za-z]:\\[\w.-]|\b[\w-]+\.(ts|tsx|js|jsx|mjs|py|rs|go|java|kt|swift|c|h|cpp|hpp|cs|rb|php|json|ya?ml|toml|md|sh|css|html|vue|svelte|sql|lua|dart|zig)\b/
const LINE = /\bline \d+|\bL\d+\b|:\d+:\d+|第\s*\d+\s*行/i
const ERROR =
  /\b(error|exception|traceback|panic(ked)?|segfault|stack ?trace|errno|enoent|undefined is not|cannot find|failed to)\b|錯誤|报错|報錯|錯誤訊息/i
const URL_RE = /\bhttps?:\/\//i
/** Message carries code, a path, a line number, an error or a URL. */
export function isDetailed(text: string): boolean {
  return (
    CODE.test(text) || PATH.test(text) || LINE.test(text) || ERROR.test(text) || URL_RE.test(text)
  )
}

const NUMBERED = /^\s*(\d+[.)、]|[(（]\d+[)）])\s*\S/gm
/** First message is a numbered spec: at least two numbered lines. */
export function isNumberedSpec(text: string): boolean {
  return (text.match(NUMBERED)?.length ?? 0) >= 2
}
