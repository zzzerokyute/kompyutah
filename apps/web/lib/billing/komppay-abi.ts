/**
 * The parts of komppay's KompPay contract the browser calls, copied from the
 * komppay build output (out/KompPay.sol/KompPay.json).
 */
export const kompPayAbi = [
  {
    type: "function",
    name: "subscribe",
    stateMutability: "nonpayable",
    inputs: [
      { name: "accountId", type: "bytes32" },
      { name: "months", type: "uint8" },
      { name: "maxPricePerMonth", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "price",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "event",
    name: "Subscribed",
    anonymous: false,
    inputs: [
      { name: "accountId", type: "bytes32", indexed: true },
      { name: "payer", type: "address", indexed: true },
      { name: "months", type: "uint8", indexed: false },
      { name: "amount", type: "uint256", indexed: false },
      { name: "burned", type: "uint256", indexed: false },
      { name: "toTreasury", type: "uint256", indexed: false },
      { name: "newExpiry", type: "uint256", indexed: false },
    ],
  },
] as const

/** ERC-20 approve, allowance and balanceOf, for the $KOMP token. */
export const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const
