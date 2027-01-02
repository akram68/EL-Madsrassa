import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3, Bell, BookOpen, CalendarDays, CalendarOff, LayoutDashboard, LogOut, Menu as MenuIcon,
  Moon, Repeat, ScrollText, SlidersHorizontal, Sun, User, UserCog, Users,
} from 'lucide-react';
import { useAuth } from '@/stores/authStore';
import { useApi, useNotifications } from '@/api/hooks';
import { HOME, ROLE_LABELS } from '@/lib/constants';
import { cn, fmtDate, initiales, nomComplet } from '@/lib/utils';
import { Avatar, Badge, Button, Menu, Sheet, Skeleton } from './ui';
import type { RoleUtilisateur } from '@/types';

type Item = [string, string, typeof User];
const GESTION: Item[] = [['dashboard', 'Tableau de bord', LayoutDashboard], ['niveaux', 'Référentiels', BookOpen], ['contraintes', 'Contraintes', SlidersHorizontal], ['versions', 'Emplois du temps', CalendarDays], ['remplacements', 'Remplacements', Repeat], ['utilisateurs', 'Utilisateurs', Users], ['statistiques', 'Statistiques', BarChart3], ['profil', 'Profil', User]];
const MENUS: Record<RoleUtilisateur, Item[]> = {
  administrateur: [['dashboard', 'Tableau de bord', LayoutDashboard], ['administrations', 'Comptes de gestion', UserCog], ['audit', 'Journal d’audit', ScrollText], ['profil', 'Profil', User]],
  administration: GESTION,
  direction: GESTION,
  enseignant: [['emploi-du-temps', 'Mon emploi du temps', CalendarDays], ['indisponibilites', 'Indisponibilités', CalendarOff], ['absences', 'Mes absences', ScrollText], ['remplacements', 'Remplacements', Repeat], ['profil', 'Profil', User]],
  eleve: [['emploi-du-temps', 'Mon emploi du temps', CalendarDays], ['profil', 'Mon profil', User]],
  parent: [['emploi-du-temps', 'Emploi du temps', CalendarDays], ['profil', 'Mon profil', User]],
};

const readTheme = () => { try { return localStorage.getItem('st-dark') === '1'; } catch { return false; } };

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [mobile, setMobile] = useState(false);
  const [notifs, setNotifs] = useState(false);
  const [dark, setDark] = useState(readTheme);
  const { data: notifications } = useNotifications();
  const api = useApi();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try { localStorage.setItem('st-dark', dark ? '1' : '0'); } catch { /* ignoré */ }
  }, [dark]);

  if (!user) return null;
  const base = HOME[user.role];
  const unread = notifications?.filter((n) => !n.lu).length ?? 0;
  const nav = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center gap-2 text-lg font-bold text-primary"><CalendarDays /> SmartTimetable</div>
      <div className="flex items-center gap-3">
        <Avatar>{initiales(user)}</Avatar>
        <div><div className="text-sm font-medium">{nomComplet(user)}</div><Badge tone="violet">{ROLE_LABELS[user.role]}</Badge></div>
      </div>
      <nav className="flex-1 space-y-1">
        {MENUS[user.role].map(([path, label, Icon]) => (
          <NavLink key={path} to={`${base}/${path}`} onClick={() => setMobile(false)}
            className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-subtle', isActive && 'bg-primary/10 font-medium text-primary')}>
            <Icon size={18} aria-hidden />{label}
          </NavLink>
        ))}
      </nav>
      <Button variant="ghost" className="justify-start" onClick={logout}><LogOut size={18} />Déconnexion</Button>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r bg-card p-4 lg:block">{nav}</aside>
      <Sheet open={mobile} onOpenChange={setMobile} title="Menu">{nav}</Sheet>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-4">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Ouvrir le menu" onClick={() => setMobile(true)}><MenuIcon size={18} /></Button>
          <nav aria-label="Fil d’Ariane" className="flex-1 truncate text-sm text-muted">
            <Link to={base}>Accueil</Link>
            {pathname.split('/').filter(Boolean).slice(1).map((p, i) => <span key={i}> / <span className="capitalize">{p.replace(/-/g, ' ')}</span></span>)}
          </nav>
          <Button variant="ghost" size="icon" aria-label="Basculer le thème sombre" onClick={() => setDark(!dark)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</Button>
          <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications (${unread} non lues)`}
            onClick={() => { setNotifs(true); if (unread) api.mutate({ method: 'post', url: '/notifications/lues' }); }}>
            <Bell size={18} />
            {unread > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-red-600 px-1 text-[10px] text-white">{unread}</span>}
          </Button>
          <Menu trigger={<button aria-label="Menu profil"><Avatar>{initiales(user)}</Avatar></button>}
            items={[{ label: 'Mon profil', onSelect: () => navigate(`${base}/profil`) }, { label: 'Déconnexion', onSelect: logout, danger: true }]} />
        </header>
        <Sheet open={notifs} onOpenChange={setNotifs} title="Notifications">
          {!notifications?.length && <p className="text-sm text-muted">Aucune notification.</p>}
          <ul className="space-y-2">
            {notifications?.map((n) => <li key={n.id} className="rounded-md border p-3 text-sm">{n.message}<div className="text-xs text-muted">{fmtDate(n.created_at, 'd MMM à HH:mm')}</div></li>)}
          </ul>
        </Sheet>
        <main className="p-4 md:p-6"><Suspense fallback={<Skeleton className="h-64" />}><Outlet /></Suspense></main>
      </div>
    </div>
  );
}
