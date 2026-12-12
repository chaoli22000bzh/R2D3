const assetNames = new Intl.Collator("fr", { sensitivity: "base" });

export function byAssetName(left, right) {
 return assetNames.compare(left.name, right.name);
}
