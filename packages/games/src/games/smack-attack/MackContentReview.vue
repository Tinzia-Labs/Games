<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { CONTEXTUAL_DIALOGUE, GAMEPLAY_SITUATIONS } from './contextualDialogue'
import { MACKBACK_BANK, MACK_MADNESS_BANK, QUESTION_BANK, questionCountsByCategory } from './questions'

type ReviewKind = 'classic' | 'mackback' | 'madness' | 'dialogue'
type ReviewStatus = 'pending' | 'approved' | 'rejected'
type ReviewRecord = { kind: ReviewKind; id: string; status: ReviewStatus; disabled: boolean; patch: Record<string, unknown>; updatedAt: number }
type CatalogItem = { key: string; kind: ReviewKind; id: string; category: string; label: string; base: Record<string, unknown>; factStatus: string }

const kind = ref<ReviewKind>('classic')
const statusFilter = ref('all')
const selectedKey = ref('')
const records = ref<Record<string, ReviewRecord>>({})
const loading = ref(false)
const saving = ref(false)
const message = ref('Loading private review records…')
const draft = ref({ category: '', difficulty: 'medium', title: '', intro: '', prompt: '', choices: ['', '', '', ''], correct: 0, explanation: '', item: '', trueLabel: 'TRUE', falseLabel: 'FALSE', answer: false, text: '', provenanceText: '', provenanceNote: '' })
async function apiRequest<T>(body?: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/dev/mack-studio/review', body
    ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' }
    : { cache: 'no-store' })
  if (!response.ok) throw new Error(response.status + ' ' + response.statusText)
  return await response.json() as T
}

const catalog = computed<CatalogItem[]>(() => {
  const questions = [
    ...QUESTION_BANK.map((q) => ({ kind: 'classic' as const, q })),
    ...MACKBACK_BANK.map((q) => ({ kind: 'mackback' as const, q })),
  ].map(({ kind: itemKind, q }) => ({ key: itemKind + ':' + q.id, kind: itemKind, id: q.id, category: q.category, label: q.prompt, base: q as unknown as Record<string, unknown>, factStatus: q.verificationStatus ?? 'unverified' }))
  const madness = MACK_MADNESS_BANK.map((q) => ({ key: 'madness:' + q.id, kind: 'madness' as const, id: q.id, category: q.category, label: q.item, base: q as unknown as Record<string, unknown>, factStatus: q.verificationStatus }))
  const dialogue = GAMEPLAY_SITUATIONS.flatMap((situation) => CONTEXTUAL_DIALOGUE[situation].map((line) => ({ key: 'dialogue:' + line.id, kind: 'dialogue' as const, id: line.id, category: situation, label: line.text, base: line as unknown as Record<string, unknown>, factStatus: 'original script' })))
  return [...questions, ...madness, ...dialogue]
})
const filteredItems = computed(() => catalog.value.filter((item) => {
  if (item.kind !== kind.value) return false
  const record = records.value[item.key]
  return statusFilter.value === 'all' || (statusFilter.value === 'disabled' ? !!record?.disabled : (record?.status ?? 'pending') === statusFilter.value)
}))
const selected = computed(() => catalog.value.find((item) => item.key === selectedKey.value && item.kind === kind.value) ?? filteredItems.value[0])
const selectedRecord = computed(() => selected.value ? records.value[selected.value.key] : undefined)
const effective = computed(() => ({ ...(selected.value?.base ?? {}), ...(selectedRecord.value?.patch ?? {}) }))
const activeText = computed(() => String(draft.value.text || effective.value.text || ''))
const reviewInventoryRows = computed(() => {
  const grouped = new Map<string, { verified: number; unverified: number; total: number; target: number }>()
  for (const item of catalog.value.filter((entry) => entry.kind !== 'dialogue')) {
    const group = item.kind === 'classic' ? 'Classic · ' + item.category : item.kind === 'mackback' ? 'MackBack · ' + item.category : 'Mack Madness · ' + item.category
    const row = grouped.get(group) ?? { verified: 0, unverified: 0, total: 0, target: questionCountsByCategory[group]?.target ?? 0 }
    const factStatus = records.value[item.key]?.patch.verificationStatus ?? item.factStatus
    if (factStatus === 'verified') row.verified++
    else row.unverified++
    row.total++
    grouped.set(group, row)
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))
})
const reviewInventoryTotals = computed(() => reviewInventoryRows.value.reduce((total, [, row]) => ({ verified: total.verified + row.verified, unverified: total.unverified + row.unverified, total: total.total + row.total, target: total.target + row.target }), { verified: 0, unverified: 0, total: 0, target: 0 }))

