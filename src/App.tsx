import { useEffect, useMemo, useState } from 'react'
import { createPublicClient, http, isAddress, type Abi, type AbiFunction } from 'viem'

type Method = AbiFunction & { type: 'function'; name: string }

type FieldProps = {
  name: string
  type: string
  value: string
  onChange: (value: string) => void
}

const exampleAbi: Abi = [
  { type: 'function', name: 'name', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'symbol', stateMutability: 'view', inputs: [], outputs: [{ type: 'string' }] },
  { type: 'function', name: 'decimals', stateMutability: 'view', inputs: [], outputs: [{ type: 'uint8' }] },
  { type: 'function', name: 'balanceOf', stateMutability: 'view', inputs: [{ name: 'account', type: 'address' }], outputs: [{ type: 'uint256' }] },
]

const STORAGE_KEYS = {
  rpc: 'abi-reader-ui:rpc',
  address: 'abi-reader-ui:address',
  abi: 'abi-reader-ui:abi',
} as const

function loadStored(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function Field({ name, type, value, onChange }: FieldProps) {
  return (
    <label className="field">
      <span>{name || 'arg'} <em>{type}</em></span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholderFor(type)} />
    </label>
  )
}

function placeholderFor(type: string) {
  if (type === 'address') return '0x…'
  if (type === 'bool') return 'true / false'
  if (type.startsWith('uint') || type.startsWith('int')) return '123'
  if (type.endsWith(']') || type.startsWith('tuple')) return '[...] JSON'
  if (type === 'bytes' || type.startsWith('bytes')) return '0x…'
  return type
}

function App() {
  const [rpc, setRpc] = useState(() => loadStored(STORAGE_KEYS.rpc, 'https://bsc-dataseed.binance.org'))
  const [address, setAddress] = useState(() => loadStored(STORAGE_KEYS.address, ''))
  const [abiText, setAbiText] = useState(() => loadStored(STORAGE_KEYS.abi, JSON.stringify(exampleAbi, null, 2)))
  const [filter, setFilter] = useState('')
  const [values, setValues] = useState<Record<string, string[]>>({})
  const [results, setResults] = useState<Record<string, { loading?: boolean; value?: unknown; error?: string }>>({})

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.rpc, rpc) } catch { /* storage unavailable */ }
  }, [rpc])

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.address, address) } catch { /* storage unavailable */ }
  }, [address])

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.abi, abiText) } catch { /* storage unavailable */ }
  }, [abiText])

  const { abi, abiError } = useMemo(() => {
    try {
      const parsed = JSON.parse(abiText)
      if (!Array.isArray(parsed)) throw new Error('ABI must be a JSON array')
      return { abi: parsed as Abi, abiError: '' }
    } catch (error) {
      return { abi: null, abiError: error instanceof Error ? error.message : String(error) }
    }
  }, [abiText])

  const methods = useMemo<Method[]>(() => {
    if (!abi) return []
    return abi
      .filter(
        (item): item is Method =>
          item.type === 'function' &&
          (item.stateMutability === 'view' || item.stateMutability === 'pure') &&
          (!filter || item.name.toLowerCase().includes(filter.toLowerCase())),
      )
      .sort((a, b) => {
        const inputCountDiff = a.inputs.length - b.inputs.length
        return inputCountDiff || a.name.localeCompare(b.name)
      })
  }, [abi, filter])

  function keyFor(method: Method, index: number) {
    return `${method.name}:${index}`
  }

  function parseArg(raw: string, type: string): unknown {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    if (type.endsWith(']') || type.startsWith('tuple')) {
      return JSON.parse(trimmed)
    }
    if (type.startsWith('uint') || type.startsWith('int')) return BigInt(trimmed)
    if (type === 'bool') return trimmed === 'true'
    return trimmed
  }

  async function call(method: Method, index: number) {
    const key = keyFor(method, index)
    setResults((current) => ({ ...current, [key]: { loading: true } }))
    try {
      if (!rpc.trim()) throw new Error('RPC URL is empty')
      if (!isAddress(address)) throw new Error('Contract address is invalid')
      if (!abi) throw new Error('ABI is invalid')

      const args = (values[key] ?? []).map((value, i) => parseArg(value, method.inputs?.[i]?.type ?? ''))
      const client = createPublicClient({ transport: http(rpc.trim()) })
      const value = await client.readContract({
        address,
        abi,
        functionName: method.name,
        args,
      } as never)

      setResults((current) => ({ ...current, [key]: { value } }))
    } catch (error) {
      setResults((current) => ({
        ...current,
        [key]: { error: error instanceof Error ? error.message : String(error) },
      }))
    }
  }

  async function callAllWithoutArgs() {
    const calls = methods
      .map((method, index) => ({ method, index }))
      .filter(({ method }) => method.inputs.length === 0)

    await Promise.all(calls.map(({ method, index }) => call(method, index)))
  }

  function setArg(method: Method, methodIndex: number, argIndex: number, value: string) {
    const key = keyFor(method, methodIndex)
    setValues((current) => {
      const next = [...(current[key] ?? [])]
      next[argIndex] = value
      return { ...current, [key]: next }
    })
  }

  return (
    <main className="page">
      <section className="topbar">
        <div>
          <h1>ABI Reader</h1>
          <div className="sub">local read-only contract UI</div>
        </div>
        <div className="controls">
          <input value={rpc} onChange={(e) => setRpc(e.target.value)} placeholder="RPC URL" />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="0x contract address" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter methods" />
        </div>
      </section>

      <section className="abi-box">
        <div className="section-head">
          <strong>ABI JSON</strong>
          <button onClick={() => setAbiText(JSON.stringify(exampleAbi, null, 2))}>Example</button>
        </div>
        <textarea value={abiText} onChange={(e) => setAbiText(e.target.value)} spellCheck={false} />
        {abiError && <div className="error abi-error">{abiError}</div>}
      </section>

      <section className="methods">
        <div className="section-head">
          <strong>READ METHODS</strong>
          <span className="count">{methods.length}</span>
          {methods.some((method) => method.inputs.length === 0) && (
            <button onClick={callAllWithoutArgs}>CALL ALL WITHOUT ARGS</button>
          )}
        </div>
        {methods.length === 0 && !abiError && <div className="muted">No view/pure methods</div>}
        {methods.map((method, index) => {
          const key = keyFor(method, index)
          const result = results[key]
          return (
            <article className="method" key={key}>
              <div className="method-head">
                <code>{method.name}</code>
                <span className="signature">{method.inputs.map((input) => input.type).join(', ')}</span>
                <span className="arrow">→</span>
                <span className="signature">{method.outputs?.map((output) => output.type).join(', ') || 'void'}</span>
                <button className="call" onClick={() => call(method, index)} disabled={result?.loading}>
                  {result?.loading ? 'CALL…' : 'CALL'}
                </button>
              </div>
              {method.inputs.length > 0 && (
                <div className="args">
                  {method.inputs.map((input, argIndex) => (
                    <Field
                      key={argIndex}
                      name={input.name || `arg${argIndex}`}
                      type={input.type}
                      value={values[key]?.[argIndex] ?? ''}
                      onChange={(value) => setArg(method, index, argIndex, value)}
                    />
                  ))}
                </div>
              )}
              {result?.error && <pre className="result error">{result.error}</pre>}
              {result && !result.error && result.value !== undefined && <pre className="result">{formatValue(result.value)}</pre>}
            </article>
          )
        })}
      </section>
    </main>
  )
}

function formatValue(value: unknown): string {
  return JSON.stringify(value, (_, item) => (typeof item === 'bigint' ? item.toString() : item), 2)
}

export default App
