import { useLocation } from 'react-router-dom'
import { useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CalendarDays,
  Flame,
  GripVertical,
  ListTodo,
  Lock,
  TrendingUp,
  Keyboard,
  Settings,
  LogOut,
  Unlock,
} from 'lucide-react'
import type { NavItemDefinition } from '@core/types'
import { useCoreStore } from '../state/coreStore'
import { pluginManager } from '../plugins/PluginManager'
import { eventBus } from '../events/EventBus'
import { useGamificationStore } from '@core/gamification/gamificationStore'
import { getNoriProgress, getNoriStage } from '@core/gamification/pulsoNora'
import { useAuthStore } from '@core/state/authStore'
import { APP_VERSION } from '@core/utils/version'
import { PluginIcon } from './components/PluginIcon'
import { NoraLogoMark } from './components/NoraLogo'
import { NoriSprite } from './components/NoriSprite'
import { SystemSuggestions } from './SystemSuggestions'
import { FeedbackLauncher } from './FeedbackLauncher'
import { PwaInstallButton } from './components/PwaInstallButton'
import { normalizeWorkspacePath } from './workspaceRoutes'
import { useWorkspaceLayout } from './WorkspaceLayoutContext'
import { resolveI18nString, useI18n } from '@core/i18n'
import {
  DEFAULT_SIDEBAR_NAV_STATE,
  SIDEBAR_NAV_SETTINGS_KEY,
  canReorderSidebarModules,
  groupPluginNavItems,
  sanitizeSidebarNavState,
  type SidebarModuleGroup,
  type SidebarNavState,
} from './sidebarNav'

function renderNavIcon(iconName: string, size = 18) {
  return <PluginIcon name={iconName} size={size} />
}

function hasPluginActivityToday(pluginId: string): boolean {
  const PLUGIN_EVENTS: Record<string, string[]> = {
    fitness: [
      'FITNESS_WEIGHT_RECORDED',
      'FITNESS_DAILY_ENTRY_SAVED',
      'FITNESS_MEAL_LOGGED',
      'FITNESS_WORKOUT_COMPLETED',
      'FITNESS_MEASUREMENT_SAVED',
      'WEIGHT_RECORDED',
      'DAILY_ENTRY_SAVED',
      'MEAL_LOGGED',
      'WORKOUT_COMPLETED',
      'MEASUREMENT_SAVED',
    ],
    work: [
      'WORK_TASK_CREATED',
      'WORK_TASK_COMPLETED',
      'WORK_TASK_MOVED',
      'WORK_NOTE_CREATED',
      'TASK_CREATED',
      'TASK_COMPLETED',
      'TASK_MOVED',
      'NOTE_CREATED',
    ],
  }
  const ONE_DAY = 86_400_000
  const cutoff = Date.now() - ONE_DAY
  const pluginEvents = new Set(PLUGIN_EVENTS[pluginId] ?? [])
  return eventBus
    .getHistory(100)
    .some((h) => h.timestamp >= cutoff && pluginEvents.has(h.event))
}

const NAV_LINK_CLASS = (isActive: boolean) =>
  `flex min-h-[44px] items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-200 ${
    isActive
      ? 'bg-accent/15 text-accent font-semibold'
      : 'text-foreground/75 hover:bg-surface-lighter hover:text-foreground'
  }`

function isWorkspacePathActive(currentPath: string, targetPath: string, end?: boolean): boolean {
  const current = normalizeWorkspacePath(currentPath)
  const target = normalizeWorkspacePath(targetPath)
  if (end || target === '/') return current === target
  return current === target || current.startsWith(`${target}/`)
}

interface WorkspaceNavLinkProps {
  to: string
  end?: boolean
  title?: string
  className: string | ((state: { isActive: boolean }) => string)
  children: ReactNode
}

export function WorkspaceNavLink({ to, end, title, className, children }: WorkspaceNavLinkProps) {
  const location = useLocation()
  const workspace = useWorkspaceLayout()
  const activePath = workspace.dualEnabled && workspace.activePane === 'secondary'
    ? workspace.secondaryPath
    : location.pathname
  const isActive = isWorkspacePathActive(activePath, to, end)
  const resolvedClassName = typeof className === 'function' ? className({ isActive }) : className

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) {
      return
    }
    event.preventDefault()
    workspace.navigateWorkspace(to)
  }

  return (
    <a href={`#${normalizeWorkspacePath(to)}`} title={title} onClick={onClick} className={resolvedClassName}>
      {children}
    </a>
  )
}

