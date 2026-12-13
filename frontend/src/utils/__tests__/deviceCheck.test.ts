import { expect, it } from 'vitest'
import type { ServiceInfo } from '@/types'
import { checkTarget, recommendCheck } from '@/utils/deviceCheck'

const address = '192.0.2.5'
const tcp = (port: number, service_name = 'service'): ServiceInfo =>
  ({ port, protocol: 'tcp', service_name })

it.each([
  { type: 'NAS', services: [tcp(80), tcp(445), tcp(5000), tcp(5001)], port: 5001 },
  { type: 'proxmox', services: [tcp(22), tcp(443), tcp(8006)], port: 8006 },
  { type: 'camera', services: [tcp(554)], port: 554 },
  { type: 'printer', services: [tcp(9100, 'HTTP')], port: 9100 },
  { type: 'docker_container', services: [tcp(9000)], port: 9000 },
])('recommends TCP on $port for $type', ({ type, services, port }) => {
  const method = recommendCheck(type, services)
  expect(method).toBe('tcp')
  expect(checkTarget(method, address, type, services)).toBe(`${address}:${port}`)
})

it('prefers SSH for hosts and Ping for routers and access points', () => {
  const services = [tcp(8080), tcp(22)]
  expect(recommendCheck('server', services)).toBe('ssh')
  expect(recommendCheck('vm', services)).toBe('ssh')
  expect(recommendCheck('router', services)).toBe('ping')
  expect(recommendCheck('ap', services)).toBe('ping')
})

it.each(['zigbee_router', 'zwave_enddevice', 'groupRect', 'text'])('recommends none for %s', (type) => {
  expect(recommendCheck(type, [tcp(80)])).toBe('none')
})

it('ignores UDP, service host overrides and invalid ports', () => {
  const services: ServiceInfo[] = [
    { ...tcp(8080), protocol: 'udp' },
    { ...tcp(8443), host: 'proxy.example' },
    tcp(0, 'http'),
    tcp(65536, 'https'),
    tcp(80.5, 'http'),
  ]
  expect(recommendCheck('docker_container', services)).toBe('ping')
  expect(checkTarget('http', address, 'docker_container', services)).toBe(`http://${address}`)
})

it('uses the first Web service for the recommendation and its target', () => {
  const services = [tcp(9107, 'web'), tcp(80), tcp(8080), tcp(8443)]
  const method = recommendCheck('printer', services)
  expect(method).toBe('http')
  expect(checkTarget(method, address, 'printer', services)).toBe(`http://${address}`)
  expect(checkTarget('https', address, 'printer', services)).toBe(`https://${address}:8443`)
  expect(checkTarget('http', `${address}:9107`, 'printer', services)).toBe(`http://${address}`)
})

it('prefers an explicitly labeled Web service over a container TCP port', () => {
  const services = [tcp(5432), { ...tcp(12345), category: 'web' }]
  const method = recommendCheck('docker_container', services)
  expect(method).toBe('http')
  expect(checkTarget(method, address, 'docker_container', services)).toBe(`http://${address}:12345`)
})

it('formats IPv6 according to the selected method and honors an explicit port', () => {
  expect(checkTarget('tcp', '2001:db8::1', 'nas', [tcp(5001)])).toBe('[2001:db8::1]:5001')
  expect(checkTarget('ssh', 'https://[2001:db8::1]:8006/', 'server', [])).toBe('2001:db8::1')
  expect(checkTarget('https', '[2001:db8::1]:9443', 'server', [tcp(8443)])).toBe('https://[2001:db8::1]:9443')
})

it('builds targets for manually selected health and Prometheus checks', () => {
  const services = [tcp(8080), tcp(9090)]
  expect(checkTarget('prometheus', address, 'server', services)).toBe(`http://${address}:9090/metrics`)
  expect(checkTarget('health', address, 'server', services)).toBe(`http://${address}:8080/health`)
  expect(checkTarget('tcp', address, 'server', [])).toBe(`${address}:80`)
  expect(checkTarget('none', address, 'server', services)).toBe('')
  expect(checkTarget('ping', '', 'server', services)).toBe('')
})
