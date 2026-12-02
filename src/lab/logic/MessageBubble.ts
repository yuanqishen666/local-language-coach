// Generated from src/components/MessageBubble.vue by src/lab/logic/generate.mjs. Do not edit; change the page and regenerate.
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import type { MemoryCandidate, Message, MessageMeta } from '../../types'
import { api } from '../../api'
import { modelErrorKey, translationErrorMessage } from '../../provider-error-copy'
import { browserSpeech, type SpeechFailure } from '../../speech'
import { displayTargetLanguage } from '../../../shared/locales'
import { replyParts, toldInParts } from '../../../shared/reply'
import { useAppStore } from '../../stores/app'
import { spokenRate, type LevelAfterHelp } from '../../level'
import { sentencesOf, showText, textHeld } from '../../listening'

export function useMessageBubble(props: { message: Message; feedback?: MessageMeta; partnerInitial: string; targetLanguageCode: string }, emit: (event: any, ...args: any[]) => void) {
const route = useRoute()
const { t, locale } = useI18n()
const showTranslation = ref(false)
const translating = ref(false)
const translationError = ref('')

// "Didn't get it": the ways to have a partner's line made easier to follow.
const SLOWER = 0.75
const store = useAppStore()
const helpOpen = ref(false)
const simplifying = ref(false)
const hinting = ref(false)
const helpError = ref('')
const showOriginal = ref(false)
const showHint = ref(false)
const beatShowTranslation = ref<Record<number, boolean>>({})
const beatTranslating = ref<Record<number, boolean>>({})
const beatTranslationErrors = ref<Record<number, string>>({})
const beatHelpOpen = ref<Record<number, boolean>>({})
const beatSimplifying = ref<Record<number, boolean>>({})
const beatHinting = ref<Record<number, boolean>>({})
const beatHelpErrors = ref<Record<number, string>>({})
const beatShowOriginal = ref<Record<number, boolean>>({})
const beatShowHint = ref<Record<number, boolean>>({})
const isPartnerLine = computed(() => props.message.role === 'assistant')
// A reply that quotes what was looked up on the web keeps its wording: the sources point at it.
// A reply told in several parts would come back as one line, without who says what.
const canSimplify = computed(() => isPartnerLine.value && !props.message.meta.grounding && !toldInParts(props.message.meta.beats))
const lineHint = computed(() => props.message.meta.lineHints?.[String(locale.value)] || '')
const slowId = computed(() => `message-${props.message.id}-slow`)
const slowPlaying = computed(() => browserSpeech.activeId.value === slowId.value)
const canHear = computed(() => {
  // Re-evaluate after browsers asynchronously publish their installed voices.
  browserSpeech.voicesVersion.value
  return browserSpeech.supported.value && browserSpeech.hasTrustedVoice(props.targetLanguageCode)
})
const conversationPath = computed(() => `/conversations/${encodeURIComponent(String(route.params.id))}`)
const messagePath = computed(() => `${conversationPath.value}/messages/${encodeURIComponent(props.message.id)}`)

/** Needing help with a line says how hard it was; the conversation may ease off on it. */
function signal(kind: 'lookup' | 'translate' | 'slower' | 'reveal') {
  if (!isPartnerLine.value) return
  api.post<LevelAfterHelp>(`${conversationPath.value}/signals`, { messageId: props.message.id, kind })
    .then((level) => emit('level', level))
    .catch(() => undefined)
}

function helpFailure(error: unknown, fallback: string) {
  const key = modelErrorKey(error)
  return t(key || fallback)
}

async function saySimpler() {
  if (simplifying.value || !canSimplify.value) return
  simplifying.value = true
  helpError.value = ''
  try {
    const data = await api.post<{ content: string; originalReply: string; simplerCount: number; lowered: boolean; level: LevelAfterHelp }>(`${messagePath.value}/simpler`, {})
    const meta = props.message.meta
    props.message.content = data.content
    meta.originalReply = data.originalReply
    meta.simplerCount = data.simplerCount
    // What was said about the earlier wording no longer fits the line.
    delete meta.roleReplyTranslation
    delete meta.roleReplyTranslations
    delete meta.lineHints
    showTranslation.value = false
    showHint.value = false
    emit('level', { ...data.level, lowered: data.lowered })
  } catch (error) {
    helpError.value = helpFailure(error, 'help.simplerFailed')
  } finally { simplifying.value = false }
}

async function giveHint() {
  if (lineHint.value) { showHint.value = !showHint.value; return }
  if (hinting.value) return
  hinting.value = true
  helpError.value = ''
  try {
    const data = await api.post<{ hint: string; interfaceLocale: string; lowered?: boolean; level?: LevelAfterHelp }>(`${messagePath.value}/hint`, { interfaceLocale: String(locale.value) })
    props.message.meta.lineHints ||= {}
    props.message.meta.lineHints[data.interfaceLocale] = data.hint
    showHint.value = data.interfaceLocale === String(locale.value)
    if (data.level) emit('level', { ...data.level, lowered: data.lowered })
  } catch (error) {
    helpError.value = helpFailure(error, 'common.operationFailed')
  } finally { hinting.value = false }
}

function speechFailure(failure: SpeechFailure) {
  if (failure === 'unsupported') return t('speech.unsupported')
  if (failure === 'voice-unavailable') return t('speech.voiceUnavailable', { language: displayTargetLanguage(props.targetLanguageCode, locale.value) })
  return t('speech.failed')
}

/** Reads the line aloud again, slower than it is usually read. Pressed while it plays, it stops. */
function saySlower() {
  const outcome = browserSpeech.speak({
    id: slowId.value,
    text: props.message.content,
    languageCode: props.targetLanguageCode,
    rate: spokenRate(store.settings?.learning.speechRate, SLOWER),
    onError: (failure) => store.notify(speechFailure(failure)),
  })
  if (outcome === 'started') signal('slower')
}

// A reply can be told in several parts: narration, and lines each said by someone named. Any other message is one line.
const beats = computed(() => replyParts(props.message.content, isPartnerLine.value ? props.message.meta.beats : undefined))
// Narration is read, never heard, so it stays in view while the lines are held back.
const narration = computed(() => beats.value.map((beat, index) => ({ ...beat, index })).filter((beat) => beat.type === 'narration'))

function beatHelp(index: number) {
  return props.message.meta.beatHelp?.[String(index)]
}

function ensureBeatHelp(index: number) {
  props.message.meta.beatHelp ||= {}
  return props.message.meta.beatHelp[String(index)] ||= {}
}

function beatTranslation(index: number) {
  return beatHelp(index)?.translations?.[String(locale.value)] || ''
}

function beatHint(index: number) {
  return beatHelp(index)?.hints?.[String(locale.value)] || ''
}

function beatOriginal(index: number) {
  return beatHelp(index)?.originalReply || ''
}

function beatTranslationError(index: number) {
  return beatTranslationErrors.value[index] || ''
}

function beatHelpError(index: number) {
  return beatHelpErrors.value[index] || ''
}

function beatSlowId(index: number) {
  return `message-${props.message.id}-beat-${index}-slow`
}

function beatSlowPlaying(index: number) {
  return browserSpeech.activeId.value === beatSlowId(index)
}

async function toggleBeatTranslation(index: number) {
  if (beatTranslation(index)) {
    beatShowTranslation.value[index] = !beatShowTranslation.value[index]
    return
  }
  if (beatTranslating.value[index]) return
  beatTranslating.value[index] = true
  beatTranslationErrors.value[index] = ''
  try {
    const requestedLocale = String(locale.value)
    const data = await api.post<{ translation: string; interfaceLocale: string }>(`${messagePath.value}/translation`, { interfaceLocale: requestedLocale, beatIndex: index })
    const state = ensureBeatHelp(index)
    state.translations ||= {}
    state.translations[data.interfaceLocale] = data.translation
    beatShowTranslation.value[index] = data.interfaceLocale === String(locale.value)
    signal('translate')
  } catch (error) {
    beatTranslationErrors.value[index] = translationErrorMessage(error, String(locale.value))
  } finally { beatTranslating.value[index] = false }
}

async function giveBeatHint(index: number) {
  if (beatHint(index)) {
    beatShowHint.value[index] = !beatShowHint.value[index]
    return
  }
  if (beatHinting.value[index]) return
  beatHinting.value[index] = true
  beatHelpErrors.value[index] = ''
  try {
    const data = await api.post<{ hint: string; interfaceLocale: string; lowered?: boolean; level?: LevelAfterHelp }>(`${messagePath.value}/hint`, { interfaceLocale: String(locale.value), beatIndex: index })
    const state = ensureBeatHelp(index)
    state.hints ||= {}
    state.hints[data.interfaceLocale] = data.hint
    beatShowHint.value[index] = data.interfaceLocale === String(locale.value)
    if (data.level) emit('level', { ...data.level, lowered: data.lowered })
  } catch (error) {
    beatHelpErrors.value[index] = helpFailure(error, 'common.operationFailed')
  } finally { beatHinting.value[index] = false }
}

async function sayBeatSimpler(index: number) {
  const selected = props.message.meta.beats?.[index]
  if (beatSimplifying.value[index] || selected?.type !== 'narration') return
  beatSimplifying.value[index] = true
  beatHelpErrors.value[index] = ''
  try {
    const data = await api.post<{ content: string; originalReply: string; simplerCount: number; lowered: boolean; level: LevelAfterHelp }>(`${messagePath.value}/simpler`, { beatIndex: index })
    selected.text = data.content
    const state = ensureBeatHelp(index)
    state.originalReply = data.originalReply
    state.simplerCount = data.simplerCount
    delete state.translations
    delete state.hints
    beatShowTranslation.value[index] = false
    beatShowHint.value[index] = false
    beatShowOriginal.value[index] = false
    emit('level', { ...data.level, lowered: data.lowered })
  } catch (error) {
    beatHelpErrors.value[index] = helpFailure(error, 'help.simplerFailed')
  } finally { beatSimplifying.value[index] = false }
}

function sayBeatSlower(index: number) {
  const selected = props.message.meta.beats?.[index]
  if (selected?.type !== 'narration') return
  const outcome = browserSpeech.speak({
    id: beatSlowId(index),
    text: selected.text,
    languageCode: props.targetLanguageCode,
    rate: spokenRate(store.settings?.learning.speechRate, SLOWER),
    onError: (failure) => store.notify(speechFailure(failure)),
  })
  if (outcome === 'started') signal('slower')
}

// Heard before seen: the text of this line stays out of view until it is asked for.
const textHidden = computed(() => isPartnerLine.value && textHeld(props.message.id))
const sentences = computed(() => sentencesOf(props.message.content, props.targetLanguageCode))
const wholeId = computed(() => `message-${props.message.id}`)
const partPrefix = computed(() => `${wholeId.value}-part-`)
const wholePlaying = computed(() => browserSpeech.activeId.value === wholeId.value)
const partPlaying = computed(() => {
  const active = browserSpeech.activeId.value
  return active?.startsWith(partPrefix.value) ? Number(active.slice(partPrefix.value.length)) : -1
})

/** Reads the line again, or one sentence of it. Pressed while that plays, it stops. */
function hearAgain(part = -1) {
  const text = part < 0 ? props.message.content : sentences.value[part]
  if (!text) return
  browserSpeech.speak({
    id: part < 0 ? wholeId.value : `${partPrefix.value}${part}`,
    text,
    languageCode: props.targetLanguageCode,
    rate: spokenRate(store.settings?.learning.speechRate),
    onError: (failure) => store.notify(speechFailure(failure)),
  })
}

/** Asking for the text says the line was not followed by ear alone. */
function revealText() {
  if (!textHidden.value) return
  showText(props.message.id)
  signal('reveal')
}

function pickWord(term: string, context = props.message.content) {
  emit('lookup', term, context)
  signal('lookup')
}
const groundingLinks = computed(() => (props.message.role === 'assistant' ? props.message.meta.grounding?.citations || [] : [])
  .filter((item) => {
    try { return ['http:', 'https:'].includes(new URL(item.url).protocol) }
    catch { return false }
  })
  .filter((item, index, values) => values.findIndex((candidate) => candidate.url === item.url) === index)
  .slice(0, 5)
  .map((item) => {
    const host = new URL(item.url).hostname.replace(/^www\./u, '')
    const title = item.title.trim() || host
    return { ...item, label: title.length > 42 ? `${title.slice(0, 39)}…` : title, host }
  }))
const coachingVisible = computed(() => {
  if (props.message.role !== 'user' || !props.feedback) return false
  const savedLocale = props.feedback.interfaceLocale
  if (savedLocale) return savedLocale === String(locale.value)
  return false
})
const memoryCandidates = computed(() => {
  if (props.message.role !== 'user' || !props.feedback) return []
  const savedLocale = props.feedback.interfaceLocale
  if (savedLocale && savedLocale !== String(locale.value)) return []
  return props.feedback.memoryCandidates || []
})
// The memories a reply was written with are shown on the reply itself.
const usedMemories = computed(() => (props.message.role === 'assistant' ? props.message.meta.usedMemories || [] : []))
// Candidates stored before the layers existed still carry the earlier names.
function memoryLayer(category: string) {
  return category === 'learning' ? 'learning' : category === 'plan' || category === 'scene' ? 'plan' : 'about'
}
/** Where a statement would be kept, and until when if it has an end. */
function memoryDestination(memory: MemoryCandidate) {
  const layer = t(`memory.category.${memoryLayer(memory.category)}`)
  if (!memory.validTo) return layer
  const date = new Intl.DateTimeFormat(String(locale.value), { dateStyle: 'medium' }).format(new Date(memory.validTo))
  return `${layer} · ${t('memory.until', { date })}`
}
async function toggleTranslation() {
  const existing = props.message.meta.roleReplyTranslations?.[String(locale.value)]
  if (existing) { showTranslation.value = !showTranslation.value; return }
  if (translating.value) return
  translating.value = true
  translationError.value = ''
  try {
    const requestedLocale = String(locale.value)
    const data = await api.post<{ translation: string; interfaceLocale: string }>(`/conversations/${route.params.id}/messages/${props.message.id}/translation`, { interfaceLocale: requestedLocale })
    props.message.meta.roleReplyTranslations ||= {}
    props.message.meta.roleReplyTranslations[data.interfaceLocale] = data.translation
    showTranslation.value = data.interfaceLocale === String(locale.value)
    signal('translate')
  } catch (error) {
    translationError.value = translationErrorMessage(error, String(locale.value))
  } finally { translating.value = false }
}

function lookupText(context: string, enabled = true, languageCode?: string) {
  return { context, enabled, languageCode, onLookup: (term: string, sentence: string) => { emit('lookup', term, sentence); signal('lookup') } }
}

  return { route, t, locale, showTranslation, translating, translationError, SLOWER, store, helpOpen, simplifying, hinting, helpError, showOriginal, showHint, beatShowTranslation, beatTranslating, beatTranslationErrors, beatHelpOpen, beatSimplifying, beatHinting, beatHelpErrors, beatShowOriginal, beatShowHint, isPartnerLine, canSimplify, lineHint, slowId, slowPlaying, canHear, conversationPath, messagePath, signal, helpFailure, saySimpler, giveHint, speechFailure, saySlower, beats, narration, beatHelp, ensureBeatHelp, beatTranslation, beatHint, beatOriginal, beatTranslationError, beatHelpError, beatSlowId, beatSlowPlaying, toggleBeatTranslation, giveBeatHint, sayBeatSimpler, sayBeatSlower, textHidden, sentences, wholeId, partPrefix, wholePlaying, partPlaying, hearAgain, revealText, pickWord, groundingLinks, coachingVisible, memoryCandidates, usedMemories, memoryLayer, memoryDestination, toggleTranslation, lookupText }
}
