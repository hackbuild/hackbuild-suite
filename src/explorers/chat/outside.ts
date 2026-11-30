// chat studio's tools from outside the page: an mcp server's tools (satchel-chat's endpoint row)
// and web search through tavily. The url and the key stay in this browser's storage and go nowhere
// but the server and api.tavily.com. The page's own tools come first; a server tool with a name
// already taken is left out.
import { computed, ref, shallowRef, watch } from 'vue'
import type { Tool } from '@hackbuild/agent'
import { connectMcp, type McpConnection } from '@hackbuild/agent/mcp'
import { webSearchTool } from '@hackbuild/agent/search'

const local = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? '' } catch { return '' } },
  set: (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k) } catch { /* storage blocked */ } },
}

export function outsideTools(pageTools: readonly Tool[]) {
  const mcpUrl = ref(local.get('hb-chat-mcp') || 'http://127.0.0.1:7428/mcp')
  const mcp = shallowRef<McpConnection | null>(null)
  const mcpLine = ref('not connected.')
  const mcpBusy = ref(false)
  async function mcpConnect() {
    if (mcpBusy.value) return
    mcpBusy.value = true
    mcpLine.value = `connecting to ${mcpUrl.value}.`
    try {
      await mcp.value?.close()
      const c = await connectMcp(mcpUrl.value.trim())
      mcp.value = c
      local.set('hb-chat-mcp', mcpUrl.value.trim())
      mcpLine.value = `${c.server.name}, ${c.tools.length} ${c.tools.length === 1 ? 'tool' : 'tools'}.`
    } catch (e) {
      mcp.value = null
      mcpLine.value = e instanceof Error ? e.message : String(e)
    } finally {
      mcpBusy.value = false
    }
  }
  async function mcpDisconnect() {
    await mcp.value?.close()
    mcp.value = null
    mcpLine.value = 'not connected.'
  }
  const searchOn = ref(local.get('hb-chat-search') === 'on')
  const tavilyKey = ref(local.get('hb-chat-tavily'))
  watch(searchOn, (v) => local.set('hb-chat-search', v ? 'on' : ''))
  watch(tavilyKey, (v) => local.set('hb-chat-tavily', v.trim()))
  const search = webSearchTool({ key: () => tavilyKey.value })
  const allTools = computed(() => {
    const out = [...pageTools]
    for (const t of [...(mcp.value?.tools ?? []), ...(searchOn.value && tavilyKey.value.trim() ? [search] : [])]) if (!out.some((x) => x.name === t.name)) out.push(t)
    return out
  })
  return { mcpUrl, mcp, mcpLine, mcpBusy, mcpConnect, mcpDisconnect, searchOn, tavilyKey, allTools, close: () => void mcp.value?.close() }
}
