import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './Desenvolvimento.css'
import { collection, doc, onSnapshot, getDocsFromServer, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

type Projeto = 'Borali' | 'Borali Admin'
type Tipo = 'Tarefa' | 'Marco' | 'Ideia' | 'Bug' | 'Versão'
type Status = 'Pendente' | 'Em andamento' | 'Em validação' | 'Concluído'
type Registro = { id: string; projeto: Projeto; tipo: Tipo; titulo: string; status: Status; prioridade: string; descricao: string; data: string }
const tipos: Tipo[] = ['Tarefa','Marco','Ideia','Bug','Versão']
const estados: Status[] = ['Pendente','Em andamento','Em validação','Concluído']
const prioridades = ['Baixa','Média','Alta','Crítica']
const inicial: Registro[] = []
function seed(projeto: Projeto, tipo: Tipo, status: Status, titulos: string[]) {
  titulos.forEach(titulo => inicial.push({id: `inicial-${inicial.length}`, projeto,tipo,status,titulo,prioridade:'Média',descricao:'',data:''}))
}
seed('Borali','Tarefa','Concluído',['Mapa e geolocalização','Busca de estabelecimentos','Listas e avaliações','Coleções personalizadas','Roteiros e orçamento','Memórias gastronômicas','Roleta gastronômica','Sistema de atualização OTA','Identidade visual Borali','Repositório GitHub'])
seed('Borali','Tarefa','Em validação',['Autenticação Google','Descoberta personalizada','Validação OTA 07'])
seed('Borali','Ideia','Pendente',['Passaporte gastronômico','Desafios gastronômicos','Monte meu dia','Exportação de roteiros','Retrospectivas','Cupons e parcerias'])
seed('Borali','Versão','Concluído',['APK 2.2.0 — code 8'])
Object.assign(inicial[inicial.length-1],{data:'2026-12-16',descricao:'Build e02e543b-dbe9-48bb-9d91-d8e755e0ef96; runtime d4f9cc12ab96835d1b831730afdd0c9dd17a2b9a; instalação confirmada. Testes funcionais e OTA pendentes.'})
seed('Borali Admin','Marco','Concluído',['A01 — Interface administrativa','A02 — Autenticação e segurança','A03.4 — Repositório independente'])
seed('Borali Admin','Tarefa','Em andamento',['A03 — Histórico do desenvolvimento'])
seed('Borali Admin','Tarefa','Pendente',['A04 — Roadmap','A05 — GitHub','A06 — Firebase','A07 — Analytics','A08 — Infraestrutura','A09 — Financeiro','A10 — Plus','A11 — Marketing','A12 — Parcerias','A13 — Cupons','A14 — Relatórios','A15 — Automações'])
const chave = 'borali-admin-desenvolvimento-preview-v1'
function valido(r: unknown): r is Registro {
  if (!r || typeof r !== 'object') return false
  const x = r as Registro
  return typeof x.id === 'string' && /^[a-zA-Z0-9-]{1,160}$/.test(x.id)
    && ['Borali','Borali Admin'].includes(x.projeto) && tipos.includes(x.tipo)
    && estados.includes(x.status) && prioridades.includes(x.prioridade)
    && typeof x.titulo === 'string' && x.titulo.trim().length > 0 && x.titulo.length <= 160
    && typeof x.descricao === 'string' && x.descricao.length <= 4000
    && typeof x.data === 'string' && (x.data === '' || /^\d{4}-\d{2}-\d{2}$/.test(x.data))
}
function campos(r: Registro): Registro {
  return {id:r.id, projeto:r.projeto, tipo:r.tipo, titulo:r.titulo, status:r.status, prioridade:r.prioridade, descricao:r.descricao, data:r.data}
}
function carregar(): Registro[] {
  const raw = localStorage.getItem(chave)
  const dados: unknown = raw === null ? inicial : JSON.parse(raw)
  if (!Array.isArray(dados) || !dados.every(valido) || new Set(dados.map(r=>r.id)).size !== dados.length || dados.length > 499) throw new Error('Dados locais inválidos ou acima do limite de migração. Preserve o armazenamento e solicite revisão.')
  return dados.map(campos)
}
const marcador = doc(db,'configuracaoDesenvolvimento','migracao-v1')
const colecao = collection(db,'desenvolvimento')
function novo(projeto: Projeto): Registro {return {id:crypto.randomUUID(),projeto,tipo:'Tarefa',titulo:'',status:'Pendente',prioridade:'Média',descricao:'',data:''}}
export default function Desenvolvimento(){
 const [registros,setRegistros]=useState<Registro[]>([])
 const [projeto,setProjeto]=useState<Projeto>('Borali')
 const [tipo,setTipo]=useState('Todos')
 const [status,setStatus]=useState('Todos')
 const [busca,setBusca]=useState('')
 const [edicao,setEdicao]=useState<Registro|null>(null)
 const [erro,setErro]=useState('')
 const [migrado,setMigrado]=useState(false)
 const [pronto,setPronto]=useState(false)
 const [online,setOnline]=useState(false)
 const [ocupado,setOcupado]=useState(false)
 useEffect(()=>{
   return onSnapshot(marcador,{includeMetadataChanges:true},snap=>{
     setPronto(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites)
     setMigrado(snap.exists())
   },()=>{setPronto(false);setErro('Não foi possível consultar a migração. Verifique a conexão e as permissões.')})
 },[])
 useEffect(()=>{
   if(!migrado) return
   return onSnapshot(colecao,{includeMetadataChanges:true},snap=>{
     const dados=snap.docs.map(d=>d.data())
     if(!dados.every(valido)){setOnline(false);setErro('Há registros inválidos no banco.');return}
     setRegistros(dados.map(campos));setOnline(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites)
   },()=>{setOnline(false);setRegistros([]);setErro('Acesso aos registros indisponível.')})
 },[migrado])
 const podeEditar=pronto && migrado && online && !ocupado
 async function migrar(){
   if(!pronto || migrado || ocupado)return
   setOcupado(true);setErro('')
   try{
     const dados=carregar()
     if(!window.confirm(`Migrar ${dados.length} registros deste navegador (ou histórico inicial, se não houver dados locais)? Use o computador que contém seu histórico correto.`))return
     const existentes=await getDocsFromServer(colecao)
     if(!existentes.empty)throw new Error('Já existem registros na nuvem sem marcador. Migração bloqueada para evitar sobrescrita.')
     await runTransaction(db,async tx=>{
       const m=await tx.get(marcador)
       if(m.exists())throw new Error('Migração já realizada em outro acesso.')
       for(const r of dados)tx.set(doc(colecao,r.id),{...r,criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()})
       tx.set(marcador,{concluida:true,data:serverTimestamp()})
     })
   }catch(e){setErro(e instanceof Error?e.message:'Falha na migração. Dados locais preservados.')}
   finally{setOcupado(false)}
 }
 const base=registros.filter(r=>r.projeto===projeto)
 const tarefas=base.filter(r=>r.tipo==='Tarefa'||(r.projeto==='Borali Admin' && r.tipo==='Marco' && /^A0[12] —/.test(r.titulo)))
 const concluidas=tarefas.filter(r=>r.status==='Concluído').length
 const progresso=tarefas.length?Math.round(concluidas/tarefas.length*100):0
 const lista=base.filter(r=>(tipo==='Todos'||r.tipo===tipo)&&(status==='Todos'||r.status===status)&&`${r.titulo} ${r.descricao}`.toLocaleLowerCase().includes(busca.toLocaleLowerCase())).sort((a,b)=>b.data.localeCompare(a.data))
 async function salvar(e: FormEvent<HTMLFormElement>){
   e.preventDefault();if(!podeEditar||!edicao||!edicao.titulo.trim())return
   const r=campos({...edicao,titulo:edicao.titulo.trim()})
   if(!valido(r))return
   const existente=registros.some(x=>x.id===r.id)
   setOcupado(true);setErro('')
   try{await runTransaction(db,async tx=>{
     const ref=doc(colecao,r.id);const snap=await tx.get(ref)
     if(snap.exists()!==existente)throw new Error('Registro alterado em outro acesso. Reabra o formulário.')
     if(existente)tx.update(ref,{...r,atualizadoEm:serverTimestamp()})
     else tx.set(ref,{...r,criadoEm:serverTimestamp(),atualizadoEm:serverTimestamp()})
   });setEdicao(null)}catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}
   finally{setOcupado(false)}
 }
 async function excluir(r: Registro){
   if(!podeEditar||!window.confirm(`Excluir ${r.titulo}?`))return
   setOcupado(true);setErro('')
   try{await runTransaction(db,async tx=>{const ref=doc(colecao,r.id);const snap=await tx.get(ref);if(snap.exists())tx.delete(ref)});if(edicao?.id===r.id)setEdicao(null)}catch{setErro('Não foi possível excluir o registro.')}
   finally{setOcupado(false)}
 }
 return <div className="dev"><div className="page-heading"><p className="eyebrow">GESTÃO DE PROJETOS</p><h1>Desenvolvimento</h1><p>Histórico, tarefas, ideias, bugs e versões.</p></div><div className="notice">{!pronto?'Aguardando conexão com o Firestore…':!migrado?'Migração inicial necessária.':online?'A03.6 · Conectado ao Firestore':'Aguardando sincronização · edição bloqueada'}</div>{pronto&&!migrado&&<section className="panel"><p>Importe o histórico apenas uma vez, a partir do navegador correto.</p><button disabled={ocupado} onClick={migrar}>{ocupado?'Migrando…':'Migrar registros'}</button></section>}<div className="dev-toolbar"><div className="dev-tabs">{(['Borali','Borali Admin'] as Projeto[]).map(p=><button key={p} aria-pressed={p===projeto} disabled={ocupado} onClick={()=>{setProjeto(p);setEdicao(null)}}>{p}</button>)}</div><button className="dev-primary" disabled={!podeEditar} onClick={()=>setEdicao(novo(projeto))}>+ Novo registro</button></div><div className="metrics">{[['Registros',base.length],['Tarefas concluídas',concluidas],['Em andamento',tarefas.filter(r=>r.status==='Em andamento').length],['Progresso das tarefas',`${progresso}%`]].map(([label,value])=><section className="panel metric" key={label}><p>{label}</p><strong>{value}</strong></section>)}</div><section className="panel"><h2>Registros do projeto</h2><p className="muted">Progresso das tarefas e etapas A01/A02 do Admin, com pesos iguais.</p><div className="dev-progress"><div style={{width:`${progresso}%`}}/></div><div className="dev-filters"><input aria-label="Buscar registros" placeholder="Buscar registros" value={busca} onChange={e=>setBusca(e.target.value)}/><select aria-label="Tipo" value={tipo} onChange={e=>setTipo(e.target.value)}>{['Todos',...tipos].map(t=><option key={t}>{t}</option>)}</select><select aria-label="Situação" value={status} onChange={e=>setStatus(e.target.value)}>{['Todos',...estados].map(t=><option key={t}>{t}</option>)}</select></div>{erro&&<p role="alert">{erro}</p>}{edicao&&<form className="dev-form" onSubmit={salvar}><h2>Registro</h2><label>Título<input required maxLength={160} value={edicao.titulo} onChange={e=>setEdicao({...edicao,titulo:e.target.value})}/></label><label>Tipo<select value={edicao.tipo} onChange={e=>setEdicao({...edicao,tipo:e.target.value as Tipo})}>{tipos.map(t=><option key={t}>{t}</option>)}</select></label><label>Situação<select value={edicao.status} onChange={e=>setEdicao({...edicao,status:e.target.value as Status})}>{estados.map(t=><option key={t}>{t}</option>)}</select></label><label>Prioridade<select value={edicao.prioridade} onChange={e=>setEdicao({...edicao,prioridade:e.target.value})}>{prioridades.map(t=><option key={t}>{t}</option>)}</select></label><label>Data (opcional)<input type="date" value={edicao.data} onChange={e=>setEdicao({...edicao,data:e.target.value})}/></label><label>Descrição<textarea maxLength={4000} value={edicao.descricao} onChange={e=>setEdicao({...edicao,descricao:e.target.value})}/></label><div className="dev-toolbar"><button className="dev-primary" type="submit" disabled={!podeEditar}>Salvar</button><button type="button" disabled={ocupado} onClick={()=>setEdicao(null)}>Cancelar</button></div></form>}{lista.length===0&&<p className="muted">Nenhum registro encontrado.</p>}{lista.map(r=><article className="dev-record" key={r.id}><div><strong>{r.titulo}</strong><p className="muted">{r.tipo} · {r.status} · Prioridade {r.prioridade}{r.data?` · ${r.data.split('-').reverse().join('/')}`:''}</p>{r.descricao&&<p className="dev-description">{r.descricao}</p>}</div><div className="dev-actions"><button disabled={!podeEditar} onClick={()=>setEdicao({...r})}>Editar</button><button disabled={!podeEditar} onClick={()=>excluir(r)}>Excluir</button></div></article>)}</section></div>
}
