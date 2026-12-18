import { HttpsProxyAgent } from "https-proxy-agent"
import { WebSocket as NodeWebSocket } from "ws"

/**
 * Node's WebSocket going out by the proxy its machine is behind, where it
 * names one: a program's machine often reaches nothing but through its own.
 * A socket that fails says so by closing, as a browser's does, so its error
 * is heard here and nowhere else.
 */
export const proxiedWebSocket = (proxy: string | undefined): typeof WebSocket => {
  const agent = proxy === undefined || proxy === "" ? undefined : new HttpsProxyAgent(proxy)
  class Proxied extends NodeWebSocket {
    constructor(address: string | URL) {
      super(address, { agent })
      this.on("error", () => undefined)
    }
  }
  return Proxied as unknown as typeof WebSocket
}
