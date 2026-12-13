import type { CheckMethod, ServiceInfo } from '@/types'
import { primaryIp } from './maskIp'
import { formatHostname, isNonHttpPort, parseHostParts, serviceHttpScheme } from './serviceUrl'

const DECORATIONS = new Set(['group', 'grouprect', 'text'])
const HOST_TYPES = new Set(['nas', 'proxmox', 'server', 'vm', 'lxc', 'docker_host', 'ai_server', 'kvm'])
const APPLIANCE_TYPES = new Set(['docker_container', 'camera', 'printer'])
const NAS_PORTS = [5001, 5000, 445, 443, 80]
const PROXMOX_PORT = 8006
const WEB_PORTS = new Set([80, 443, 8080, 8443])
const NON_WEB_PORTS = new Set([515, 554, 1883, 1935, 8554, 8883])
const DEFAULT_HTTP_PORT = { http: 80, https: 443 }

type HttpScheme = 'http' | 'https'
type TcpService = ServiceInfo & { port: number }

function tcpServices(services: ServiceInfo[]): TcpService[] {
  return services.filter((service): service is TcpService => {
    const { port } = service
    return service.protocol === 'tcp' && !service.host?.trim() &&
      port != null && Number.isInteger(port) && port >= 1 && port <= 65535
  })
}

function preferredTcpPort(type: string, services: TcpService[]): number | undefined {
  const ports = type === 'nas' ? NAS_PORTS : type === 'proxmox' ? [PROXMOX_PORT] : []
  return ports.find((port) => services.some((service) => service.port === port))
}

function isNonWebPort(port: number): boolean {
  return isNonHttpPort(port) || NON_WEB_PORTS.has(port) || (port >= 9100 && port <= 9107)
}

function findWebService(services: TcpService[], type: string, scheme?: HttpScheme) {
  for (const { port, service_name, category } of services) {
    if (isNonWebPort(port)) continue

    const managementHttps = (type === 'proxmox' && port === PROXMOX_PORT) ||
      (type === 'nas' && port === 5001)
    const hasWebEvidence = managementHttps || WEB_PORTS.has(port) || category === 'web' ||
      /\b(?:https?|web|nginx|apache|caddy|traefik)\b/i.test(service_name)
    if (!hasWebEvidence) continue

    const protocol = managementHttps ? 'https' : serviceHttpScheme(service_name, port)
    if (!scheme || protocol === scheme) return { port, protocol }
  }
}

export function recommendCheck(type: string, services: ServiceInfo[]): CheckMethod {
  const deviceType = type.trim().toLowerCase()
  if (DECORATIONS.has(deviceType) || /^(zigbee|zwave)_/.test(deviceType)) return 'none'

  const host = HOST_TYPES.has(deviceType)
  const appliance = APPLIANCE_TYPES.has(deviceType)
  if (!host && !appliance) return 'ping'

  const tcp = tcpServices(services)
  if (preferredTcpPort(deviceType, tcp)) return 'tcp'
  if (host && tcp.some(({ port }) => port === 22)) return 'ssh'

  return findWebService(tcp, deviceType)?.protocol ?? (appliance && tcp.length ? 'tcp' : 'ping')
}

export function checkTarget(
  method: CheckMethod,
  address: string,
  type: string,
  services: ServiceInfo[],
): string {
  if (method === 'none') return ''
  const parts = parseHostParts(primaryIp(address))
  if (!parts?.hostname) return ''

  const { hostname, port: addressPort } = parts
  if (method === 'ping' || method === 'ssh') return hostname.replace(/^\[(.*)\]$/, '$1')

  const host = formatHostname(hostname)
  const deviceType = type.trim().toLowerCase()
  const tcp = tcpServices(services)
  if (method === 'tcp') {
    const port = addressPort ?? preferredTcpPort(deviceType, tcp) ?? tcp[0]?.port ?? 80
    return `${host}:${port}`
  }

  const scheme = method === 'https' ? 'https' : 'http'
  const explicitPort = addressPort != null && !isNonWebPort(addressPort) ? addressPort : undefined
  const metricsPort = method === 'prometheus' && tcp.some(({ port }) => port === 9090) ? 9090 : undefined
  const port = explicitPort ?? metricsPort ?? findWebService(tcp, deviceType, scheme)?.port
  const suffix = port != null && port !== DEFAULT_HTTP_PORT[scheme] ? `:${port}` : ''
  const path = method === 'prometheus' ? '/metrics' : method === 'health' ? '/health' : ''
  return `${scheme}://${host}${suffix}${path}`
}
