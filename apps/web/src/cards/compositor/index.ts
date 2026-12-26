// Share-card compositor (B7): universe offscreen + layout -> PNG, plus sharing.
export {
  canvasToPng,
  composeCard,
  currentFontPlan,
  defineLayoutTemplate,
  type LayoutTemplate,
  renderCard,
  type RenderOptions,
} from './compose'
export { fontString, type FontPlan, prefersStaticFaces, prepareFonts } from './fonts'
export type {
  Align,
  AxisSlidersNode,
  BigNumberNode,
  CardLayout,
  DividerNode,
  LayoutNode,
  LogoNode,
  Paint,
  PillNode,
  QrNode,
  SafeAreaGuideNode,
  Scrim,
  StackNode,
  StatRowNode,
  TextNode,
} from './nodes'
export {
  cardKey,
  clearCardCache,
  getCard,
  peekCard,
  type PregenJob,
  pregenerate,
} from './pregenerate'
export {
  type PreparedShare,
  prepareShare,
  releaseShare,
  type ShareEnv,
  type ShareExtras,
  type ShareOutcome,
  type ShareRoute,
  saveNow,
  savesViaSheet,
  shareNow,
} from './share'
export { supportsLetterSpacing, wrapText, type WrapResult } from './text'
