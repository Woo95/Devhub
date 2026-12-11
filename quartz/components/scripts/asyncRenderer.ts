type Cleanup = () => void

// Only the latest request may own a live resource, including after SPA navigation.
export function createAsyncRenderer(render: (signal: AbortSignal) => Promise<Cleanup>) {
  let controller: AbortController | undefined
  let cleanup: Cleanup | undefined
  let disposed = false

  function cancel() {
    controller?.abort()
    cleanup?.()
    cleanup = undefined
  }

  return {
    async refresh() {
      if (disposed) return
      cancel()
      const request = new AbortController()
      controller = request
      try {
        const result = await render(request.signal)
        if (request.signal.aborted) result()
        else cleanup = result
      } catch (error) {
        if (!request.signal.aborted) throw error
      }
    },
    cancel,
    dispose() {
      disposed = true
      cancel()
    },
  }
}
