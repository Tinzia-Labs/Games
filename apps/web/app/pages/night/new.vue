<script setup lang="ts">
useDootSeo({ title: 'Start Game Night · Games by Tinzia-Labs' })
const name = ref('')
const busy = ref(false)
const error = ref('')

async function create() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await $fetch<{ code: string; token: string }>('/api/game-night', { method: 'POST', body: { name: name.value } })
    localStorage.setItem(`tinzia-night:${result.code}`, result.token)
    localStorage.setItem('tinzia-active-night', result.code)
    await navigateTo(`/night/${result.code}`)
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'Could not create Game Night.'
  } finally { busy.value = false }
}
</script>

<template>
  <main class="create-night">
    <NuxtLink to="/" class="back">← Home</NuxtLink>
    <form class="create-card" @submit.prevent="create">
      <span class="eyebrow">START TOGETHER</span><h1>Start Game Night</h1>
      <p>You’ll join as the Party Leader and play alongside everyone else.</p>
      <label for="leader-name">Your name</label><input id="leader-name" v-model="name" maxlength="32" autocomplete="name" autofocus placeholder="What should we call you?" />
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <button :disabled="busy || !name.trim()">{{ busy ? 'Creating room…' : 'Create Game Night' }} <span>→</span></button>
    </form>
  </main>
</template>

<style scoped>
.create-night{--teal:#20d6cd;min-height:calc(100vh - 1px);padding:28px 5vw;background:radial-gradient(ellipse at 15% 10%,#13636035,transparent 40%),#101518;color:#f2f3ef}.back{color:#afbcbe;text-decoration:none;font-size:14px}.create-card{width:min(100%,490px);margin:11vh auto 0;padding:35px;border:1px solid #36494d;border-radius:20px;background:#182226;box-shadow:0 24px 70px #0004}.eyebrow{color:var(--teal);font:700 10px var(--font-mono,monospace);letter-spacing:.18em}.create-card h1{margin:10px 0 7px;font:800 36px var(--font-display,system-ui);letter-spacing:-.05em}.create-card p{margin:0 0 25px;color:#a9b6b8;line-height:1.5}.create-card label{display:block;margin-bottom:7px;font-weight:700;font-size:13px}.create-card input{width:100%;height:52px;padding:0 14px;border:1px solid #43575a;border-radius:9px;background:#101719;color:#f2f3ef;font-size:16px;outline:none}.create-card input:focus{border-color:var(--teal);box-shadow:0 0 0 3px #20d6cd25}.create-card button{display:flex;justify-content:space-between;width:100%;margin-top:13px;padding:16px;border:0;border-radius:9px;background:var(--teal);color:#122021;font-weight:800;font-size:14px;cursor:pointer}.create-card button:disabled{opacity:.5;cursor:wait}.create-card .error{margin:12px 0 0;color:#ff8a7c;font-size:13px}
</style>