interface ModuleGroupProps {
  group: SidebarModuleGroup
  sidebarCollapsed: boolean
  orderLocked: boolean
  childrenCollapsed: boolean
  hasActivity: boolean
  hasActiveChild: boolean
  onToggleChildren: (pluginId: string) => void
}

function ChildNavLink({ item }: { item: NavItemDefinition }) {
  return (
    <WorkspaceNavLink
      key={item.id}
      to={item.path}
      className={({ isActive }) =>
        `relative flex items-center gap-2 rounded-md py-1.5 pl-8 pr-3 text-xs transition-all duration-200 ${
          isActive
            ? 'bg-accent/10 text-accent-light'
            : 'text-muted/70 hover:bg-surface-lighter/50 hover:text-muted'
        }`
      }
    >
      <span className="text-micro text-muted/40">-</span>
      <span className="text-muted/80">{renderNavIcon(item.icon, 14)}</span>
      <span className="truncate">{item.label}</span>
    </WorkspaceNavLink>
  )
}

function ModuleGroup({
  group,
  sidebarCollapsed,
  orderLocked,
  childrenCollapsed,
  hasActivity,
  hasActiveChild,
  onToggleChildren,
}: ModuleGroupProps) {
  const { t } = useI18n()
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: group.parent.pluginId,
    disabled: orderLocked || sidebarCollapsed,
  })

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  }

  const hasChildren = group.children.length > 0

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div className="group/module flex items-center gap-1">
        {!orderLocked && !sidebarCollapsed && (
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            className="shrink-0 rounded-md p-1 text-muted/45 transition-colors hover:bg-surface-lighter hover:text-muted"
            aria-label={t.dashboard.moveTile(group.parent.label)}
            title={t.sidebar.dragToReorder}
          >
            <GripVertical size={14} />
          </button>
        )}
        <WorkspaceNavLink
          key={group.parent.id}
          to={group.parent.path}
          end={!hasActiveChild}
          className={({ isActive }) =>
            `relative flex min-w-0 flex-1 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200 ${
              sidebarCollapsed ? 'justify-center' : ''
            } ${
              isActive
                ? 'bg-accent/15 text-accent font-semibold'
                : 'text-foreground/80 hover:bg-surface-lighter hover:text-foreground'
            }`
          }
        >
          <span className="relative shrink-0 text-base leading-none">
            {renderNavIcon(group.parent.icon, 18)}
            {hasActivity && (
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full border border-surface-light bg-success" />
            )}
          </span>
          {!sidebarCollapsed && <span className="truncate">{group.parent.label}</span>}
        </WorkspaceNavLink>
        {!sidebarCollapsed && hasChildren && (
          <button
            type="button"
            onClick={() => onToggleChildren(group.parent.pluginId)}
            className="shrink-0 rounded-md p-1.5 text-muted transition-colors hover:bg-surface-lighter hover:text-accent-light"
            aria-label={childrenCollapsed ? t.sidebar.showPages(group.parent.label) : t.sidebar.hidePages(group.parent.label)}
            title={childrenCollapsed ? t.sidebar.showPages(group.parent.label) : t.sidebar.hidePages(group.parent.label)}
          >
            {childrenCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        )}
      </div>
      {!sidebarCollapsed && hasChildren && !childrenCollapsed && (
        <div className={orderLocked ? '' : 'ml-5'}>
          {group.children.map((item) => (
            <ChildNavLink key={item.id} item={item} />
          ))}
        </div>
      )}
    </div>
  )
}

interface SidebarProps {
  drawerOpen?: boolean
}

