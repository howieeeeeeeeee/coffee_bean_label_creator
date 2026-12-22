// Older menus stored selection order and displayed the standard regional order.
export const regionOf = (b, config) => config.origins[b.origin][1]
export function orderedMenu(menu, config) {
  if (menu.customOrder) return menu.items
  return Object.keys(config.regions).flatMap(region =>
    menu.items.filter(b => regionOf(b,config) === region))
}

export function menuSections(items, config) {
  const groups = []
  const seen = new Set()
  for (const b of items) {
    const region = regionOf(b,config)
    if (region !== groups.at(-1)?.[0]) {
      // Each bean already carries its country. Avoid repeated or misleading headers.
      if (seen.has(region)) return [[null,items]]
      seen.add(region)
      groups.push([region,[]])
    }
    groups.at(-1)[1].push(b)
  }
  return groups
}
