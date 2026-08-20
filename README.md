# ABI Reader

Tiny local read-only UI for EVM contracts. Paste an ABI JSON, enter an RPC URL and contract address, then call `view` / `pure` methods through `eth_call` using viem.

## Run

```bash
npm install
npm start
```

Open the URL printed by Vite (normally `http://localhost:5173/abi-reader-ui/`).

## Features

- raw ABI JSON paste
- RPC URL and contract address
- only `view` / `pure` functions are shown
- dynamic argument inputs
- arrays/tuples accepted as JSON
- bigint results rendered as strings
- calls are done directly from the browser; no backend and no wallet

## Notes

For browser RPCs, the RPC endpoint must allow CORS. If your RPC does not, use a local reverse proxy or a CORS-enabled RPC endpoint.

The default/example RPC points to BSC mainnet and can be replaced with any EVM JSON-RPC endpoint.
