// The editor owns the static draft. DHCP values are read-only observations
// and must never become the initial values of a new static configuration.
export function bindIpv4Mode(mode, fields, { configured, effective, mask, onChange }) {
 if (!mode) return;
 const values = config => [config?.address, mask ? mask(config?.prefix) : config?.prefix,
  config?.gateway, config?.dns?.[0], config?.dns?.[1]].map(value => value ?? "");
 let draft = values(configured?.mode === "static" ? configured : null);
 let previous = mode.value;
 function show() {
  const dhcp = mode.value === "dhcp";
  const displayed = dhcp ? values(effective?.mode === "static" ? null : effective) : draft;
  for (const [i, field] of fields.entries()) {
   field.value = displayed[i];
   field.disabled = dhcp;
  }
 }
 mode.addEventListener("change", () => {
  if (previous === "static") draft = fields.map(field => field.value);
  previous = mode.value;
  show();
  onChange?.(previous);
 });
 show();
}
