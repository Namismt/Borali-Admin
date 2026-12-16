import { useState } from 'react'
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom'
import { LayoutDashboard, ListChecks, Users, ChartNoAxesCombined, Crown, Wallet, Handshake, Ticket, Megaphone, Server, FileText, Settings, Sun, Moon, Menu, X, Search, Clock, CheckCircle2 } from 'lucide-react'
import './App.css'
import Desenvolvimento from './pages/Desenvolvimento'
import { AuthGate, LogoutButton } from './AuthGate'

const pages = [
  { path: '/', name: 'Visão geral', icon: LayoutDashboard, description: 'Acompanhe a evolução da Borali.' },
  { path: '/desenvolvimento', name: 'Desenvolvimento', icon: ListChecks, description: 'Roadmap, tarefas, versões e melhorias.' },
  { path: '/usuarios', name: 'Usuários', icon: Users, description: 'Cadastros, atividade e retenção.' },
  { path: '/analytics', name: 'Analytics', icon: ChartNoAxesCombined, description: 'Buscas e utilização das funcionalidades.' },
  { path: '/plus', name: 'Borali Plus', icon: Crown, description: 'Assinaturas, conversão e cancelamentos.' },
  { path: '/financeiro', name: 'Financeiro', icon: Wallet, description: 'Receitas, despesas e investimentos.' },
  { path: '/parcerias', name: 'Parcerias', icon: Handshake, description: 'Prospecção e relacionamento comercial.' },
  { path: '/cupons', name: 'Cupons', icon: Ticket, description: 'Benefícios e campanhas gastronômicas.' },
  { path: '/marketing', name: 'Marketing', icon: Megaphone, description: 'Campanhas e metas de crescimento.' },
  { path: '/infraestrutura', name: 'Infraestrutura', icon: Server, description: 'APIs, builds e serviços externos.' },
  { path: '/relatorios', name: 'Relatórios', icon: FileText, description: 'Resultados e informações para investidores.' },
  { path: '/configuracoes', name: 'Configurações', icon: Settings, description: 'Preferências e futuras integrações administrativas.' },
]
const integrations = ['GitHub', 'Firebase Authentication', 'Google Analytics', 'Google Play', 'TomTom', 'Expo EAS']
const milestones = [
  { name: 'Estrutura inicial do aplicativo Borali', status: 'Implementado', done: true },
  { name: 'APK 2.2.0 e autenticação Google', status: 'Em validação', done: false },
  { name: 'Interface do Borali Admin', status: 'Em andamento', done: false },
  { name: 'Analytics e métricas', status: 'Pendente', done: false },
  { name: 'Cupons e parcerias', status: 'Planejado', done: false },
]
function Dashboard() {
  const metrics = [{name:'Usuários ativos', icon:Users}, {name:'Assinantes Plus',icon:Crown}, {name:'Buscas realizadas',icon:Search}, {name:'Receita mensal',icon:Wallet}]
  return <><div className="page-heading"><p className="eyebrow">CENTRAL DE GESTÃO</p><h1>Visão geral</h1><p>Acompanhe a evolução da Borali em um só lugar.</p></div><div className="notice">Ambiente de desenvolvimento · As fontes de dados ainda não estão conectadas.</div><div className="metrics">{metrics.map(({name,icon:Icon})=><section className="panel metric" key={name}><Icon size={22}/><p>{name}</p><strong>—</strong><small>Não conectado</small></section>)}</div><div className="dashboard-grid"><section className="panel"><h2>Desenvolvimento</h2><p className="muted">Versão 2.2.0 em preparação · registro inicial</p>{milestones.map(m=><div className="data-row" key={m.name}>{m.done?<CheckCircle2 className="done" size={19}/>:<Clock size={19}/>}<span>{m.name}</span><small>{m.status}</small></div>)}<NavLink className="text-link" to="/desenvolvimento">Ver desenvolvimento →</NavLink></section><section className="panel"><h2>Integrações</h2><p className="muted">Conexões do painel administrativo</p>{integrations.map(name=><div className="data-row" key={name}><span className="dot"/><span>{name}</span><small>Pendente</small></div>)}</section></div></>
}
function DashboardApp() {
  const [dark,setDark]=useState(()=>localStorage.getItem('borali-admin-theme')!=='light')
  const [open,setOpen]=useState(false)
  function toggleTheme(){const next=!dark;setDark(next);localStorage.setItem('borali-admin-theme',next?'dark':'light')}
  return <BrowserRouter><div className={`shell ${dark?'dark':'light'}`}>
    {open&&<button className="overlay" aria-label="Fechar menu" onClick={()=>setOpen(false)}/>}
    <aside className={`sidebar ${open?'open':''}`}><div className="brand"><strong>Borali</strong><span>ADMIN</span><button className="icon-button mobile" aria-label="Fechar menu" onClick={()=>setOpen(false)}><X/></button></div><p className="sidebar-caption">CENTRAL ADMINISTRATIVA</p><nav>{pages.map(({path,name,icon:Icon})=><NavLink key={path} to={path} end={path==='/'} onClick={()=>setOpen(false)}><Icon size={19}/><span>{name}</span></NavLink>)}</nav><div className="sidebar-footer">Ambiente local · A03.5</div></aside>
    <main><header className="topbar"><button className="icon-button mobile" aria-label="Abrir menu" onClick={()=>setOpen(true)}><Menu/></button><span>Gestão empresarial</span><LogoutButton/><button className="icon-button theme-button" onClick={toggleTheme} aria-label={dark?'Ativar tema claro':'Ativar tema escuro'}>{dark?<Sun size={21}/>:<Moon size={21}/>}</button></header><div className="content"><Routes><Route path="/" element={<Dashboard/>}/><Route path="/desenvolvimento" element={<Desenvolvimento/>}/>
{pages.slice(2).map(({path,name,description,icon:Icon})=><Route key={path} path={path} element={<><div className="page-heading"><p className="eyebrow">BORALI ADMIN</p><h1>{name}</h1><p>{description}</p></div><section className="panel empty"><Icon size={36}/><h2>Módulo em preparação</h2><p>Esta área será implementada nas próximas etapas.</p><NavLink className="text-link" to="/">Voltar à visão geral</NavLink></section></>}/>)}<Route path="*" element={<section className="panel empty"><h1>Página não encontrada</h1><NavLink to="/">Voltar ao início</NavLink></section>}/></Routes></div></main>
  </div></BrowserRouter>
}
export default function App() { return <AuthGate><DashboardApp/></AuthGate> }
