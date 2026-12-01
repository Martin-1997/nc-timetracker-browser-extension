import { ref } from 'vue'

/** Small helper for views: tracks a busy flag and the last error message. */
export function useAsync() {
  const busy = ref(false)
  const error = ref('')
  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    busy.value = true
    error.value = ''
    try {
      return await fn()
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      return undefined
    } finally {
      busy.value = false
    }
  }
  return { busy, error, run }
}
