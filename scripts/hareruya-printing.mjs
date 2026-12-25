// Hareruya title parsing. Only emit exact Scryfall identifiers when the title
// supports them; retain ambiguous identifiers for explicit, reviewed aliases.
export function parseHareruyaPrinting(title, setCodes = new Map(), alias = null) {
  const value = String(title || '').normalize('NFKC');
  const brackets = [...value.matchAll(/\\[([^\\]]+)\\]/g)].map(match => match[1].trim());
  const setName = brackets.at(-1) || '';
  const collector = value.match(/^\\s*(?:【[^】]*】)*\\(([^)]+)\\)/)?.[1]?.trim() || '';
  const identifier = collector || [...brackets].reverse().find(part => /^[A-Z0-9]{2,8}[-_][A-Z0-9]+$/i.test(part)) || '';
  const mappedSet = setCodes.get(String(setName).normalize('NFKC').toLowerCase()) || '';
  const directSet = /^[A-Z0-9]{2,8}$/i.test(setName) ? setName.toLowerCase() : '';
  let set_code = mappedSet || directSet;
  let collector_number = collector;
  const prefix = collector.match(/^([A-Z0-9]{2,8})[-_](.+)$/i);
  if (prefix && set_code && prefix[1].toLowerCase() === set_code) {
    collector_number = prefix[2];
  }
  // A product-specific alias is the only safe way to resolve a Hareruya-only
  // identifier such as CLB-BF to a different Scryfall set/collector number.
  if (alias && alias.verified === true && alias.set_code && alias.collector_number) {
    set_code = String(alias.set_code).toLowerCase();
    collector_number = String(alias.collector_number);
  }
  return {
    set_code,
    set_name: setName,
    collector_number: collector_number.replace(/^0+(?=\\d)/, ''),
    hareruya_identifier: identifier,
    metadata_status: set_code && collector_number ? 'exact' : 'needs_mapping'
  };
}
