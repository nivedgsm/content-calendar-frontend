"use client";
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart3, CalendarDays, ChevronDown, ChevronRight, ClipboardList, FileText, LayoutDashboard, LogOut, Mail, Settings, UserRound, Users, Video, type LucideIcon } from 'lucide-react';
import NotificationsBell from '@/components/notifications-bell';
import LoadingSkeleton, { SkeletonBlock } from '@/components/loading-skeleton';
import { API_BASE, api } from '@/lib/api';

type NavItem = readonly [string, string, LucideIcon];

const adminSections: readonly { title: string; links: readonly NavItem[] }[] = [
  { title: 'Workspace', links: [['/dashboard', 'Overview', LayoutDashboard], ['/tasks', 'Tasks', ClipboardList], ['/work-logs', 'Work logs', FileText]] },
  { title: 'Calendars', links: [['/calendar', 'Content calendar', CalendarDays], ['/shoots', 'Shoot calendar', Video]] },
  { title: 'People', links: [['/employees', 'Employees', Users], ['/clients', 'Clients', Users], ['/leads', 'Leads', Mail]] },
  { title: 'Tools', links: [['/marketing-performance', 'Ad performance', BarChart3], ['/invoices', 'Invoice generator', FileText]] },
] as const;
const adminLinks = adminSections.flatMap(section => section.links);
const clientLinks = [['/dashboard', 'My workspace', LayoutDashboard], ['/calendar', 'Content calendar', CalendarDays], ['/shoots', 'Shoot calendar', Video], ['/marketing-performance', 'Ad performance', BarChart3]] as const;
const staffLinks = [['/dashboard', 'Overview', LayoutDashboard], ['/tasks', 'My tasks', ClipboardList], ['/task-calendar', 'Task calendar', CalendarDays], ['/work-logs', 'Daily work log', FileText]] as const;
const productionStaffLinks: readonly NavItem[] = [...staffLinks, ['/shoots', 'Shoot calendar', Video]];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [openSections, setOpenSections] = useState(() => new Set(
    adminSections.filter(section => section.links.some(([href]) => href === path)).map(section => section.title),
  ));
  const [role, setRole] = useState('');
  const [staffName, setStaffName] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountImage, setAccountImage] = useState<string | null>(null);
  const [staffDepartment, setStaffDepartment] = useState<string | null | undefined>(undefined);
  const [companyName, setCompanyName] = useState('');
  const [superAdmin, setSuperAdmin] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [switchError, setSwitchError] = useState('');
  const [switching, setSwitching] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const waitingForShootAccess = role === 'TEAM_MEMBER' && path === '/shoots' && staffDepartment === undefined;
  const restrictedPage = role === 'CLIENT'
    ? ['/clients', '/leads', '/settings', '/invoices', '/tasks', '/task-calendar', '/employees', '/work-logs'].includes(path)
    : role === 'TEAM_MEMBER'
      ? !['/dashboard', '/tasks', '/task-calendar', '/work-logs', '/profile'].includes(path) && !(path === '/shoots' && (staffDepartment === undefined || staffDepartment === 'PRODUCTION'))
      : false;

  useEffect(() => {
    if (role !== 'TEAM_MEMBER' && role !== 'CLIENT') return;
    const controller = new AbortController();
    const { signal } = controller;
    api<{ id: string; name: string; email: string; department: string | null; avatarUrl: string | null; client: { logoUrl: string | null } | null }>('/account-profile', { signal })
      .then(profile => {
        if (signal.aborted) return;
        setStaffName(profile.name);
        setAccountEmail(profile.email);
        setAccountImage(role === 'CLIENT' ? profile.client?.logoUrl ?? null : profile.avatarUrl);
        if (role !== 'TEAM_MEMBER') return;
        setStaffDepartment(profile.department);
        const user = JSON.parse(sessionStorage.getItem('cf_user') || '{}');
        if (user.id === profile.id) {
          sessionStorage.setItem('cf_user', JSON.stringify({ ...user, department: profile.department }));
        }
      })
      .catch(() => {
        if (!signal.aborted && role === 'TEAM_MEMBER') setStaffDepartment(previous => previous === undefined ? null : previous);
      });
    return () => controller.abort();
  }, [role]);

  useEffect(() => {
    try {
      const user = JSON.parse(sessionStorage.getItem('cf_user') || '{}');
      if (!sessionStorage.getItem('cf_access') || !user.role) {
        sessionStorage.removeItem('cf_access');
        sessionStorage.removeItem('cf_refresh');
        sessionStorage.removeItem('cf_user');
        router.replace('/login');
        return;
      }
      setRole(user.role);
      if (user.role === 'TEAM_MEMBER') setStaffDepartment(user.department);
      setStaffName(user.name || 'Staff member');
      setAccountEmail(user.email || '');
      setSuperAdmin(user.superAdmin === true);
      setSelectedCompanyId(user.agencyId || '');
    } catch {
      sessionStorage.removeItem('cf_access');
      sessionStorage.removeItem('cf_refresh');
      sessionStorage.removeItem('cf_user');
      router.replace('/login');
    } finally {
      setAuthChecked(true);
    }
  }, [router]);

  useEffect(() => {
    const onUpdate = (event: Event) => { const profile = (event as CustomEvent<{ name: string; avatarUrl?: string | null }>).detail; setStaffName(profile.name); if (profile.avatarUrl !== undefined) setAccountImage(profile.avatarUrl); };
    window.addEventListener('account-profile-updated', onUpdate);
    return () => window.removeEventListener('account-profile-updated', onUpdate);
  }, []);

  useEffect(() => {
    if (restrictedPage) router.replace('/dashboard');
  }, [role, restrictedPage, router]);

  useEffect(() => {
    if (!role || role === 'CLIENT') return;
    const controller = new AbortController();
    api<{ name: string }>('/media-company', { signal: controller.signal })
      .then(company => setCompanyName(company.name))
      .catch(() => {});
    const onUpdate = (event: Event) => setCompanyName((event as CustomEvent<{ name: string }>).detail.name);
    window.addEventListener('media-company-updated', onUpdate);
    return () => { controller.abort(); window.removeEventListener('media-company-updated', onUpdate); };
  }, [role]);

  useEffect(() => {
    if (!superAdmin) return;
    const controller = new AbortController();
    api<{ id: string; name: string }[]>('/auth/companies', { signal: controller.signal })
      .then(setCompanies)
      .catch(cause => { if (!controller.signal.aborted) setSwitchError(cause.message); });
    return () => controller.abort();
  }, [superAdmin]);

  async function switchCompany(agencyId: string) {
    if (!agencyId || agencyId === selectedCompanyId || switching) return;
    setSwitching(true);
    setSwitchError('');
    try {
      const refreshToken = sessionStorage.getItem('cf_refresh');
      if (!refreshToken) throw new Error('Sign in again to switch media companies.');
      const session = await api<{ accessToken: string; user: Record<string, unknown> }>('/auth/switch-company', {
        method: 'POST', body: JSON.stringify({ refreshToken, agencyId }),
      });
      sessionStorage.setItem('cf_access', session.accessToken);
      sessionStorage.setItem('cf_user', JSON.stringify(session.user));
      window.location.assign('/dashboard');
    } catch (cause) {
      setSwitchError(cause instanceof Error ? cause.message : 'Could not switch media companies.');
      setSwitching(false);
    }
  }

  async function logout() {
    const refreshToken = sessionStorage.getItem('cf_refresh');
    if (refreshToken) {
      await fetch(API_BASE + '/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
    sessionStorage.removeItem('cf_access');
    sessionStorage.removeItem('cf_refresh');
    sessionStorage.removeItem('cf_user');
    router.replace('/login');
  }

  const links: readonly NavItem[] = role === 'CLIENT' ? clientLinks : role === 'TEAM_MEMBER'
    ? staffDepartment === 'PRODUCTION' ? productionStaffLinks : staffLinks : adminLinks;
  if (!authChecked || !role) return <div className="app-shell">
    <aside className="sidebar" aria-hidden="true">
      <div className="space-y-5 p-2">
        {Array.from({ length: 6 }, (_, index) => <SkeletonBlock key={index} className="h-8 bg-white/10" />)}
      </div>
    </aside>
    <div className="main-area"><LoadingSkeleton /></div>
  </div>;

  return <div className="app-shell">
    <aside className="sidebar">
     <div className="sidebar-brand mb-8 flex min-w-0 items-center gap-3 px-2">
  {/* GSM Logo */}
  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center">
    <Image
      src="/mascot-logo.png"
      alt="GSM Logo"
      width={44}
      height={31}
      loading="eager"
      className="w-full h-full object-contain"
    />
  </div>

  {/* Brand Text */}
  <div className="brand-label min-w-0">
    <div className="text-[16px] font-extrabold leading-tight tracking-tight">
      Global Studio Media
    </div>

    <div className="mt-1 text-[10px] font-bold tracking-[.12em] text-slate-400">
      {role === 'CLIENT' ? 'CLIENT PORTAL' : role === 'TEAM_MEMBER' ? 'STAFF PORTAL' : superAdmin ? 'SUPER ADMIN' : 'MEDIA COMPANY'}
    </div>
  </div>
</div>
      {superAdmin && <div className="mb-5 px-2 max-[850px]:hidden">
        <label className="workspace-label mb-2 block text-[10px] font-bold uppercase tracking-[.16em] text-slate-500" htmlFor="company-switch">Viewing media company</label>
        <select id="company-switch" className="field !border-slate-700 !bg-[#242020] !text-white" value={selectedCompanyId} disabled={switching || !companies.length} onChange={event => void switchCompany(event.target.value)}>
          {!companies.length && <option value={selectedCompanyId}>{companyName || 'Loading companies…'}</option>}
          {companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
        </select>
        {switchError && <p role="alert" className="mt-2 text-xs text-red-300">{switchError}</p>}
      </div>}
      {role === 'ADMIN' ? <nav aria-label="Media company navigation" className="space-y-5">
        {adminSections.map(section => {
          const open = openSections.has(section.title);
          const sectionId = 'sidebar-' + section.title.toLowerCase();
          return <div key={section.title}>
            <div className="flex items-center justify-between gap-2 px-3 max-[850px]:justify-center max-[850px]:px-0">
              <span className="workspace-label text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">{section.title}</span>
              <button type="button" aria-label={(open ? 'Collapse ' : 'Expand ') + section.title}
                aria-expanded={open} aria-controls={sectionId}
                className="grid size-7 shrink-0 place-items-center rounded text-slate-400 hover:bg-white/10 hover:text-white"
                onClick={() => setOpenSections(current => {
                  const next = new Set(current);
                  if (next.has(section.title)) next.delete(section.title);
                  else next.add(section.title);
                  return next;
                })}>
                {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
              </button>
            </div>
            <div id={sectionId} hidden={!open}>
              {section.links.map(([href, label, Icon]) => <Link prefetch={false} key={href} href={href} aria-label={label}
                aria-current={path === href ? 'page' : undefined} className={'nav-link ' + (path === href ? 'active' : '')}><Icon size={18}/><span className="nav-label">{label}</span></Link>)}
            </div>
          </div>;
        })}
      </nav> : <><div className="workspace-label mb-2 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-500">My workspace</div>
        <nav aria-label="Workspace navigation">{links.map(([href, label, Icon]) => <Link prefetch={false} key={href} href={href} className={'nav-link ' + (path === href ? 'active' : '')}><Icon size={18}/><span className="nav-label">{label}</span></Link>)}</nav></>}
      <div className="mt-auto">
        {role === 'ADMIN' && <Link prefetch={false} href="/settings" className="nav-link"><Settings size={18}/><span className="nav-label">Settings</span></Link>}
        {(role === 'TEAM_MEMBER' || role === 'CLIENT') && <Link prefetch={false} href="/profile" className={'nav-link ' + (path === '/profile' ? 'active' : '')}><UserRound size={18}/><span className="nav-label">Profile settings</span></Link>}
        <button onClick={logout} className="nav-link w-full"><LogOut size={18}/><span className="nav-label">Sign out</span></button>
        {(role === 'TEAM_MEMBER' || role === 'CLIENT') ? <Link prefetch={false} href="/profile" className="mt-5 flex items-center gap-3 rounded-xl bg-[#24283e] p-3 nav-label hover:bg-[#303650]" aria-label={`${staffName}, profile settings`}>{accountImage ? <img src={accountImage} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover"/> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#39405b] text-xs font-bold">{staffName.slice(0, 1).toUpperCase()}</span>}<span className="min-w-0"><span className="block break-words text-xs font-bold">{staffName}</span><span className="mt-1 block break-all text-[10px] text-slate-400">{accountEmail}</span><span className="mt-1 block text-[10px] text-slate-400">{role === 'CLIENT' ? 'Client' : 'Staff'} · Profile settings</span></span></Link>
          : <div className="mt-5 rounded-xl bg-[#24283e] p-3 nav-label"><div className="break-words text-xs font-bold">{companyName || 'Media company'}</div><div className="mt-1 text-[10px] text-slate-400">Media company workspace</div></div>}
      </div>
    </aside>
    <main className={"main-area" + (["/leads", "/employees", "/settings"].includes(path) ? " bg-[#f9f5f6]" : "")}>
      <div className="flex flex-col px-5 pt-4 md:px-9 max-[767px]:sticky max-[767px]:top-0 max-[767px]:z-40 max-[767px]:border-b max-[767px]:border-slate-100 max-[767px]:bg-white max-[767px]:px-4 max-[767px]:py-3 max-[767px]:shadow-sm print-hide">
        <div className="flex items-center justify-end max-[767px]:justify-between">
          <Link prefetch={false} href="/dashboard" className="hidden min-w-0 items-center gap-2 font-extrabold max-[767px]:flex"><Image src="/mascot-logo.png" alt="" width={32} height={23} className="h-8 w-8 shrink-0 object-contain"/>Global Studio Media</Link>
          {path === '/leads' && <nav aria-label="Breadcrumb" className="mr-auto hidden items-center gap-2 text-xs text-slate-500 md:flex">
            <Link prefetch={false} href="/dashboard" className="hover:text-black">Workspace</Link><ChevronRight size={12} /><span aria-current="page" className="text-slate-900">Leads</span>
          </nav>}
          <div className="flex items-center gap-3"><NotificationsBell/>{path === '/leads' && <Link prefetch={false} href="/settings" aria-label="Workspace settings" className="hidden size-9 place-items-center rounded-full bg-black text-[10px] font-bold text-white md:grid">{(companyName || 'Global Studio Media').split(/\s+/).slice(0, 3).map(word => word[0]).join('').toUpperCase()}</Link>}<button onClick={logout} className="hidden min-h-11 shrink-0 px-1 text-xs text-slate-600 max-[767px]:block">Sign out</button></div>
        </div>
        {superAdmin && <label className="mt-2 hidden text-xs font-bold text-slate-600 max-[850px]:block">Viewing media company
          <select className="field mt-1" value={selectedCompanyId} disabled={switching || !companies.length} onChange={event => void switchCompany(event.target.value)}>
            {!companies.length && <option value={selectedCompanyId}>{companyName || 'Loading companies…'}</option>}
            {companies.map(company => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
          {switchError && <span role="alert" className="mt-1 block text-red-700">{switchError}</span>}
        </label>}
        <nav aria-label="Workspace" className={'mt-2 hidden w-full gap-1 max-[767px]:grid ' + (role === 'ADMIN' ? 'grid-cols-4 min-[480px]:grid-cols-8' : role === 'CLIENT' ? 'grid-cols-4' : 'grid-cols-3')}>
          {links.map(([href, label, Icon]) => (
            <Link prefetch={false} key={href} href={href} aria-label={label} aria-current={path === href ? 'page' : undefined} className={'mobile-nav-link ' + (path === href ? 'active' : '')}>
              <Icon size={17}/><span>{href === '/task-calendar' ? 'Calendar' : href === '/calendar' ? 'Content' : href === '/shoots' ? 'Shoots' : href === '/marketing-performance' ? 'Ads' : href === '/invoices' ? 'Invoices' : role === 'CLIENT' && href === '/dashboard' ? 'Home' : label}</span>
            </Link>
          ))}
          {role === 'ADMIN' && <Link prefetch={false} href="/settings" aria-current={path === '/settings' ? 'page' : undefined} className={'mobile-nav-link ' + (path === '/settings' ? 'active' : '')}><Settings size={17}/><span>Settings</span></Link>}
          {(role === 'TEAM_MEMBER' || role === 'CLIENT') && <Link prefetch={false} href="/profile" aria-current={path === '/profile' ? 'page' : undefined} className={'mobile-nav-link ' + (path === '/profile' ? 'active' : '')}><UserRound size={17}/><span>Profile</span></Link>}
        </nav>
      </div>
      {restrictedPage || waitingForShootAccess ? <LoadingSkeleton /> : children}
    </main>
  </div>;
}
