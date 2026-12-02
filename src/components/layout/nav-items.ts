export interface NavItemConfig {
  id: string;
  label: string;
  href: string;
  implemented: boolean;
  statusLabel?: string;
}

export const PRIMARY_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    implemented: true,
  },
  {
    id: 'studio',
    label: 'Prompt Studio',
    href: '/studio',
    implemented: false,
    statusLabel: 'Sprint 2',
  },
  {
    id: 'library',
    label: 'Prompt Library',
    href: '/library',
    implemented: false,
    statusLabel: 'Sprint 2',
  },
  {
    id: 'executions',
    label: 'Executions',
    href: '/executions',
    implemented: false,
    statusLabel: 'Sprint 3',
  },
  {
    id: 'projects',
    label: 'Projects',
    href: '/projects',
    implemented: false,
    statusLabel: 'Sprint 4',
  },
  {
    id: 'settings',
    label: 'Settings & Usage',
    href: '/settings',
    implemented: false,
    statusLabel: 'Sprint 3',
  },
];
