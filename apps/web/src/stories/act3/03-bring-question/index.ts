import { act3Copy } from '@unwrapped/content/copy/act3'
import { availableFor, type StoryDefinition, type ViewModel } from '@unwrapped/model'

import { store } from '@/data/store'
import { preloadStoryText, storyFrame } from '@/stories/common'

import { questionScene } from '../common/scene'
import { safeText } from '@/stories/common/untrusted-text'
import { BringQuestion } from './bring-question'
import { placeLines, questionAnnounce, STARTERS } from './model'
import { QUESTION_MAX } from './submit'

/** The theme line, the user's question when written, date and venue. */
function shareFrame(vm: ViewModel) {
  const raw = store.getState().selections.question
  const question = raw ? safeText(raw, QUESTION_MAX) : null
  return storyFrame('bring-your-question', 3, questionScene(vm), {
    kicker: null,
    hero: act3Copy.bringQuestion.text,
    support: [...(question ? [question] : []), ...placeLines()],
  })
}

export const bringQuestionStory: StoryDefinition = {
  id: 'bring-your-question',
  act: 3,
  duration: 'interactive',
  available: availableFor('bring-your-question'),
  scene: questionScene,
  prepare: () =>
    preloadStoryText([
      act3Copy.bringQuestion.text,
      act3Copy.questionPlaceholder.text,
      act3Copy.questionSkip.text,
      act3Copy.wallOptIn.text,
      act3Copy.ctaSubmit.text,
      act3Copy.ctaSubmitDeadline.text,
      act3Copy.ctaTicket.text,
      act3Copy.ctaCards.text,
      ...STARTERS,
      ...placeLines(),
    ]),
  Component: BringQuestion,
  shareFrame,
  announce: questionAnnounce,
}