async function reload() {
  loading.value = true
  try {
    const result = await apiRequest<{ records?: Record<string, ReviewRecord> }>()
    records.value = result.records ?? {}
    message.value = 'Review records loaded from private Games storage.'
  } catch (error) {
    message.value = 'Could not load review records: ' + (error instanceof Error ? error.message : String(error))
  } finally { loading.value = false }
}

function setDraft(item?: CatalogItem) {
  if (!item) { selectedKey.value = ''; return }
  selectedKey.value = item.key
  const content = { ...item.base, ...(records.value[item.key]?.patch ?? {}) }
  const sources = Array.isArray(content.provenance) ? content.provenance as Array<{ url?: string; note?: string }> : []
  draft.value = {
    category: String(content.category ?? item.category), difficulty: String(content.difficulty ?? 'medium'), title: String(content.title ?? ''), intro: String(content.intro ?? ''),
    prompt: String(content.prompt ?? ''), choices: Array.isArray(content.choices) ? content.choices.map(String).slice(0, 4).concat(['', '', '', '']).slice(0, 4) : ['', '', '', ''],
    correct: Number(content.correct ?? 0), explanation: String(content.explanation ?? ''), item: String(content.item ?? ''), trueLabel: String(content.trueLabel ?? 'TRUE'), falseLabel: String(content.falseLabel ?? 'FALSE'),
    answer: Number(content.answer) === 1 || content.answer === true, text: String(content.text ?? ''), provenanceText: sources.map((source) => source.url ?? '').join('\n'), provenanceNote: sources.map((source) => source.note ?? '').filter(Boolean).join(' '),
  }
}

function effectivePatch() {
  const sources = draft.value.provenanceText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean).map((url) => ({ url, note: draft.value.provenanceNote.trim() }))
  if (kind.value === 'dialogue') return { text: draft.value.text }
  if (kind.value === 'madness') return { category: draft.value.category, item: draft.value.item, trueLabel: draft.value.trueLabel, falseLabel: draft.value.falseLabel, answer: draft.value.answer, provenance: sources }
  return { category: draft.value.category, difficulty: draft.value.difficulty, title: draft.value.title, intro: draft.value.intro, prompt: draft.value.prompt, choices: draft.value.choices, correct: draft.value.correct, explanation: draft.value.explanation, provenance: sources }
}

async function act(action: 'save' | 'approve' | 'reject' | 'verify' | 'disable' | 'enable' | 'reset') {
  if (!selected.value) return
  saving.value = true
  try {
    let result: { record: ReviewRecord }
    if (action === 'verify' || action === 'approve') {
      await apiRequest({ kind: kind.value, id: selected.value.id, action: 'save', patch: effectivePatch() })
      result = await apiRequest<{ record: ReviewRecord }>({ kind: kind.value, id: selected.value.id, action })
    } else {
      result = await apiRequest<{ record: ReviewRecord }>({ kind: kind.value, id: selected.value.id, action, ...(action === 'save' ? { patch: effectivePatch() } : {}) })
    }
    if (action === 'reset') delete records.value[selected.value.key]
    else records.value = { ...records.value, [selected.value.key]: result.record }
    setDraft(selected.value)
    message.value = action === 'verify' ? 'Source-backed factual status set to verified.' : 'Saved: ' + action + '.'
  } catch (error) {
    message.value = 'Could not save review: ' + (error instanceof Error ? error.message : String(error))
  } finally { saving.value = false }
}

watch([kind, statusFilter], () => setDraft(filteredItems.value[0]))
watch(() => selected.value?.key, () => setDraft(selected.value))
onMounted(async () => { await reload(); setDraft(filteredItems.value[0]) })
</script>

