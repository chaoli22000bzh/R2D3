// Configuration embarquée. L'identité et la liaison viennent exclusivement du parc.
export function brotherModel(asset) {
  const model = [asset.manufacturer, asset.model].filter(Boolean).join(" ");
  return /brother|(?:^|\s)(?:MFC-L|HL-L)/i.test(model) ? model.replace(/^brother\s+/i, "") : null;
}
export function maskFor(prefix) {
  return [24, 16, 8, 0].map((n) => ((prefix ? 0xffffffff << (32 - prefix) : 0) >>> n) & 255).join(".");
}
export function numberOf(ip) {
  const parts = typeof ip === "string" ? ip.split(".") : [];
  if (parts.length !== 4 || !parts.every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && +x < 256)) return null;
  return parts.reduce((v, n) => v * 256 + Number(n), 0);
}
export function parsePrinterIPv4(input, previous) {
  if (typeof input?.apipa !== "boolean") return null;
  if (input.mode === "dhcp")
    return { mode: "dhcp", status: "connected", address: null, prefix: null, gateway: null, dns: [] };
  if (input.mode !== "static") return null;
  const { address, mask } = input,
    gateway = input.gateway || null;
  const prefix = Array.from({ length: 30 }, (_, i) => i + 1).find((n) => maskFor(n) === mask);
  const ip = numberOf(address),
    gw = numberOf(gateway),
    size = 2 ** (32 - prefix);
  const host = (n) =>
    n !== null &&
    n >= 2 ** 24 &&
    n < 224 * 2 ** 24 &&
    Math.floor(n / 2 ** 24) !== 127 &&
    n % size !== 0 &&
    n % size !== size - 1;
  if (
    !prefix ||
    !host(ip) ||
    (gateway && (!host(gw) || gw === ip || Math.floor(gw / size) !== Math.floor(ip / size)))
  )
    return null;
  return { mode: "static", status: "connected", address, prefix, gateway, dns: [...(previous.dns ?? [])] };
}
export function restoreWeb(raw, printers, registry) {
  if (raw === undefined) return new Set();
  if (
    !Array.isArray(raw) ||
    new Set(raw).size !== raw.length ||
    raw.some((id) => typeof id !== "string" || !Object.hasOwn(printers, id) || !brotherModel(registry.getAsset(id)))
  )
    throw Error("Configuration APIPA invalide.");
  return new Set(raw);
}
