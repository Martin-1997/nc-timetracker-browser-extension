<script setup lang="ts">
import { onUnmounted, ref } from 'vue'
import { TimeTrackerClient } from '../../api/client'
import { initLoginFlow, pollLoginFlow } from '../../api/loginFlow'
import type { Credentials } from '../../api/types'
import { normalizeServerUrl, originPattern } from '../../shared/format'
import { clearCredentials, saveCredentials } from '../../shared/storage'
import { useAsync } from '../../shared/useAsync'

const props = defineProps<{ client: TimeTrackerClient | null }>()
const emit = defineEmits<{ changed: [] }>()
const { busy, error, run } = useAsync()

const serverInput = ref('')
const manual = ref(false)
const loginName = ref('')
const appPassword = ref('')
const waiting = ref(false)
const status = ref('')
let abort: AbortController | null = null
let loginTabId: number | undefined

/** Must run synchronously inside the click handler (user gesture) for the permission prompt. */
function requestPermission(server: string): Promise<boolean> {
  return chrome.permissions.request({ origins: [originPattern(server)] })
}

async function verifyAndSave(credentials: Credentials) {
  const client = new TimeTrackerClient(credentials)
  status.value = 'Checking access to the TimeTracker app…'
  await client.getTags()
  await saveCredentials(credentials)
  status.value = ''
  emit('changed')
}

function connect() {
  let server: string
  try {
    server = normalizeServerUrl(serverInput.value)
  } catch (e) {
    error.value = (e as Error).message
    return
  }
  serverInput.value = server
  const permission = requestPermission(server)
  void run(async () => {
    if (!(await permission)) throw new Error(`Access to ${server} is needed to talk to your Nextcloud.`)
    if (manual.value) {
      await verifyAndSave({ server, loginName: loginName.value.trim(), appPassword: appPassword.value.trim() })
      appPassword.value = ''
      return
    }
    const flow = await initLoginFlow(server)
    const tab = await chrome.tabs.create({ url: flow.loginUrl })
    loginTabId = tab.id
    waiting.value = true
    status.value = 'Log in and grant access in the opened tab…'
    abort = new AbortController()
    try {
      const credentials = await pollLoginFlow(flow, { signal: abort.signal })
      // the server may report a different canonical address than the one entered
      let finalServer = credentials.server
      try {
        normalizeServerUrl(finalServer)
      } catch {
        finalServer = server
      }
      if (new URL(finalServer).origin !== new URL(server).origin) {
        const ok = await chrome.permissions.contains({ origins: [originPattern(finalServer)] })
        if (!ok) finalServer = server
      }
      await verifyAndSave({ ...credentials, server: finalServer })
    } finally {
      waiting.value = false
      if (loginTabId !== undefined) chrome.tabs.remove(loginTabId).catch(() => undefined)
      loginTabId = undefined
    }
  }).finally(() => {
    if (!busy.value) status.value = ''
  })
}

function cancel() {
  abort?.abort()
}

const disconnect = () => run(async () => {
  if (!props.client) return
  if (!confirm('Disconnect from this Nextcloud? The app password will be revoked.')) return
  const origin = originPattern(props.client.server)
  await props.client.revokeAppPassword()
  await clearCredentials()
  await chrome.permissions.remove({ origins: [origin] }).catch(() => false)
  emit('changed')
})

onUnmounted(cancel)
</script>

<template>
  <section class="account">
    <template v-if="client">
      <h2>Connected</h2>
      <p>This extension is connected to <a :href="client.webUrl()" target="_blank" rel="noopener">{{ client.server }}</a>.</p>
      <p class="muted small">Your app password is stored locally in this browser profile. On a shared computer, disconnect when you are done.</p>
      <button class="btn danger" :disabled="busy" @click="disconnect">Disconnect</button>
    </template>

    <template v-else>
      <h2>Connect to Nextcloud</h2>
      <p class="muted">The <a href="https://apps.nextcloud.com/apps/timetracker" target="_blank" rel="noopener">TimeTracker app</a> must be installed on your Nextcloud server.</p>
      <form @submit.prevent="connect">
        <label for="server">Nextcloud address</label>
        <input id="server" v-model="serverInput" type="url" inputmode="url" placeholder="https://cloud.example.com" required :disabled="waiting" />
        <template v-if="manual">
          <label for="login">Username</label>
          <input id="login" v-model="loginName" type="text" autocomplete="username" required />
          <label for="pw">App password</label>
          <input id="pw" v-model="appPassword" type="password" autocomplete="off" required />
          <p class="muted small">Create an app password in Nextcloud under <em>Personal settings → Security → Devices &amp; sessions</em>.</p>
        </template>
        <div class="row actions">
          <button class="btn primary" type="submit" :disabled="busy">{{ manual ? 'Connect' : 'Log in with Nextcloud' }}</button>
          <button v-if="waiting" class="btn" type="button" @click="cancel">Cancel</button>
          <button v-else class="btn link" type="button" @click="manual = !manual">{{ manual ? 'Use browser login instead' : 'Use an app password instead' }}</button>
        </div>
      </form>
    </template>
    <p v-if="status" class="notice">{{ status }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.account { max-width: 480px; }
h2 { font-size: 17px; margin: 0 0 8px; }
.actions { margin-top: 14px; }
</style>