export function Sidebar({ drawerOpen = false }: SidebarProps) {
  const { t, language } = useI18n()
  const location = useLocation()
  const sidebarCollapsed = useCoreStore((s) => s.settings.sidebarCollapsed)
  const updateSettings = useCoreStore((s) => s.updateSettings)
  const profileName = useCoreStore((s) => s.profile.name)
  // These are the actual signals that PluginManager navigation changed.
  const activePlugins = useCoreStore((s) => s.activePlugins)
  const pluginUiVersion = useCoreStore((s) => s.pluginUiVersion)
  const { points, level, streak } = useGamificationStore()
  const logout = useAuthStore((s) => s.logout)
  const [sidebarNavState, setSidebarNavState] = useState<SidebarNavState>(DEFAULT_SIDEBAR_NAV_STATE)
  const [sidebarNavLoaded, setSidebarNavLoaded] = useState(false)
  const headerTitle = profileName?.trim() ? profileName.trim().split(' ')[0] : 'Nora OS'
  const noriProgress = getNoriProgress(points, level)
  const noriStage = getNoriStage(level)

  // Re-derive nav items only when plugin UI changes. Keeping this array stable
  // prevents the sidebar layout loader from replaying stale persisted state
  // after a local submenu collapse/expand click.
  const navItems = useMemo(
    () =>
      pluginManager
        .getActiveNavItems()
        .filter((item, index, arr) => arr.findIndex((candidate) => candidate.path === item.path) === index)
        .map((item) => ({
          ...item,
          label: resolveI18nString(language, item.label, item.labelKey ?? `plugins.nav.${item.id}`),
        })),
    // activePlugins/pluginUiVersion intencionales: fuerzan re-derivación cuando
    // cambia la UI de plugins. Quitarlos cambiaría comportamiento (issue esl ex-deps).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activePlugins, pluginUiVersion, language],
  )
  const defaultNavGroups = useMemo(() => groupPluginNavItems(navItems), [navItems])
  const modulePluginIds = useMemo(
    () => defaultNavGroups.map((group) => group.parent.pluginId),
    [defaultNavGroups],
  )
  const modulePluginIdKey = modulePluginIds.join('|')
  const navGroups = useMemo(
    () => groupPluginNavItems(navItems, sidebarNavState.moduleOrder),
    [navItems, sidebarNavState.moduleOrder],
  )
  const currentPath = normalizeWorkspacePath(location.pathname)
  const activeChildPluginId = useMemo(() => {
    for (const group of navGroups) {
      if (group.children.some((child) => isWorkspacePathActive(currentPath, child.path))) {
        return group.parent.pluginId
      }
    }
    return null
  }, [currentPath, navGroups])
  const canReorderModules = canReorderSidebarModules(navGroups.length)
  const effectiveOrderLocked = sidebarNavState.moduleOrderLocked || !canReorderModules
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    let cancelled = false
    setSidebarNavLoaded(false)

    if (!window.storage) {
      setSidebarNavLoaded(true)
      return
    }

    void window.storage
      .query(
        `SELECT value FROM settings WHERE key = ? LIMIT 1`,
        [SIDEBAR_NAV_SETTINGS_KEY],
      )
      .then((rows) => {
        if (cancelled) return

        const list = rows as { value: string }[]
        const raw = list[0]?.value
        const parsed = raw ? JSON.parse(raw) as Partial<SidebarNavState> : undefined
        setSidebarNavState((prev) =>
          sanitizeSidebarNavState(parsed ? { ...prev, ...parsed } : undefined, modulePluginIds),
        )
      })
      .catch(() => {
        if (!cancelled) {
          setSidebarNavState(sanitizeSidebarNavState(undefined, modulePluginIds))
        }
      })
      .finally(() => {
        if (!cancelled) setSidebarNavLoaded(true)
      })

    return () => {
      cancelled = true
    }
  }, [modulePluginIdKey, modulePluginIds])

  useEffect(() => {
    setSidebarNavState((prev) => {
      const next = sanitizeSidebarNavState(prev, modulePluginIds)
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next
    })
  }, [modulePluginIdKey, modulePluginIds])

  useEffect(() => {
    if (!sidebarNavLoaded || !window.storage) return

    void window.storage.execute(
      `INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`,
      [SIDEBAR_NAV_SETTINGS_KEY, JSON.stringify(sidebarNavState)],
    )
  }, [sidebarNavLoaded, sidebarNavState])

  // Al entrar a una subpágina de un módulo, expandir ese módulo (el resto
  // queda colapsado para no saturar la navegación).
  useEffect(() => {
    if (!sidebarNavLoaded || !activeChildPluginId) return
    setSidebarNavState((prev) => {
      if (!prev.collapsedPluginIds.includes(activeChildPluginId)) return prev
      return {
        ...prev,
        collapsedPluginIds: prev.collapsedPluginIds.filter((id) => id !== activeChildPluginId),
      }
    })
  }, [activeChildPluginId, sidebarNavLoaded])

  const toggleCollapse = () => {
    updateSettings({ sidebarCollapsed: !sidebarCollapsed })
  }

  const toggleModuleOrderLock = () => {
    if (!canReorderModules) return
    setSidebarNavState((prev) => ({
      ...prev,
      moduleOrderLocked: !prev.moduleOrderLocked,
    }))
  }

  const togglePluginChildren = (pluginId: string) => {
    setSidebarNavState((prev) => {
      const collapsed = new Set(prev.collapsedPluginIds)
      if (collapsed.has(pluginId)) {
        collapsed.delete(pluginId)
      } else {
        collapsed.add(pluginId)
      }

      return {
        ...prev,
        collapsedPluginIds: Array.from(collapsed),
      }
    })
  }

  const handleModuleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (effectiveOrderLocked || !over || active.id === over.id) return

    setSidebarNavState((prev) => {
      const current = sanitizeSidebarNavState(prev, modulePluginIds).moduleOrder
      const oldIndex = current.indexOf(String(active.id))
      const newIndex = current.indexOf(String(over.id))
      if (oldIndex < 0 || newIndex < 0) return prev

      return {
        ...prev,
        moduleOrder: arrayMove(current, oldIndex, newIndex),
      }
    })
  }

  return (
    <aside
      role="complementary"
      aria-label={t.sidebar.aria}
      className={`fixed left-0 top-0 z-50 flex h-full flex-col bg-surface-light/95 backdrop-blur-md transition-all duration-200 lg:z-40 ${
        drawerOpen ? 'translate-x-0' : 'translate-x-[-100%] lg:translate-x-0'
      } ${sidebarCollapsed ? 'w-16' : 'w-56'}`}
    >
      {/* Header */}
      <div className="flex h-16 items-center justify-between px-4">
        {!sidebarCollapsed && (
          <div className="flex min-w-0 items-center gap-2.5">
            {/* Logo oficial Nora OS - ver visual-id/. */}
            <NoraLogoMark size={28} className="shrink-0 text-foreground/80" />
            <div className="min-w-0">
              <p className="truncate text-xs uppercase tracking-eyebrow text-muted font-display">Nora OS</p>
              <p className="truncate text-sm font-bold text-white">{headerTitle}</p>
            </div>
          </div>
        )}
        {sidebarCollapsed && (
          <NoraLogoMark size={32} className="shrink-0 text-foreground/80" />
        )}
        <button
          onClick={toggleCollapse}
          aria-label={sidebarCollapsed ? t.sidebar.expand : t.sidebar.collapse}
          aria-expanded={!sidebarCollapsed}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-lighter"
        >
          {sidebarCollapsed ? <ChevronRight size={18} aria-hidden /> : <ChevronLeft size={18} aria-hidden />}
        </button>
      </div>

      {/* Nav */}
      <nav aria-label="Secciones de la app" className="flex min-h-0 flex-1 flex-col space-y-1 overflow-y-auto px-2 py-3">
        {/* Grupo: Principal */}
        {!sidebarCollapsed && (
          <p className="px-3 pb-1 text-micro uppercase tracking-eyebrow text-muted">{t.sidebar.main}</p>
        )}
        <WorkspaceNavLink to="/" end className={({ isActive }) => NAV_LINK_CLASS(isActive)}>
          <PluginIcon name="LayoutDashboard" size={18} className="shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{t.routes['core-dashboard']}</span>}
        </WorkspaceNavLink>
        <WorkspaceNavLink to="/review" className={({ isActive }) => NAV_LINK_CLASS(isActive)}>
          <TrendingUp size={18} className="shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{t.routes['core-review']}</span>}
        </WorkspaceNavLink>

        {/* Grupo: Módulos (plugins activos) */}
        {navGroups.length > 0 && (
          <>
            {!sidebarCollapsed && (
              <div className="flex items-center justify-between gap-2 px-3 pb-1 pt-3">
                <p className="text-micro uppercase tracking-eyebrow text-muted">{t.sidebar.modules}</p>
                {canReorderModules && (
                  <span className="flex w-7 justify-center">
                    <button
                      type="button"
                      onClick={toggleModuleOrderLock}
                      className="inline-flex h-5 w-5 items-center justify-center rounded-md text-muted/55 transition-colors hover:bg-surface-lighter hover:text-accent-light"
                      aria-label={sidebarNavState.moduleOrderLocked ? t.sidebar.unlockOrder : t.sidebar.lockOrder}
                      title={sidebarNavState.moduleOrderLocked ? t.sidebar.unlockOrder : t.sidebar.lockOrder}
                    >
                      {sidebarNavState.moduleOrderLocked ? <Lock size={12} /> : <Unlock size={12} />}
                    </button>
                  </span>
                )}
              </div>
            )}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleModuleDragEnd}
            >
              <SortableContext
                items={navGroups.map((group) => group.parent.pluginId)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-1">
                  {navGroups.map((group) => (
                    <ModuleGroup
                      key={group.parent.id}
                      group={group}
                      sidebarCollapsed={sidebarCollapsed}
                      orderLocked={effectiveOrderLocked}
                      childrenCollapsed={
                        !sidebarNavLoaded ||
                        sidebarNavState.collapsedPluginIds.includes(group.parent.pluginId)
                      }
                      hasActivity={hasPluginActivityToday(group.parent.pluginId)}
                      hasActiveChild={activeChildPluginId === group.parent.pluginId}
                      onToggleChildren={togglePluginChildren}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          </>
        )}

        {/* Grupo: Herramientas (peso visual menor) */}
        {!sidebarCollapsed && (
          <p className="px-3 pb-1 pt-3 text-micro uppercase tracking-eyebrow text-muted">{t.sidebar.tools}</p>
        )}
        <WorkspaceNavLink to="/notes" className={({ isActive }) => NAV_LINK_CLASS(isActive)}>
          <PluginIcon name="NotebookPen" size={18} className="shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{t.routes['core-notes']}</span>}
        </WorkspaceNavLink>
        <WorkspaceNavLink to="/planner" className={({ isActive }) => NAV_LINK_CLASS(isActive)}>
          <ListTodo size={18} className="shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{t.routes['core-planner']}</span>}
        </WorkspaceNavLink>
        <WorkspaceNavLink to="/calendar" className={({ isActive }) => NAV_LINK_CLASS(isActive)}>
          <CalendarDays size={18} className="shrink-0" />
          {!sidebarCollapsed && <span className="truncate">{t.routes['core-calendar']}</span>}
        </WorkspaceNavLink>
      </nav>

      {/* Pulso Nora mini widget */}
      {!sidebarCollapsed && (
        <WorkspaceNavLink
          to="/review"
          className="mx-2 mb-2 block rounded-xl bg-surface/60 p-2.5 transition-colors hover:bg-surface/80"
          title={t.sidebar.progressTitle(level, points)}
        >
          <div className="flex items-center gap-2">
            <div className="relative -ml-1 flex h-14 w-14 shrink-0 items-end justify-center">
              <div className="absolute bottom-1 h-2 w-9 rounded-[50%] bg-black/20 blur-xs" aria-hidden />
              <NoriSprite level={level} size="md" decorative className="relative z-10 -mb-1" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-white">Nori L{level}</p>
                {streak > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-warning" title={t.sidebar.streak(streak)}>
                    <Flame size={12} />
                    {streak}
                  </span>
                )}
              </div>
              <p className="truncate text-micro uppercase tracking-eyebrow text-muted">
                {t.gamification.stages[noriStage.id]?.title ?? noriStage.title}
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-lighter">
                <div
                  className="h-1.5 bg-accent transition-all duration-500"
                  style={{ width: `${noriProgress.percent}%` }}
                />
              </div>
            </div>
          </div>
        </WorkspaceNavLink>
      )}

      {/* Footer */}
      <div className="shrink-0 p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-center text-xs text-muted">
        {sidebarCollapsed ? (
          <div className="flex flex-col items-center gap-1">
            <PwaInstallButton collapsed />
            <FeedbackLauncher collapsed />
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <WorkspaceNavLink
                to="/control"
                className={({ isActive }) =>
                  `flex flex-1 items-center justify-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                    isActive
                      ? 'bg-accent/15 text-accent-light'
                      : 'text-muted hover:bg-surface-lighter hover:text-white'
                  }`
                }
                title={t.common.settings}
              >
                <Settings size={14} />
                {t.sidebar.config}
              </WorkspaceNavLink>
              <SystemSuggestions />
              <button
                onClick={() => void logout()}
                className="flex items-center justify-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:bg-surface-lighter hover:text-white"
                title={t.sidebar.logout}
                aria-label={t.sidebar.logout}
              >
                <LogOut size={14} />
              </button>
            </div>
            <PwaInstallButton />
            <FeedbackLauncher />
            <WorkspaceNavLink
              to="/shortcuts"
              className="flex w-full items-center justify-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted transition-colors hover:bg-surface-lighter hover:text-white"
              title={t.routes['core-shortcuts']}
            >
              <Keyboard size={14} />
              {t.sidebar.shortcuts}
            </WorkspaceNavLink>
            <div className="flex items-center justify-center gap-10 opacity-80" title={`Nora OS v${APP_VERSION}`}>
              <NoraLogoMark variant="wordmark" size={12} />
              <span>v{APP_VERSION}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
