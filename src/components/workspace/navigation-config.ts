export interface NavItem {
  id: string;
  label: string;
  href: string;
  enabled: boolean;
  statusLabel?: string;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    href: '/dashboard',
    enabled: true,
  },
  {
    id: 'studio',
    label: 'Prompt Studio',
    href: '/studio',
    enabled: true,
  },
  {
    id: 'library',
    label: 'Prompt Library',
    href: '/library',
    enabled: false,
    statusLabel: 'Sprint 2',
  },
  {
    id: 'executions',
    label: 'Executions',
    href: '/executions',
    enabled: false,
    statusLabel: 'Sprint 3',
  },
  {
    id: 'projects',
    label: 'Projects',
    href: '/projects',
    enabled: false,
    statusLabel: 'Sprint 4',
  },
];