<template>
  <section class="content-review" aria-labelledby="content-review-title">
    <header class="review-heading"><div><p class="review-kicker">PRIVATE EDITORIAL WORKBENCH</p><h2 id="content-review-title">Trivia and dialogue review</h2><p>Edits stay in private app storage. Factual verification and editorial approval are separate.</p></div><button :disabled="loading" @click="reload">Refresh</button></header>
    <div class="review-inventory"><strong>Fact-check progress · {{ reviewInventoryTotals.verified }} verified · {{ reviewInventoryTotals.unverified }} unverified · {{ reviewInventoryTotals.total }} / {{ reviewInventoryTotals.target }} target</strong><div class="review-inventory-table"><div v-for="[category, count] in reviewInventoryRows" :key="category"><span>{{ category }}</span><b>{{ count.verified }} verified</b><b>{{ count.unverified }} unverified</b><b>{{ count.total }} / {{ count.target }}</b></div></div></div>
    <div class="review-layout">
      <aside class="review-list">
        <label>Content type<select v-model="kind"><option value="classic">Classic questions</option><option value="mackback">MackBack questions</option><option value="madness">Mack Madness</option><option value="dialogue">Contextual dialogue</option></select></label>
        <label>Review filter<select v-model="statusFilter"><option value="all">All items</option><option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="disabled">Disabled</option></select></label>
        <div class="review-count">{{ filteredItems.length }} items · {{ selectedRecord?.status ?? 'pending' }}</div>
        <div class="review-options" role="listbox" aria-label="Content items">
          <button v-for="item in filteredItems" :key="item.key" role="option" :aria-selected="selected?.key === item.key" @click="setDraft(item)"><span>{{ item.category }}</span><strong>{{ item.label }}</strong><small>{{ item.id }} · {{ records[item.key]?.disabled ? 'disabled' : records[item.key]?.status ?? 'pending' }} · {{ records[item.key]?.patch.verificationStatus ?? item.factStatus }}</small></button>
        </div>
      </aside>
      <div v-if="selected" class="review-editor">
        <div class="review-status-row"><span class="status-chip" :class="selectedRecord?.status ?? 'pending'">{{ selectedRecord?.status ?? 'pending' }}</span><span class="status-chip" :class="{ disabled: selectedRecord?.disabled }">{{ selectedRecord?.disabled ? 'disabled' : 'enabled' }}</span><span class="review-fact">Fact state: {{ String(effective.verificationStatus ?? selected.factStatus) }}</span><code>{{ selected.id }}</code></div>
        <fieldset v-if="kind === 'dialogue'"><legend>Script line · {{ selected.category }}</legend><label>Dialogue<textarea v-model="draft.text" rows="5" maxlength="500" /></label><small>Stable audio asset: {{ String(effective.assetId ?? '') }}</small></fieldset>
        <fieldset v-else-if="kind === 'madness'"><legend>Mack Madness challenge</legend><label>Category<input v-model="draft.category" maxlength="80" /></label><label>Prompt<input v-model="draft.item" maxlength="240" /></label><label>True answer label<input v-model="draft.trueLabel" maxlength="100" /></label><label>False answer label<input v-model="draft.falseLabel" maxlength="100" /></label><label>Correct answer<select v-model="draft.answer"><option :value="true">True</option><option :value="false">False</option></select></label></fieldset>
        <fieldset v-else><legend>Question copy and answer key</legend><label>Category<input v-model="draft.category" maxlength="80" /></label><label>Difficulty<select v-model="draft.difficulty"><option>easy</option><option>medium</option><option>hard</option></select></label><label>Display title<input v-model="draft.title" maxlength="300" /></label><label>Mack’s introduction<input v-model="draft.intro" maxlength="300" /></label><label>Question<textarea v-model="draft.prompt" rows="3" maxlength="500" /></label><div class="choice-edit"><label v-for="(_, index) in draft.choices" :key="index">Answer {{ String.fromCharCode(65 + index) }}<input v-model="draft.choices[index]" maxlength="180" /></label></div><label>Correct answer<select v-model.number="draft.correct"><option v-for="(_, index) in draft.choices" :key="index" :value="index">{{ String.fromCharCode(65 + index) }}</option></select></label><label>Answer explanation<textarea v-model="draft.explanation" rows="3" maxlength="1400" /></label></fieldset>
        <label v-if="kind !== 'dialogue'">Source URLs (one per line)<textarea v-model="draft.provenanceText" rows="3" placeholder="https://…" /></label>
        <label v-if="kind !== 'dialogue'">Source note<input v-model="draft.provenanceNote" maxlength="500" placeholder="What this source verifies" /></label>
        <div class="review-preview"><p class="review-kicker">LIVE PREVIEW</p><h3 v-if="kind === 'madness'">{{ draft.item }}</h3><h3 v-else-if="kind !== 'dialogue'">{{ draft.title || draft.prompt }}</h3><p v-if="kind !== 'dialogue' && kind !== 'madness'">{{ draft.prompt }}</p><p v-if="kind === 'madness'">{{ draft.trueLabel }} / {{ draft.falseLabel }} · answer {{ draft.answer ? draft.trueLabel : draft.falseLabel }}</p><div v-if="kind !== 'dialogue' && kind !== 'madness'" class="review-preview-choices"><span v-for="(choice, index) in draft.choices" :key="index" :class="{ correct: index === draft.correct }">{{ String.fromCharCode(65 + index) }} · {{ choice }}</span></div><blockquote v-if="kind === 'dialogue'">“{{ activeText }}”</blockquote><small v-if="kind !== 'dialogue'">{{ draft.explanation }}</small></div>
        <div class="review-actions"><button :disabled="saving" @click="act('save')">Save edits as pending</button><button :disabled="saving || !draft.provenanceText.trim() || kind === 'dialogue'" @click="act('verify')">Save and mark facts verified</button><button :disabled="saving" class="approve" @click="act('approve')">Save and approve</button><button :disabled="saving" class="reject" @click="act('reject')">Reject</button><button :disabled="saving" @click="act(selectedRecord?.disabled ? 'enable' : 'disable')">{{ selectedRecord?.disabled ? 'Enable' : 'Disable' }}</button><button :disabled="saving" @click="act('reset')">Reset to source</button></div>
        <p class="review-message" role="status">{{ message }}</p>
      </div>
      <p v-else class="review-empty">No items in this filter.</p>
    </div>
  </section>
