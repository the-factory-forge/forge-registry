type NavItem = {
  active?: boolean;
  href?: string;
  exact?: boolean;
  items?: readonly NavItem[];
};

export function itemIsActive(item: NavItem, pathname: string): boolean {
  if (item.active !== undefined) return item.active;
  const path = item.href?.replace(/\/$/, "") || "/";
  const current = pathname.replace(/\/$/, "") || "/";
  if (
    item.href &&
    (current === path || (!item.exact && path !== "/" && current.startsWith(`${path}/`)))
  )
    return true;
  return item.items?.some((child) => itemIsActive(child, pathname)) ?? false;
}

export function itemIsCurrent(item: NavItem, pathname: string): boolean {
  if (!item.items?.length) return itemIsActive(item, pathname);
  return (
    itemIsActive({ href: item.href, exact: true }, pathname) &&
    !item.items.some((child) => itemIsActive(child, pathname))
  );
}