</template>

<style scoped>
.content-review{padding:18px;border:1px solid #ffffff20;border-radius:14px;background:linear-gradient(145deg,#1b252b,#111719);color:#f5f7f8}.review-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.review-heading h2{margin:0;color:#ffbd49}.review-heading p{max-width:70ch;color:#aab8ba;font-size:13px}.review-kicker{margin:0 0 4px;color:#20d6cd!important;font-size:10px!important;font-weight:900;letter-spacing:.15em}.review-layout{display:grid;grid-template-columns:minmax(220px,.8fr) minmax(0,1.5fr);gap:16px}.review-list,.review-editor{display:grid;align-content:start;gap:10px}.content-review label{display:grid;gap:5px;color:#aab8ba;font-size:12px}.content-review input,.content-review select,.content-review textarea{width:100%;box-sizing:border-box;padding:9px;border:1px solid #ffffff25;border-radius:7px;background:#0d1316;color:#fff;font:inherit}.content-review button{padding:8px 11px;border:1px solid #ffffff2a;border-radius:7px;background:#202b30;color:#f5f7f8;cursor:pointer}.content-review button:disabled{opacity:.5;cursor:wait}.review-count,.review-fact{color:#aab8ba;font-size:11px}.review-options{display:grid;gap:5px;max-height:480px;overflow:auto}.review-options button{display:grid;gap:3px;text-align:left}.review-options button[aria-selected=true]{border-color:#20d6cd;background:#102326}.review-options span,.review-options small{color:#9caeb1;font-size:10px}.review-options strong{font-size:12px}.review-status-row{display:flex;align-items:center;flex-wrap:wrap;gap:7px}.review-status-row code{margin-left:auto;color:#ffbd49;font-size:11px}.status-chip{padding:4px 7px;border:1px solid #ffffff2a;border-radius:99px;color:#bdc8ca;font-size:10px;text-transform:uppercase}.status-chip.approved{border-color:#20d6cd;color:#20d6cd}.status-chip.rejected,.status-chip.disabled{border-color:#e77a76;color:#ff9b95}.review-editor fieldset{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:0;padding:12px;border:1px solid #ffffff20;border-radius:9px}.review-editor legend{padding:0 6px;color:#ffbd49;font-size:12px;font-weight:800}.review-editor fieldset label:has(textarea){grid-column:1/-1}.choice-edit{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.review-preview{padding:12px;border-radius:9px;background:#0c1215}.review-preview h3{margin:3px 0 8px;color:#fff}.review-preview p,.review-preview small{color:#aab8ba}.review-preview blockquote{margin:6px 0;padding-left:12px;border-left:3px solid #ffbd49;color:#fff;font-size:18px}.review-preview-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.review-preview-choices span{padding:7px;border:1px solid #ffffff20;border-radius:6px;font-size:12px}.review-preview-choices .correct{border-color:#20d6cd;color:#70e4dc}.review-actions{display:flex;flex-wrap:wrap;gap:7px}.review-actions .approve{border-color:#20d6cd;color:#20d6cd}.review-actions .reject{border-color:#e77a76;color:#ff9b95}.review-message{min-height:18px;color:#aab8ba;font-size:11px}.review-empty{align-self:start;padding:20px;color:#aab8ba}@media(max-width:800px){.review-layout{grid-template-columns:1fr}.review-options{max-height:260px}.review-status-row code{margin-left:0}}@media(max-width:520px){.review-editor fieldset,.choice-edit,.review-preview-choices{grid-template-columns:1fr}}
.review-inventory{margin:10px 0 16px;padding:10px;border-radius:9px;background:#0d1316}.review-inventory>strong{color:#20d6cd;font-size:12px}.review-inventory-table{display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:3px 12px;max-height:190px;overflow:auto;margin-top:7px}.review-inventory-table>div{display:grid;grid-template-columns:minmax(110px,1fr) repeat(3,auto);gap:8px;padding:4px 0;border-bottom:1px solid #ffffff14;font-size:10px}.review-inventory-table span{color:#dce5e4}.review-inventory-table b{color:#aab8ba;white-space:nowrap}
</style>
